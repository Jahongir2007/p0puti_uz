# P0Puti.uz

A Telegram mini app for sharing long-distance rides in Uzbekistan. Drivers post the trips they're making, passengers post the trips they need, and they find each other by route and day.

- **Drivers** post a trip: route, day, departure time and how long the trip takes (the app works out the arrival), free seats, price, car, and whether there's room for luggage.
- **Passengers** post what they need: route, day, time and how many seats.
- **Everyone** browses the feed, searches by route and day with quick filters (*Ertaga*, *Hafta oxirida*, *Faqat haydovchilar*, *Faqat yo‘lovchilar*), and contacts the other side by phone or Telegram.
- **The bot** welcomes new users, tells them how their ads went, and posts every new ad in a Telegram group with a **📞 Bog‘lanish** button that opens the ad in the app.
- In **Uzbek and Russian**, light and dark.

## How it fits together

```
            Telegram
               │ opens
               ▼
   client: React mini app  ──── HTTPS /api ────►  API (NestJS)  ──────►  PostgreSQL
                                                    │                      ▲
                                                    │ jobs                 │
                                                    ▼                      │
                                                 RabbitMQ ──► worker ──────┤  saves ads (async mode), expires old ads,
                                                    │                      │  updates users' names and photos
                                                    └───────► bot ─────────┘  welcome and ad messages,
                                                                 │            posts ads in the Telegram group
                                                                 ▼
                                                              Telegram
```

| Part | Where | What it does |
|---|---|---|
| **client** | [`client/`](client/README.md) | The mini app: React 19 + Vite + Tailwind CSS |
| **API** | [`server/`](server/README.md), `dist/main.js` | REST API under `/api`. Logs users in with the data Telegram gives the mini app |
| **worker** | `server/`, `dist/worker.main.js` | Background jobs from RabbitMQ, and the daily expiry of past ads |
| **bot** | `server/`, `dist/bot.main.js` | The Telegram bot (grammY): `/start`, messages to users, the ads group |

The API, worker and bot are one NestJS codebase started three ways, so each can run and restart on its own.

## Repository

```
client/            the mini app (its own package.json)
server/            API, worker and bot (its own package.json)
  openapi.yml      the API reference
  postman/         a Postman collection for the API
  load-tests/      k6 load tests and their guide
  migrations/      database migrations (Prisma 8)
```

## Run it locally

You need **Node.js 22+**, **PostgreSQL 15+**, **RabbitMQ**, and a Telegram bot from [@BotFather](https://t.me/BotFather).

1. **Server**: in `server/`, copy `.env.example` to `.env` and fill it in. Then install, migrate, build, and start the three processes, each in its own terminal. Details in [server/README.md](server/README.md).

   ```bash
   npm ci
   npx prisma db migrate
   npm run build
   npm run start:prod      # API
   npm run start:worker    # worker
   npm run start:bot       # bot
   ```

2. **Client**: in `client/`, copy `.env.example` to `.env` and set `VITE_API_URL`. Details in [client/README.md](client/README.md).

   ```bash
   npm ci
   npm run dev
   ```

3. **Open it in Telegram.** Telegram only opens mini apps over HTTPS, so expose the dev server with a tunnel (e.g. `cloudflared tunnel --url http://localhost:5173`) and give that address to @BotFather (step 2 below). Outside Telegram the app can't log in: it says *"Ilovani Telegram ichida oching"*.

## Telegram setup

All in [@BotFather](https://t.me/BotFather):

| Step | Where | Goes into `server/.env` |
|---|---|---|
| 1. Create the bot | `/newbot` | its token → `TELEGRAM_BOT_TOKEN` |
| 2. Make the mini app | `/newapp`, with the client's HTTPS address (or *Bot Settings → Configure Mini App*) | the address → `MINI_APP_URL`, the `t.me` link it gives → `MINI_APP_LINK` |
| 3. The ads group (optional) | Create a group and add the bot as an **admin**. The bot prints the group's id | `TELEGRAM_GROUP_CHAT_ID` |

Without step 3 everything works; ads just aren't posted in a group.

## Tests

| | Where | Command |
|---|---|---|
| Client: components and pages | `client/` | `npm test` |
| Server: unit tests | `server/` | `npm test` |
| Server: end to end, with a real PostgreSQL and RabbitMQ | `server/` | `npm run test:e2e` (needs `TEST_DATABASE_URL`, see [server/README.md](server/README.md#tests)) |
| Load tests (k6) | `server/load-tests/` | see [its guide](server/load-tests/README.md) |

## Deploying (outline)

- **Client**: `npm run build` in `client/` makes static files in `client/dist/`. Serve them over HTTPS, and set that address as the mini app's URL in @BotFather.
- **Server**: on the server, `npm ci`, `npx prisma db migrate` (applies new migrations), `npm run build`, then keep the API, worker and bot running as services that restart on failure.
- **Keep PostgreSQL and RabbitMQ private**: only the API's HTTPS port should be reachable from the internet.
- Never point the e2e or load tests at the production database or RabbitMQ: they create users and ads.
