# Load tests (k6)

[k6](https://k6.io) runs many **virtual users** (VUs) at once against the API and measures how fast
it answers and how often it fails. Each virtual user here does what a real one does in the mini app:

1. logs in with Telegram (`POST /api/auth/telegram`), once;
2. opens the latest ads (`GET /api/ad/latest`), reads for 1–3 s;
3. searches a route for today, tomorrow or the day after (`GET /api/ad/search`);
4. 1 time in 10, posts a passenger ad (`POST /api/ad`);
5. waits 1–3 s, and goes round again.

| File | What |
|---|---|
| `api.k6.js` | the test |
| `seed.sql` | 50 000 ads, so the database isn't empty (an empty one is fast at everything) |
| `cleanup.sql` | removes everything the load tests made |

## ⚠ Never against production

- **The script signs its own Telegram logins.** That needs the server's bot token, so it would put your
  real token on your command line and in your shell history.
- **It creates users and ads** in the server's database.

Run it against a **local** server (or a staging copy) with a **test database** and a **made-up bot token**.
The API only checks the signature, so any token works as long as the server and k6 use the same one.

The load-test users have Telegram ids from **9 000 000 000 000**, far above real Telegram ids and the
e2e tests' ids, so `cleanup.sql` only touches load-test data.

## 1. Install k6 (Windows)

```powershell
winget install k6 --source winget
```

(or `choco install k6`), then open a new PowerShell and check:

```powershell
k6 version
```

## 2. Start the API for load testing

A separate database (e.g. `p0puti_load`), so your dev data stays clean. In PowerShell, from `server/`:

```powershell
npm run build
$env:DATABASE_URL="postgresql://user:pw@localhost:5432/p0puti_load"
$env:TELEGRAM_BOT_TOKEN="123456789:LOAD-TEST-ONLY"
$env:JWT_SECRET="load-test-secret-at-least-32-characters-long"
$env:MINI_APP_URL="https://load.test"
$env:ALLOWED_ORIGINS="https://load.test"
$env:AD_WRITE_MODE="sync"
$env:RABBITMQ_URL="amqp://localhost:5672"
$env:PORT="3000"
npx prisma db migrate --db $env:DATABASE_URL
node dist/main.js
```

Values set like this win over the ones in `.env`. They last until you close that PowerShell window.

- **Run only the API**: not the bot or the workers. Each login queues a welcome message for the bot. A
  running bot would try to message 9 000 000 000 001… and fail. Without it, the messages wait in RabbitMQ;
  empty the queues afterwards (step 6).
- **`AD_WRITE_MODE=sync`** saves ads in the API itself, so the test measures the real write.
  (`async` only queues them, which is faster but doesn't save anything without the worker.)

## 3. Fill the database (optional, recommended)

```powershell
psql $env:DATABASE_URL -f load-tests/seed.sql
```

(No `psql` on Windows? Open `seed.sql` in pgAdmin's Query Tool and run it there.)

## 4. Run

In a second PowerShell, from `server/`. Start with the **smoke** test: 1 user for 30 s. It checks that
everything works before you put load on it.

```powershell
k6 run -e BOT_TOKEN=123456789:LOAD-TEST-ONLY -e BASE_URL=http://localhost:3000/api load-tests/api.k6.js
```

Then the bigger profiles, with `-e PROFILE=...`:

| `PROFILE` | Users | Time | Answers |
|---|---|---|---|
| `smoke` (default) | 1 | 30 s | Does everything work? |
| `load` | up to 20 | 5 min | Is it fine on a normal busy day? |
| `stress` | 50 → 100 → 150 | 8 min | Where does it start to slow down or fail? |
| `spike` | 5 → 200 at once | ~2 min | Does it survive a sudden rush, and recover? |

```powershell
k6 run -e BOT_TOKEN=123456789:LOAD-TEST-ONLY -e BASE_URL=http://localhost:3000/api -e PROFILE=load load-tests/api.k6.js
```

Other settings: `-e POST_SHARE=0.3` (post in 30% of rounds instead of 10%), `-e FIRST_USER_ID=...`.

**Live charts in the browser** while it runs, and an HTML report at the end:

```powershell
$env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="report.html"
k6 run -e BOT_TOKEN=123456789:LOAD-TEST-ONLY -e BASE_URL=http://localhost:3000/api -e PROFILE=load load-tests/api.k6.js
```

Then open http://127.0.0.1:5665 while it runs.

## 5. Reading the results

At the end k6 prints a summary (the exact layout depends on your k6 version). The lines that matter look like:

```
✓ checks.........................: 100.00%
✓ http_req_failed................: 0.00%
  http_req_duration..............: avg=12ms  med=9ms  p(90)=20ms  p(95)=31ms
    ✓ { name:latest }............: p(95)=28ms
    ✓ { name:search }............: p(95)=24ms
    ✓ { name:post ad }...........: p(95)=60ms
  iterations.....................: 1234   4.1/s
  vus_max........................: 20
```

- **`p(95)`**: 95% of requests were faster than this. It's what users feel, much more than the average.
- **`http_req_failed`**: requests that got an error (5xx, a network error, or an unexpected 4xx).
  An ad refused as `AD_DUPLICATE` or `AD_TOO_CLOSE` is a correct answer, not a failure.
- **`checks`**: the script's own checks (the status is right, the list is a list, ...).
- **✓ / ✗ thresholds**: the limits in `options.thresholds`:
  - under 1% failed;
  - over 99% of checks passing;
  - feed and search p95 under 300 ms;
  - posting p95 under 800 ms.

  If any is broken, k6 shows ✗ and **exits with code 99**, so a CI job would fail.

**Where to look when it gets slow:** Postgres CPU, and the slowest query. Run `EXPLAIN ANALYZE` on a
search: `Seq Scan on ads` means it reads the whole table.

## What I measured (my test container, 50 000 seeded ads)

| | Time |
|---|---|
| Search, a busy route | ~8 ms through the API (Postgres reads ~2 000 rows by id until it has 10) |
| Search, a route with no ads (the worst case) | ~9 ms through the API, 5.6 ms in Postgres: a full `Seq Scan` of 50 143 rows |
| Latest feed | ~13 ms |

So at 50 000 ads no index is needed yet, as you thought. Each search with few results still reads the
whole table, though. Under `stress` many of those run at once, and the cost grows with the table:
roughly ×20 at a million ads. When search p95 climbs, this index fixes it (a migration, not something
to add by hand):

```sql
CREATE INDEX ads_route_departure_active_idx
  ON ads (from_location, to_location, departure_time)
  WHERE status = 'ACTIVE';
```

These numbers are from my container. Your PC and the VPS (2 vCPU on a CX23) will differ, which is
the point of running k6 there.

## 6. Clean up

```powershell
psql $env:DATABASE_URL -f load-tests/cleanup.sql
```

This removes the load-test users (ids from 9 000 000 000 000), their ads and cars. Then empty the
RabbitMQ queues the logins filled, in the management UI (http://localhost:15672 → Queues →
`telegram_events` / `users` → Purge) or:

```powershell
rabbitmqctl purge_queue telegram_events
rabbitmqctl purge_queue users
```

## How this was checked

- I couldn't run the k6 program itself in my environment (downloading it was blocked).
- I ran `api.k6.js` through a stand-in for k6's modules, making **real** requests to the API on a test
  database:
  - every virtual user logged in (so the Telegram signing matches the server exactly);
  - every request answered 200/201, and every check passed;
  - the ads were saved.
- A wrong bot token, a missing token, and a server that isn't running each stop the run in `setup()`
  with a clear message.
- `seed.sql` and `cleanup.sql` were run on a test database. The cleanup removed only load-test rows.
- The first real k6 run is yours. Start with `smoke`.
