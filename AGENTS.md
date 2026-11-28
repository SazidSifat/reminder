# AGENTS.md — Daily Noor Engineering Guidelines

## Architecture & Conventions
- **Stack**: Next.js App Router, TypeScript (`strict: true`), Tailwind CSS, shadcn/ui, Prisma ORM + PostgreSQL, Auth.js v5, Zod, React Hook Form, grammY, node-cron, Vitest, Playwright.
- **Modular Monolith**: Business logic lives in `src/modules/*` and `src/services/*`. Route handlers under `src/app/api/*` validate inputs with Zod, enforce admin auth via `requireAdmin()`, delegate to modules, and return consistent JSON responses.
- **No Fake Religious Data**: Never fabricate Quran verses, translations, hadith texts, or gradings. Seeded verified examples must be clearly referenced; unverified items must stay `DRAFT`. Only `APPROVED` content is eligible for automated delivery.
- **Security**:
  - Every `/api/*` admin endpoint and `/(dashboard)/*` route requires an authenticated admin session.
  - Never expose `TELEGRAM_BOT_TOKEN`, `AUTH_SECRET`, `DATABASE_URL`, or `ADMIN_PASSWORD` to client components or logs.
  - Use `src/lib/logger.ts` so secrets are automatically redacted.
  - Block live broadcasts when `NODE_ENV === "test"` or `TELEGRAM_MODE === "mock"` unless explicitly targeting mock transport.
- **Reliability & Concurrency**:
  - Store timestamps in UTC (`Date` / `timestamptz`), evaluate schedules in configured timezone (`Asia/Dhaka` default).
  - Use unique constraints (`occurrenceKey`, `idempotencyKey`) and atomic conditional updates for job claiming so duplicate deliveries are prevented across restarts.
  - Only one grammY polling worker may run per token.

## Key Commands
- `pnpm dev` — Run Next.js development server
- `pnpm worker` — Run persistent Telegram bot + scheduler worker
- `pnpm worker:once` — Run one scheduler & calendar sync cycle (dev/test)
- `pnpm db:migrate` — Run Prisma migrations
- `pnpm db:seed` — Seed initial settings, built-in events, tags, templates, and example content
- `pnpm admin:init` — Create/update initial admin user from `ADMIN_EMAIL` & `ADMIN_PASSWORD`
- `pnpm typecheck` — Run `tsc --noEmit`
- `pnpm lint` — Run ESLint
- `pnpm test` — Run Vitest unit & integration suite
- `pnpm test:e2e` — Run Playwright browser tests
- `pnpm build` — Build Next.js production bundle
