# Daily Noor

**Daily Noor** is an automated Islamic calendar-based reminder and Quranic content delivery platform built with Next.js App Router, PostgreSQL, Prisma ORM, Auth.js, and grammY.

Administrators manage Hijri calendar observations, Islamic and custom events, curated Quranic/Islamic content, recurring message schedules, live broadcasts, and Telegram subscribers from a responsive web dashboard. Subscribers simply send `/start` to the Telegram bot—no website account is required.

---

## Architecture

Daily Noor is a **modular monolith** consisting of three services sharing a single PostgreSQL database:

1. **Web Application (`next start` / `next dev`)** — Admin dashboard (`src/app/(dashboard)`), login (`src/app/(auth)/login`), and Zod-validated REST APIs (`src/app/api`).
2. **Background Worker (`src/workers/index.ts`)** — Persistent Node.js process running:
   - Single grammY long-polling bot instance (`/start`, `/stop`, `/help`, or mock mode when `TELEGRAM_MODE=mock`)
   - Periodic AlAdhan Hijri calendar sync (`node-cron`)
   - Minute-by-minute schedule and event occurrence evaluator (`Asia/Dhaka` default)
   - Persistent `MessageJob` processor with PostgreSQL `FOR UPDATE SKIP LOCKED` atomic job claiming, exponential retry/backoff, Telegram `429` handling, blocked-user deactivation, heartbeat publishing, and abandoned job recovery.
3. **PostgreSQL** — Stores all application state, cached calendar mappings, manual moon-sighting overrides, content, subscribers, jobs, and delivery logs.

---

## Prerequisites

- Node.js `>= 22`
- `pnpm` (`>= 10`)
- Docker and Docker Compose (recommended for PostgreSQL and production deployment)

---

## Local Development Setup

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and set your secrets:

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Random 32+ char secret (`openssl rand -base64 32`) |
| `ADMIN_EMAIL` | Initial administrator login email |
| `ADMIN_PASSWORD` | Initial administrator password (min 8 chars) |
| `TELEGRAM_BOT_TOKEN` | Telegram Bot API token from BotFather (optional in mock mode) |
| `TELEGRAM_ADMIN_CHAT_ID` | Optional Telegram chat ID for admin test messages |
| `APP_URL` | Base URL (`http://localhost:3000`) |
| `APP_TIMEZONE` | Default IANA timezone (`Asia/Dhaka`) |
| `TELEGRAM_MODE` | `mock` (default safe dev mode) or `live` |
| `AUTOMATION_ENABLED` | `false` or `true` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Optional Cloudflare R2 object storage for uploaded Surah/Tilawat/Dua audio (falls back to `storage/audio`) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional Google Gemini API (`gemini-2.5-flash` default) to rank existing approved Ayat/Surah/Audio and generate daily calendar wishes |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_PROVIDER` | Optional OpenAI-compatible AI API (or `AI_PROVIDER=gemini`) |

### 3. Start PostgreSQL & Run Migrations

```bash
docker compose up -d postgres
pnpm db:migrate:dev
```

### 4. Seed Database & Initialize Admin Account

```bash
pnpm db:seed
pnpm admin:init
```

### 5. Start the Web App & Background Worker

Run both the web dashboard and background worker together with a single command:
```bash
pnpm dev:all
```

Or run them in separate terminals:
In terminal 1:
```bash
pnpm dev
```

In terminal 2:
```bash
pnpm worker
```

Or run a single scheduler + calendar sync cycle for testing:
```bash
pnpm worker:once --sync-calendar
```

---

## Telegram Bot Setup (BotFather)

1. Open `@BotFather` on Telegram and send `/newbot`.
2. Choose a display name (e.g., `Daily Noor`) and username (e.g., `DailyNoorReminderBot`).
3. Copy the bot token into `TELEGRAM_BOT_TOKEN` in `.env` and set `TELEGRAM_MODE=live`.
4. To get your `TELEGRAM_ADMIN_CHAT_ID`, message `@userinfobot` or start your bot and check incoming logs.
5. Ensure **only one** worker instance polls the token at a time (`pnpm worker` or the Docker `worker` service).

---

## Calendar Configuration & Moon-Sighting Overrides

- Daily Noor syncs Gregorian-to-Hijri mappings from the AlAdhan API (`gToHCalendar`) into `CalendarDay`.
- **Calculated Hijri dates are never treated as confirmed moon-sighting dates.**
- Administrators can adjust any date under **Islamic Calendar -> Adjust Hijri Date**. Overrides are saved in `CalendarOverride` and **preserved during automatic AlAdhan sync**.
- Built-in Islamic events (Muharram, Ashura, Ramadan, Last 10 Nights, Eid al-Fitr, First 10 Days of Dhul Hijjah, Day of Arafah, Eid al-Adha, and Jumu'ah) can be enabled, disabled, or date-shifted without code changes.

---

## Testing & Verification Commands

```bash
# TypeScript strict check
pnpm typecheck

# ESLint
pnpm lint

# Vitest unit & integration tests (uses mocked Telegram & AlAdhan responses)
pnpm test

# Playwright E2E tests (desktop & mobile)
pnpm test:e2e

# Production build
pnpm build
```

---

## Docker & Linux VPS Deployment

### 1. Prepare `.env` on the VPS

Set strong production values for `AUTH_SECRET`, `ADMIN_PASSWORD`, `POSTGRES_PASSWORD`, `TELEGRAM_BOT_TOKEN`, `APP_URL`, and `TELEGRAM_MODE=live`.

### 2. Start Services with Docker Compose

```bash
docker compose up -d --build
```

### 3. Run Database Migrations, Seed & Admin Initialization

```bash
docker compose exec worker pnpm db:migrate
docker compose exec worker pnpm db:seed
docker compose exec worker pnpm admin:init
```

### 4. Reverse Proxy (Nginx + Certbot HTTPS)

Copy `docker/nginx.conf.example` to `/etc/nginx/sites-available/daily-noor`, replace `your-domain.example.com`, enable the site, and issue a TLS certificate:

```bash
sudo certbot --nginx -d your-domain.example.com
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Database Backup & Restore

Backup:
```bash
docker compose exec -T postgres pg_dump -U daily_noor daily_noor > backup_$(date +%F).sql
```

Restore:
```bash
cat backup_2026-11-28.sql | docker compose exec -T postgres psql -U daily_noor -d daily_noor
```

### 6. Updating the Application

```bash
git pull origin main
docker compose up -d --build
docker compose exec worker pnpm db:migrate
```

---

## Troubleshooting

- **AlAdhan API unreachable**: Daily Noor preserves existing `CalendarDay` cache and falls back to local `Intl` Hijri calculation so schedules continue operating.
- **Bot token missing**: Leave `TELEGRAM_MODE=mock`; messages are logged safely without calling Telegram.
- **Jobs stuck in `PROCESSING`**: The worker automatically recovers jobs locked longer than 10 minutes on startup.

## Known Limitations

- **Delivery Guarantees**: Daily Noor uses unique `occurrenceKey`, `idempotencyKey`, and `deliveryKey` constraints plus atomic `FOR UPDATE SKIP LOCKED` job claiming to prevent duplicate job creation. However, if Telegram accepts a `sendMessage` request and the local network/database crashes immediately before committing `JobStatus.SENT`, a recovery retry could deliver the message once more (**at-least-once** across hard crash boundaries).
- **Single-Admin MVP**: Designed for one administrator account and one Telegram bot instance per deployment.
