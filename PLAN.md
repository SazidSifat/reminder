# Daily Noor MVP — Implementation Plan

## 1. Architecture Overview

Daily Noor is a modular monolithic Next.js App Router application paired with a persistent Node.js background worker (`tsx` / compiled Node script) sharing a PostgreSQL database via Prisma ORM.

### Core Processes
1. **Web Application (`next start` / `next dev`)**:
   - Serves the admin dashboard (`(dashboard)`), login page (`(auth)`), and RESTful JSON API routes (`/api/**`).
   - Protected by Auth.js (Credentials provider, JWT session strategy, bcryptjs password hashing, rate limiting on login).
   - Provides a live Telegram-style message previewer, calendar view, event/content CRUD, broadcast management, subscriber management, delivery logs, worker health, and system settings.
2. **Background Worker (`src/workers/index.ts`)**:
   - Runs persistently via `node-cron` + polling loop.
   - Hosts a single grammY Telegram bot instance (long polling when `TELEGRAM_MODE=live` and `TELEGRAM_BOT_TOKEN` is set; clean mock mode when `TELEGRAM_MODE=mock`).
   - Synchronizes Islamic calendar mappings from AlAdhan API into PostgreSQL (`CalendarDay`), preserving `CalendarOverride` rows.
   - Evaluates due schedules and event occurrences in the configured timezone (`Asia/Dhaka` default) every minute, matching approved content via the deterministic topic-matching engine, creating unique `EventOccurrence` and `MessageJob` records, and delivering messages with rate-limit handling, retries, and atomic job claiming (`UPDATE ... WHERE status = 'PENDING'`).
   - Publishes periodic `WorkerHeartbeat` records and recovers abandoned `PROCESSING` jobs on startup.
3. **PostgreSQL Database**:
   - Stores all state: admin credentials, settings, cached calendar days, manual moon-sighting overrides, events, content library, tags, subscribers, message templates, schedules, occurrences, broadcasts, message jobs, delivery logs, and worker heartbeats.

## 2. Directory Structure

```text
daily-noor/
├── src/
│   ├── app/
│   │   ├── (auth)/login/
│   │   ├── (dashboard)/
│   │   │   ├── page.tsx                 # Dashboard Overview
│   │   │   ├── calendar/page.tsx        # Islamic Calendar & Overrides
│   │   │   ├── events/page.tsx          # Events (Built-in & Custom)
│   │   │   ├── content/page.tsx         # Content Library
│   │   │   ├── schedules/page.tsx       # Message Schedules
│   │   │   ├── broadcasts/page.tsx      # Broadcasts
│   │   │   ├── subscribers/page.tsx     # Subscribers
│   │   │   ├── delivery-history/page.tsx# Delivery History
│   │   │   ├── system-health/page.tsx   # System Health
│   │   │   └── settings/page.tsx        # Settings & Templates
│   │   └── api/                         # Validated Route Handlers
│   ├── components/
│   │   ├── ui/                          # shadcn/ui primitives
│   │   ├── dashboard/                   # Sidebar, Header, Breadcrumbs, Charts, KPIs
│   │   ├── calendar/                    # Month grid, day details, override modal
│   │   └── forms/                       # Reusable form components
│   ├── modules/
│   │   ├── auth/                        # Password hashing, rate limiting, admin setup
│   │   ├── calendar/                    # Hijri sync, overrides, month resolution
│   │   ├── events/                      # Event CRUD, recurrence engine, offsets
│   │   ├── content/                     # Content CRUD, tags, approved enforcement
│   │   ├── matching/                    # Deterministic topic matching & conflict policy
│   │   ├── templates/                   # Placeholder rendering, sanitization, Telegram HTML
│   │   ├── subscribers/                 # Upsert, activate/deactivate, CSV export
│   │   ├── broadcasts/                  # Draft, schedule, live send, progress
│   │   └── scheduler/                   # Occurrence generation, job queueing, delivery, retries
│   ├── services/
│   │   ├── telegram/                    # grammY bot, sender, mock transport, escaping
│   │   └── islamic-calendar/            # AlAdhan HTTP client with fallback & validation
│   ├── lib/                             # prisma, env, logger (redaction), tz utils, api response
│   ├── hooks/
│   ├── types/
│   └── workers/                         # Persistent worker entrypoint & run-once CLI
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docker/
│   ├── nginx.conf.example
│   └── entrypoint.sh
├── .env.example
├── docker-compose.yml
├── Dockerfile
├── PLAN.md
├── TASKS.md
├── AGENTS.md
└── README.md
```

## 3. Implementation Phases

- **Phase 1: Project Initialization & Infrastructure**
  - Initialize Next.js, TypeScript strict mode, Tailwind CSS, shadcn/ui, Vitest, Playwright, ESLint, Prettier/formatting, and Docker Postgres for local dev/testing.
- **Phase 2: Database Schema, Migrations & Seed**
  - Author `prisma/schema.prisma` with all 17 required models, enums, unique constraints, and indexes.
  - Run initial migration and build idempotent `prisma/seed.ts` + CLI admin initialization (`pnpm admin:init`).
- **Phase 3: Core Services & Domain Modules**
  - Logger with secret redaction, timezone utilities (`Asia/Dhaka`), AlAdhan client + Hijri calendar caching & moon-sighting overrides, recurrence resolver (Gregorian & Hijri incl. variable 29/30 day lengths), smart content matching engine, template engine & Telegram safe HTML renderer, Telegram service (grammY + mock mode), and scheduler/worker core.
- **Phase 4: Authentication & Backend APIs**
  - Auth.js credentials flow, rate-limited login, route/API authorization helper, and all validated REST endpoints under `/api/**`.
- **Phase 5: Background Worker & Telegram Bot**
  - Persistent worker (`src/workers/index.ts`), `node-cron` calendar sync & minute scheduler, atomic job claiming, retry/backoff, Telegram 429 & blocked user handling, heartbeat, abandoned job recovery, and `pnpm worker:once` test command.
- **Phase 6: Admin Dashboard UI**
  - Design system (`#5A716B` primary, `#F7F9F8` light bg, light/dark themes, Geist/Inter + Noto Naskh Arabic + Hind Siliguri/Noto Sans Bengali, RTL Arabic support).
  - Collapsible sidebar, breadcrumbs, Dashboard KPIs + 7d/30d Recharts/SVG chart + quick actions, Calendar page, Events CRUD, Content Library CRUD, Schedules, Broadcasts with live preview & confirmation dialog, Subscribers table & CSV export, Delivery History, System Health, Settings & Templates.
- **Phase 7: Testing, Verification & Deployment**
  - Comprehensive Vitest unit/integration tests covering all 17 required scenarios.
  - Playwright E2E tests covering desktop and mobile layouts, auth, CRUD, calendar, broadcasts.
  - Dockerfile, `docker-compose.yml`, nginx example, and complete `README.md`.
