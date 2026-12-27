# Personal Itinerary

AI-assisted personal planning workspace for everyday itineraries, tasks, availability, reminders, and document-grounded study plans.

## Documentation
- Product PRD: [personal_itinerary_app_prd.md](./personal_itinerary_app_prd.md)
- Technical PRD: [personal_itinerary_app_technical_prd.md](./personal_itinerary_app_technical_prd.md)

## Local Setup

1. Copy environment variables:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
   *(On Windows PowerShell where script execution policy blocks `npm.ps1`, use `npm.cmd install`.)*
3. Configure Supabase (local CLI with Docker, or a remote Supabase project) and push migrations in `supabase/migrations/`:
   ```bash
   supabase start
   supabase db reset
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts
- `npm run dev` — Start Next.js dev server
- `npm run build` — Production build
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint check
- `npm run test` — Run Vitest unit tests

## Phase 1 Migrations
1. `20261227000001_initial_schema.sql` — Enums, tables with composite `(id, user_id)` foreign keys, optimistic-locking `version` triggers, and `handle_new_user()` trigger.
2. `20261227000002_indexes.sql` — B-tree, GiST (`tstzrange`), and GIN (`tsvector`) indexes.
3. `20261227000003_rls_and_storage.sql` — RLS enabled on all `public` tables and private folder-scoped Storage buckets (`study-documents`, `profile-images`).
4. `20261227000004_apply_ai_proposal_rpc.sql` — Atomic `apply_ai_proposal()` SQL RPC with version conflict and fixed-commitment safeguards.

## Observability (Sentry + Vercel)
- **Project:** `theseventhjackal/personal-itinerary` (`javascript-nextjs`)
- **Configured signals:** Errors, Tracing (`1.0` dev / `0.1` prod), Logs (`consoleLoggingIntegration`), Session Replay (`0.1` session / `1.0` on error), plus Edge runtime (`src/sentry.edge.config.ts`).
- **Vercel environment variables:**
  - `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`
  - `SENTRY_AUTH_TOKEN` (build-time secret for uploading source maps via `withSentryConfig` in `next.config.ts`; never commit)
  - `environment` and `release` automatically read `VERCEL_ENV` / `NEXT_PUBLIC_VERCEL_ENV` and `VERCEL_GIT_COMMIT_SHA` / `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`.
- **GitHub Actions releases & source maps (optional):**
  1. Add `SENTRY_AUTH_TOKEN` as a repository secret.
  2. During release builds, create/finalize a release matching the app's commit SHA:
     ```bash
     sentry release create theseventhjackal/"$GITHUB_SHA" --project personal-itinerary
     sentry release set-commits theseventhjackal/"$GITHUB_SHA" --auto
     sentry release finalize theseventhjackal/"$GITHUB_SHA"
     sentry release deploy theseventhjackal/"$GITHUB_SHA" production
     ```
