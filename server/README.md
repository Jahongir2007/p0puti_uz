# P0Puti.uz server

The backend of the [P0Puti.uz](../README.md) mini app: one NestJS codebase that runs as three processes.

| Process | Start | What it does |
|---|---|---|
| **API** | `npm run start:prod` (`node dist/main.js`) | The REST API under `/api`. Logs users in with Telegram's mini app data, and serves ads, search and cars |
| **worker** | `npm run start:worker` (`node dist/worker.main.js`) | Saves ads from the `ads` queue (async mode), updates users' names and photos, and expires past ads every night |
| **bot** | `npm run start:bot` (`node dist/bot.main.js`) | The Telegram bot: `/start` and `/help`, messages to users, and the ads group |

**Stack:**
- [NestJS](https://nestjs.com) 12;
- [Prisma 8](prisma-8.md) with PostgreSQL 15+;
- RabbitMQ (amqplib);
- [grammY](https://grammy.dev) with auto-retry;
- `@nestjs/throttler`, `@nestjs/schedule`, `class-validator`;
- the Temporal polyfill for dates and times;
- Vitest for tests and oxlint for linting.

## Setup

You need **Node.js 22+**, **PostgreSQL 15+** and **RabbitMQ**.

```bash
npm ci
cp .env.example .env     # then fill it in (below)
```

### Environment (`.env`)

Every process checks these at startup and stops with a clear message if one is missing or wrong.

| Variable | Required | What |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://user:password@localhost:5432/p0puti` |
| `RABBITMQ_URL` | yes | `amqp://guest:guest@localhost:5672` |
| `JWT_SECRET` | yes | At least 32 random characters. Signs the login tokens |
| `TELEGRAM_BOT_TOKEN` | yes | From @BotFather `/newbot`. The API also uses it to check that logins really come from Telegram |
| `MINI_APP_URL` | yes | The mini app's `https://` address, opened by the bot's buttons in private chats |
| `ALLOWED_ORIGINS` | yes | Where the mini app runs, comma-separated: `https://p0puti.uz,http://localhost:5173` |
| `AD_WRITE_MODE` | no, `async` | `sync`: the API saves ads itself and answers with the result. `async`: the API checks the ad and queues it; the worker saves it and the bot tells the user. See [below](#ad_write_mode) |
| `PORT` | no, `3000` | The API's port |
| `EXPIRE_ADS_CRON` | no, `1 0 * * *` | When past ads are marked expired (Tashkent time). `*/15 * * * *` = every 15 minutes |
| `TELEGRAM_GROUP_CHAT_ID` | no | The Telegram group where the bot posts every new ad, e.g. `-1001234567890`. Empty: no group posts |
| `MINI_APP_LINK` | with a group | The mini app's `t.me` link, e.g. `https://t.me/your_bot/app`. Group posts' buttons open `<link>?startapp=ad_<id>` |

### Database

The schema lives in [`src/prisma/contract.prisma`](src/prisma/contract.prisma) and has three tables: `users`, `vehicles` and `ads`. Create an empty database, then apply the migrations. Without `--db`, this uses `DATABASE_URL` from `.env`.

```bash
npx prisma db migrate
```

Run the same command on every deploy: it only applies new migrations.

### Run

```bash
npm run build
npm run start:prod       # terminal 1: API  → "Server running on http://…:3000"
npm run start:worker     # terminal 2: worker
npm run start:bot        # terminal 3: bot   → "🤖 Telegram bot started as @your_bot"
```

Start each one from `server/`: they read `.env` from the folder you start them in. Rebuild after code changes. For the API there's also a watch mode: `npm run start:dev`.

## How the processes talk

The API never waits for Telegram or slow work. It puts a job on a RabbitMQ queue, and the worker or the bot handles it.

| Queue | Sent by | Handled by | What for |
|---|---|---|---|
| `ads` | API (async mode) | worker | Save, edit or cancel an ad |
| `users` | API, at each login | worker | Keep the user's name, username and photo up to date |
| `telegram_events` | API (new user), worker (async mode) | bot, 5 at a time | Welcome message; "ad posted", "already have an ad at that time", "too close to your other ad", "that time has passed" |
| `group_posts` | API and worker, at every ad change and expiry | bot, 1 at a time | Post the ad in the group, update the post, or mark it ended |

A job that fails is logged and dropped, not retried forever. Telegram's "too many requests" is waited out first (up to 60 s).

### `AD_WRITE_MODE`

- **`sync`**: the API saves the ad in the request and answers with the real result. Simple, and the app shows the outcome right away.
- **`async`**: the API checks the ad, queues it and answers `queued: true`; the worker saves it. This takes write load off the API. The user learns the final result from the bot, so it needs the bot running.

Both modes go through the same rules (`AdWriteService`), so they behave the same.

## API

All routes are under `/api`. The full reference is [`openapi.yml`](openapi.yml), and [`postman/`](postman) has a ready collection and a local environment.

**Login**: the mini app sends Telegram's `initData` to `POST /api/auth/telegram`.
- The API checks Telegram's signature with the bot token, and refuses data older than a day.
- It creates the user on their first login, and returns a token valid for 1 day.
- Every other route needs `Authorization: Bearer <token>`.

| Method | Route | What |
|---|---|---|
| GET | `/api` | Health check |
| POST | `/api/auth/telegram` | Log in with the mini app's `initData` |
| GET | `/api/ad/latest` | Upcoming rides, oldest departure first (cursor pages) |
| GET | `/api/ad/search` | Search by route and day, optionally from a time, by type and seats |
| GET | `/api/ad/{id}` | One ad, with other rides on the same route and of the same type |
| POST | `/api/ad` | Post a ride (driver) or a ride request (passenger) |
| GET | `/api/ad/user` | My active ads |
| PATCH | `/api/ad/{id}` | Change my ad's price, seats or note |
| DELETE | `/api/ad/{id}` | Cancel my ad |
| GET / POST | `/api/vehicle` | My cars / add a car |
| PATCH / DELETE | `/api/vehicle/{vehicleId}` | Change / delete my car |

**Rules for a new ad.** A refused ad gets `{ success: false, code }`:

| Code | Why |
|---|---|
| `SAME_CITY` | From and to are the same place |
| `AD_IN_PAST` | The departure time has passed |
| `VEHICLE_NOT_FOUND` | A driver ad whose car isn't the driver's |
| `AD_DUPLICATE` | The driver already has an active ad overlapping this trip |
| `AD_TOO_CLOSE` | The passenger already has an active ad within an hour of this one |
| `INVALID_INPUT` | A field is missing or wrong (bad requests also get HTTP 400) |

**Rate limits** are counted per user, not per IP, because mobile carriers put many people behind one IP:
- 100 requests a minute;
- posting ads, and adding or changing cars: 20 each per 10 minutes;
- the health check is never limited.

Over a limit, the API answers **429** with a `Retry-After` header.

## The Telegram ads group

With `TELEGRAM_GROUP_CHAT_ID` and `MINI_APP_LINK` set, the bot posts every new ad in that group with a **📞 Bog‘lanish** button. The button opens the ad in the mini app.

- When the ad is edited, the post updates.
- When it's cancelled or expires, the post says *❌ Bekor qilindi* / *⏰ Muddati o‘tdi* and loses its button.
- The posts show no name, phone or plate number.

**To get the group's id:**
1. Add the bot to the group as an admin.
2. With the bot running, change any of its admin rights.
3. It prints: `Bot is "administrator" in "…". Its TELEGRAM_GROUP_CHAT_ID: -100…`.

If the group later becomes a supergroup and gets a new id, the bot logs the new one to use.

## Database changes (Prisma 8)

1. Edit `src/prisma/contract.prisma`.
2. Then:

   ```bash
   npm run contract:emit                          # regenerates contract.json / contract.d.ts
   npx prisma migration plan --name what_changed  # writes migrations/app/<time>_what_changed/
   npx prisma db migrate --advance-ref db         # applies it to your dev database
   ```

3. Commit `src/prisma/contract.*`, the new folders under `migrations/`, and `migrations/app/refs/db.json`.

More in [prisma-8.md](prisma-8.md).

## Tests

```bash
npm test                 # unit tests: no database or RabbitMQ needed
npm run test:e2e         # end to end: the real app, PostgreSQL and RabbitMQ, over HTTP
npm run lint             # oxlint
```

**End-to-end tests** need a **separate, empty** PostgreSQL database. They create users, cars and ads in it, and they refuse to run on the one in `DATABASE_URL`.

```bash
TEST_DATABASE_URL=postgresql://user:pw@localhost:5432/p0puti_test npm run test:e2e
```

In PowerShell:

```powershell
$env:TEST_DATABASE_URL="postgresql://user:pw@localhost:5432/p0puti_test"; npm run test:e2e
```

They migrate that database themselves. RabbitMQ is `RABBITMQ_URL` (default `amqp://localhost:5672`).

The tests leave jobs in the queues: welcome messages for test users, and group posts for test ads. A bot or worker started later on the same RabbitMQ would act on them. So either:
- empty the queues afterwards (RabbitMQ management UI → Queues → Purge), or
- give the tests their own RabbitMQ space:

  ```bash
  rabbitmqctl add_vhost p0puti_test
  rabbitmqctl set_permissions -p p0puti_test guest ".*" ".*" ".*"
  RABBITMQ_URL=amqp://guest:guest@localhost:5672/p0puti_test npm run test:e2e
  ```

**Load tests** with k6: see [load-tests/README.md](load-tests/README.md). Never run them against production.

## Layout

```
src/
  main.ts, worker.main.ts, bot.main.ts   the three entry points
  app.module.ts, app.setup.ts            the API: CORS, /api prefix, validation, rate limits
  auth/        Telegram login and the token guard
  user/        users, created or updated at login
  ad/          ads: controller, service, AdWriteService (the rules shared by both modes)
  vehicle/     cars
  telegram/    the bot (TelegramBot), Telegram login checks, the group post's text
  workers/     ad/ (ads queue), user/ (users queue), telegram/ (bot messages and group posts),
               ad-expiration/ (the nightly expiry)
  infrastructure/  RabbitMQ, metrics (logs requests slower than 300 ms), rate-limit keys
  config/      checks .env at startup
  prisma/      the schema (contract.prisma) and the database client
test/          end-to-end tests and test helpers
migrations/    database migrations
load-tests/    k6 script, seed and cleanup SQL, guide
```
