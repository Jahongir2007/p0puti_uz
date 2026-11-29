// Load test for the p0puti API: virtual users log in like the mini app, browse the latest ads,
// search routes, and now and then post a passenger ad.
//
//   k6 run -e BOT_TOKEN=<the TEST server's bot token> load-tests/api.k6.js                 (smoke: 1 user, 30 s)
//   k6 run -e BOT_TOKEN=... -e PROFILE=load load-tests/api.k6.js                           (20 users, 5 min)
//   k6 run -e BOT_TOKEN=... -e PROFILE=stress -e BASE_URL=http://localhost:3000/api ...
//
// ⚠ Run it against a LOCAL or STAGING server only, never production:
//   - it signs its own Telegram logins, which needs that server's bot token;
//   - it creates users and ads in that server's database.
import http from "k6/http";
import { check, group, sleep } from "k6";
import { hmac } from "k6/crypto";
import exec from "k6/execution";

const BASE = __ENV.BASE_URL || "http://localhost:3000/api";
const BOT_TOKEN = __ENV.BOT_TOKEN;
const PROFILE = __ENV.PROFILE || "smoke";
// Telegram ids for the virtual users: 9 000 000 000 001, ...: far above real Telegram ids and the e2e
// tests' ids, so the cleanup SQL in the guide only touches load-test data
const FIRST_USER_ID = Number(__ENV.FIRST_USER_ID || 9_000_000_000_000);
const POST_SHARE = Number(__ENV.POST_SHARE || 0.1); // 1 in 10 iterations also posts an ad

const PROFILES = {
  smoke: { vus: 1, duration: "30s" }, // does everything work at all?
  load: { stages: [{ duration: "1m", target: 20 }, { duration: "3m", target: 20 }, { duration: "1m", target: 0 }] }, // a normal busy day
  stress: { stages: [{ duration: "2m", target: 50 }, { duration: "3m", target: 100 }, { duration: "2m", target: 150 }, { duration: "1m", target: 0 }] }, // where does it start to hurt?
  spike: { stages: [{ duration: "10s", target: 5 }, { duration: "10s", target: 200 }, { duration: "1m", target: 200 }, { duration: "10s", target: 5 }, { duration: "30s", target: 5 }] }, // a sudden rush
};
if (!PROFILES[PROFILE]) throw new Error(`PROFILE must be one of: ${Object.keys(PROFILES).join(", ")}`);

export const options = {
  ...PROFILES[PROFILE],
  // The run fails (exit code 99) if any of these is broken
  thresholds: {
    http_req_failed: ["rate<0.01"], // under 1% of requests fail (5xx, network errors, 4xx except where expected)
    checks: ["rate>0.99"], // over 99% of the checks pass
    "http_req_duration{name:latest}": ["p(95)<300"], // 95% of feed loads under 300 ms
    "http_req_duration{name:search}": ["p(95)<300"],
    "http_req_duration{name:post ad}": ["p(95)<800"], // writing is slower: a lock, checks, an insert
  },
};

const ROUTES = [
  ["Toshkent", "Samarqand"], ["Samarqand", "Toshkent"], ["Toshkent", "Buxoro"], ["Zarafshon", "Toshkent"],
  ["Toshkent", "Andijon"], ["Navoiy", "Toshkent"], ["Toshkent", "Qarshi"], ["Farg'ona", "Toshkent"],
];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pad = (n) => String(n).padStart(2, "0");

// A day `days` from now in Tashkent (UTC+5), as YYYY-MM-DD
function tashkentDay(days) {
  return new Date(Date.now() + 5 * 3600 * 1000 + days * 86400 * 1000).toISOString().slice(0, 10);
}

// --- Telegram login, exactly as the server checks it -----------------------------------------
// initData = the user's fields + a hash: HMAC-SHA256 over the sorted "key=value" lines, with the key
// HMAC-SHA256("WebAppData", bot token). Same as the e2e tests' initData().
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes.buffer;
}

