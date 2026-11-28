# Daily Noor MVP — Development Checklist

## Phase 1: Project Initialization
- [x] Inspect workspace and environment tools
- [x] Create `PLAN.md`, `TASKS.md`, `AGENTS.md`
- [x] Initialize `package.json`, TypeScript strict config, Next.js App Router, Tailwind CSS
- [x] Configure shadcn/ui, Lucide React, Sonner, React Hook Form, Zod
- [x] Set up `.env.example`, `.env` (local dev, gitignored), and local PostgreSQL database
- [x] Configure Vitest and Playwright

## Phase 2: Database & Seed
- [x] Create complete `prisma/schema.prisma` (17 models, enums, constraints, indexes)
- [x] Generate and apply initial Prisma migration
- [x] Build `prisma/seed.ts` (settings, built-in Islamic events, tags, accurately sourced initial content, default message templates)
- [x] Implement `admin:init` CLI script using `ADMIN_EMAIL` and `ADMIN_PASSWORD`

## Phase 3: Core Services & Domain Logic
- [x] Implement `src/lib/logger.ts` (secret redaction), `src/lib/timezone.ts`, `src/lib/api-response.ts`
- [x] Implement `src/services/islamic-calendar/` (AlAdhan API client + fallback + Hijri month-length handling)
- [x] Implement `src/modules/calendar/` (DB cache, sync, manual overrides preserved on sync)
- [x] Implement `src/modules/events/` (CRUD, Gregorian & Hijri recurrence, date offsets)
- [x] Implement `src/modules/content/` (CRUD, tags, approved status enforcement)
- [x] Implement `src/modules/matching/` (deterministic topic matching, recent-delivery avoidance, conflict policies, missing-content issue logging)
- [x] Implement `src/modules/templates/` (placeholders, empty section removal, safe Telegram HTML, preview)
- [x] Implement `src/services/telegram/` (grammY bot `/start`, `/stop`, `/help`, message sender, mock mode, 429 & blocked user handling)

## Phase 4: Authentication & APIs
- [x] Implement Auth.js config, bcryptjs hashing, login rate limiter, `requireAdmin()` guard
- [x] Implement API endpoints: auth/login, dashboard, calendar & overrides, events, content, tags, schedules, broadcasts, subscribers, delivery history, settings, telegram test, worker health

## Phase 5: Background Worker & Scheduler
- [x] Implement `src/modules/scheduler/` (due schedule evaluation, unique occurrence/job IDs, atomic job claiming, retries, abandoned job recovery)
- [x] Implement `src/workers/index.ts` (single grammY polling instance, node-cron calendar sync & scheduler, heartbeat)
- [x] Implement `worker:once` CLI command for deterministic testing

## Phase 6: Admin Dashboard UI
- [x] Configure typography (Inter, Noto Naskh Arabic, Noto Sans Bengali), theme tokens (`#5A716B`, `#F7F9F8`, dark mode), RTL support
- [x] Build responsive collapsible sidebar, header, breadcrumbs, confirmation dialogs, toast notifications
- [x] Build Login page
- [x] Build Dashboard page (KPIs, dates, upcoming events, recent deliveries, statuses, 7d/30d chart, quick actions)
- [x] Build Islamic Calendar page (monthly grid, Gregorian+Hijri, Fridays, events, overrides)
- [x] Build Events page (search, filters, pagination, CRUD, duplicate, toggle, preview)
- [x] Build Content Library page (search, filters, CRUD, structured Quran/Hadith refs, status management)
- [x] Build Message Schedules page
- [x] Build Broadcasts page (create, preview, recipient count, confirmation dialog, status & delivery records)
- [x] Build Subscribers page (search, filter, pagination, deactivate, CSV export, stats)
- [x] Build Delivery History & System Health pages
- [x] Build Settings & Message Templates page

## Phase 7: Testing, Deployment & Documentation
- [x] Write and pass Vitest unit & integration test suite
- [x] Write and pass Playwright E2E tests (desktop + mobile)
- [x] Run `pnpm lint`, `pnpm typecheck`, `pnpm build` with zero errors
- [x] Create `Dockerfile`, `docker-compose.yml`, `docker/nginx.conf.example`
- [x] Validate Docker Compose configuration
- [x] Write comprehensive `README.md`
