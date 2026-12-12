# P0Puti.uz client

The [P0Puti.uz](../README.md) mini app that people open inside Telegram. It talks to the [server](../server/README.md)'s API.

**Stack:**
- React 19 and Vite;
- Tailwind CSS 4;
- TanStack Query for server data, Zustand for small app-wide state;
- i18next for Uzbek and Russian;
- axios and lucide icons;
- Vitest and Testing Library for tests.

## Setup

```bash
npm ci
cp .env.example .env     # then fill it in (below)
npm run dev              # http://localhost:5173
```

| Variable | What |
|---|---|
| `VITE_API_URL` | The API's address **without** `/api`, e.g. `http://localhost:3000`. The app calls `<VITE_API_URL>/api/...`. Empty: the same address as the app, for when both are served from one domain |
| `VITE_APP_NAME` | The tab title, e.g. `P0Puti.uz` |
| `VITE_SUPPORT_USERNAME` | A Telegram username, without `@`, for the support button on the profile page. Empty: no button |
| `VITE_CLOUDFLARED_URL` | Your tunnel's host name (e.g. `abc-def.trycloudflare.com`, without `https://`), so the dev server accepts requests through it |

Vite builds these into the app, so restart `npm run dev` (or rebuild) after changing them. The API must list the app's address in its `ALLOWED_ORIGINS`.

### Opening it in Telegram

The app logs in with the data Telegram gives a mini app. Opened in a normal browser, it shows *"Ilovani Telegram ichida oching"* ("open the app inside Telegram").

Telegram only opens `https://` addresses, so for development put a tunnel in front of the dev server:

```bash
cloudflared tunnel --url http://localhost:5173
```

1. Put the host name it prints in `VITE_CLOUDFLARED_URL`.
2. Set the `https://` address as the mini app's URL in @BotFather (`/newapp`, or *Bot Settings → Configure Mini App*).
3. An app opened over HTTPS can only call an HTTPS API, so the API needs an HTTPS address too, for example its own tunnel to port 3000. Put that in `VITE_API_URL`.

## Scripts

| Command | What |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build into `dist/`, static files to serve over HTTPS |
| `npm run preview` | Serves `dist/` locally, to check a build |
| `npm test` | Runs the tests once (`npm run test:watch` keeps watching) |
| `npm run lint` | ESLint |

## What's in the app

| Page | What people do there |
|---|---|
| **Home** | The search box, quick actions, and the latest rides with quick filters (*Ertaga*, *Hafta oxirida*, *Faqat haydovchilar*, *Faqat yo‘lovchilar*). More load on scroll |
| **Search** | From, to, day and "from what time" (in app-styled pickers), drivers and/or passengers, and the same quick filters |
| **Create ad** | Driver or passenger. Cities, day, departure time and trip length (scroll wheels; the app works out the arrival), seats, price (`150 000 so‘m`), the car (from the driver's cars), luggage and a note |
| **Ad** | The ride's details, a call button and a Telegram chat button, and other rides on the same route |
| **My ads** | My active ads: change price, seats or note, or cancel |
| **Profile** | Driver mode and my cars (brand and model in a picker sheet), language, theme, support |

**Login and errors.** All server calls go through one axios instance (`src/api/axios.api.js`).
- **On startup** the app logs in with Telegram's data and keeps the token.
- **When the token expires**, it logs in again once and retries the request.
- **If that fails**, a "Sessiya muddati tugadi" sheet asks the user to reopen the app.
- **On 429 ("too many requests")**, one "Juda tez" sheet counts down the wait the server gave. Pages don't show their own error on top of it.

**Opening an ad from the Telegram group.** The bot's group posts open `t.me/<bot>/<app>?startapp=ad_<id>`. When Telegram passes `ad_<id>`, the app starts on that ad's page (`adFromStartLink` in `src/utils/telegram.js`).

**Language.**
- Uzbek, or Russian when the user's Telegram is in Russian.
- The user's choice is saved in Telegram's cloud storage, so it follows them to other devices.
- Texts live in `src/locales/uz` and `src/locales/ru`.

**Theme.**
- *Avtomatik* follows Telegram's light or dark theme; *Yorug‘* (light) and *Qorong‘i* (dark) fix it. The choice is saved on the device.
- The dark colours are generated, so after using a new colour class, run:

  ```bash
  node scripts/build-dark-theme.mjs
  ```

  It rewrites the generated block in `src/index.css`.

**Cities.**
- `src/data/locations.json` is built from `src/locations/regions.json` and `districts.json` by `node scripts/build-locations.mjs`.
- `check-locations.mjs` and `fix-locations.mjs` check the Russian names. They fix Latin letters mixed into Cyrillic.
- Run them from `client/`.

## Layout

```
src/
  App.jsx          the pages, and moving between them (with state, not URLs)
  main.jsx         startup: theme, translations, React Query
  pages/           the six pages, each with its tests
  components/      sheets and pickers (date, time, wheels, car, brand/model), filters, badges, navbar
  api/             axios setup and API calls
  queries/         React Query hooks: feed, search, one ad, my ads, me
  stores/          login token, session-expired and too-many-requests flags
  hooks/, utils/   infinite scroll, dates, prices, cities, Telegram helpers
  locales/         uz and ru texts
  test/            test helpers: fake API (http.js), fake Telegram (telegram.js), render with the app's providers
scripts/           dark theme and city data generators
```

## Tests

```bash
npm test
```

The tests run in a fake browser (jsdom) with the real Uzbek texts, a fake API (`fakeServer`) and a fake Telegram (`fakeTelegram`). They cover:
- pages and components, the way a user clicks through them;
- the login and retry rules;
- the deep link.