export function signedInitData(telegramId, botToken = BOT_TOKEN, now = Date.now()) {
  const fields = {
    auth_date: String(Math.floor(now / 1000)),
    user: JSON.stringify({ id: telegramId, first_name: "Load", last_name: `VU ${telegramId}` }),
  };
  const dataCheckString = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  const secret = hexToBytes(hmac("sha256", "WebAppData", botToken, "hex"));
  const hash = hmac("sha256", secret, dataCheckString, "hex");
  return Object.entries({ ...fields, hash })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
}

function login(telegramId) {
  const res = http.post(`${BASE}/auth/telegram`, JSON.stringify({ initData: signedInitData(telegramId) }), {
    headers: { "Content-Type": "application/json" },
    tags: { name: "login" },
  });
  const token = res.status === 201 ? res.json("user.data.accessToken") : null;
  check(res, { "login 201 with a token": () => Boolean(token) });
  return token;
}

// --- The run ---------------------------------------------------------------------------------

// Once, before the users start: fail fast with a clear message instead of thousands of 401s
export function setup() {
  if (!BOT_TOKEN) throw new Error("Pass the test server's bot token: k6 run -e BOT_TOKEN=... (never production's)");
  const up = http.get(BASE);
  if (up.status !== 200) throw new Error(`The API at ${BASE} answered ${up.status}. Is it running? Set BASE_URL.`);
  if (!login(FIRST_USER_ID)) throw new Error("Login failed: is BOT_TOKEN the same as the server's TELEGRAM_BOT_TOKEN?");
}

let token = null; // each virtual user has its own copy: it logs in once, on its first iteration

export default function () {
  if (!token) token = login(FIRST_USER_ID + exec.vu.idInTest);
  if (!token) return sleep(1);
  const auth = { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } };

  group("browse", () => {
    const latest = http.get(`${BASE}/ad/latest?limit=10`, { ...auth, tags: { name: "latest" } });
    check(latest, {
      "latest 200": (r) => r.status === 200,
      "latest is a list": (r) => r.status === 200 && Array.isArray(r.json("data")),
    });

    sleep(Math.random() * 2 + 1); // reading the feed

    const [from, to] = pick(ROUTES);
    const day = tashkentDay(Math.floor(Math.random() * 3)); // today, tomorrow or the day after
    const url = `${BASE}/ad/search?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${day}&passenger=1&limit=10`;
    const search = http.get(url, { ...auth, tags: { name: "search" } });
    check(search, {
      "search 200": (r) => r.status === 200,
      "search answered": (r) => r.status === 200 && r.json("success") === true,
    });
  });

  if (Math.random() < POST_SHARE) {
    group("post", () => {
      const [from, to] = pick(ROUTES);
      // A random future day and time, so one user's ads rarely clash (AD_DUPLICATE / AD_TOO_CLOSE)
      const ad = {
        role: "passenger", from, to,
        date: tashkentDay(2 + Math.floor(Math.random() * 60)),
        time: `${pad(Math.floor(Math.random() * 24))}:${pad(Math.floor(Math.random() * 12) * 5)}`,
        price: 100000 + Math.floor(Math.random() * 10) * 10000,
        seats: 1 + Math.floor(Math.random() * 3),
        note: "k6 load test",
      };
      const res = http.post(`${BASE}/ad`, JSON.stringify(ad), { ...auth, tags: { name: "post ad" } });
      check(res, {
        "post 201": (r) => r.status === 201,
        // A clash with the user's own ad is a correct answer, not a failure
        "post saved or refused for a reason": (r) =>
          r.status === 201 && (r.json("success") === true || ["AD_DUPLICATE", "AD_TOO_CLOSE"].includes(r.json("code"))),
      });
    });
  }

  sleep(Math.random() * 2 + 1); // think time before the next round
}
