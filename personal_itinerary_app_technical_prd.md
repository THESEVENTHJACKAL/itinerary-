# Technical Product Requirements Document (Technical PRD)
## Personal Itinerary & AI Planning App

**Document version:** 1.0  
**Status:** Draft for engineering review and implementation  
**Source document:** [personal_itinerary_app_prd.md](file:///C:/Users/LAPTOP/Projects/itinery/personal_itinerary_app_prd.md) (v1.0)  
**Target platform:** Responsive Web App / Progressive Web App (PWA); backend designed for future native mobile clients (iOS/Android)  
**Primary stack:** Next.js 15 (App Router, TypeScript), Tailwind CSS, shadcn/ui, Supabase (PostgreSQL 15+, Auth, Storage, Realtime, RLS), provider-agnostic AI layer  

---

## Document Control & Requirements Traceability

This Technical PRD translates every product requirement in [personal_itinerary_app_prd.md](file:///C:/Users/LAPTOP/Projects/itinery/personal_itinerary_app_prd.md) into concrete architecture, database schema, security controls, API contracts, deterministic algorithms, async pipelines, SLOs, and testing gates.

| Product PRD Section | Priority | Technical PRD Section(s) | Delivery Phase |
|---|---|---|---|
| §5.1 Authentication & user accounts | P0 | §4.2 (`profiles`, `audit_events`), §5.1–§5.6, §6.2 | Phase 1 |
| §5.2 Onboarding & planning preferences | P0 | §4.2 (`user_preferences`), §6.2, §11.1 | Phase 1 |
| §5.3 Home dashboard | P0 | §6.3, §7.2, §11.1–§11.4 | Phase 2 |
| §5.4 Calendar & itinerary management | P0 | §4.2 (`activities`, `recurrence_rules`, `activity_exceptions`), §6.3, §7.1, §7.3, §11.2 | Phase 2 |
| §5.5 Tasks, deadlines & priorities | P0 | §4.2 (`tasks`, `subtasks`), §6.4, §7.4 | Phase 2 |
| §5.6 Availability & free/busy periods | P0 | §4.2 (`availability_rules`, `availability_exceptions`), §7.2 | Phase 2 |
| §5.7 AI itinerary assistant | P0 | §4.2 (`ai_conversations`, `ai_messages`, `ai_plan_proposals`), §6.5, §7.4, §8 | Phase 3 |
| §5.8 AI study planner & document upload | P0 | §4.2 (`study_*`, `learning_resources`), §5.4, §6.6, §7.5, §8.6, §9 | Phase 4 |
| §5.9 Reminders & notifications | P0 in-app / P1 push & email | §4.2 (`notifications`, `notification_preferences`, `push_subscriptions`), §6.7, §10 | Phase 5 |
| §5.10 Progress & history | P0 basic / P1 analytics | §4.2 (`actual_duration_minutes`, `completed_at`), §6.8 | Phase 5 |
| §5.11 Search & filtering | P1 | §4.4 (indexes & FTS), §6.3–§6.4 | Phase 2 / 5 |
| §5.12 Settings & data controls | P0 | §5.6 (export & deletion), §6.2, §11.1 | Phase 1 / 6 |

---

## 1. Executive Summary & Architectural Principles

The Personal Itinerary App is an AI-assisted personal planning workspace uniting fixed commitments, flexible tasks, recurring rules, availability windows, reminders, and document-grounded study plans into one canonical timeline.

### 1.1 Engineering Principles

1. **Deterministic core, probabilistic assistant:** The LLM parses intent, prioritizes, explains, drafts study content, and proposes plans; deterministic TypeScript/SQL code owns time-zone/DST arithmetic, free/busy interval math, recurrence expansion, conflict detection, constraint validation, and persistence.
2. **Human-in-the-loop mutations:** No AI output writes directly to `activities`, `tasks`, or `study_sessions`. Every AI change is persisted as an immutable-target `ai_plan_proposals` record, validated server-side, previewed to the user, and applied inside a single atomic DB transaction with optimistic concurrency checks.
3. **Database-enforced tenant isolation:** Row Level Security (RLS) is paired with composite foreign keys `(parent_id, user_id)` so cross-user record attachment is impossible even if application code has a bug.
4. **Graceful degradation:** AI outages, rate limits, or document-parsing failures must never degrade manual CRUD, calendar views, task completion, or free/busy calculation.
5. **Mobile-first reliability:** All mutating endpoints support idempotency keys, optimistic version checks, and clean retry semantics for flaky mobile connections.
6. **Provider replaceability:** AI providers, email delivery, object parsing, and background job execution sit behind typed internal interfaces so vendors can be swapped without touching domain logic.
7. **Privacy by default:** Private study documents and schedule data are stored in private buckets, never sent to analytics, minimally scoped in AI prompts, and completely purged (DB + Storage blobs) on account deletion.

### 1.2 MVP Scope Boundaries

**In Scope (Technical MVP):**
- Email/password Auth with email verification and password reset (Supabase Auth).
- Responsive web app + installable PWA with read-only offline caching of the user's current itinerary snapshot.
- Day, week, month, and agenda views; drag-and-drop on desktop; sheet/modal rescheduling on mobile.
- Deterministic interval-based availability, conflict detection, and RFC 5545 recurrence expansion with single-instance exceptions.
- Server-side AI orchestration with structured JSON outputs, validation/repair loop, and atomic approval RPC.
- Async upload & extraction for PDF (text-based), DOCX, and TXT; chunked source grounding; topic extraction; study plan proposal; generated summaries, flashcards, quizzes, practice questions, checklists.
- In-app notifications (Realtime) + browser Notification API (foreground/SW when permitted); email & Web Push behind feature flags.
- Full data export (JSON) and cascading account deletion (DB + Storage).

**Explicitly Out of Scope (Deferred to v1.1+):**
- External calendar sync (Google/Outlook OAuth & CalDAV) — schema reserves `external_source` / `external_id` extension points only.
- OCR for scanned PDFs / PPTX / images (detected and reported cleanly).
- Offline write queue & CRDT/conflict-resolution sync.
- Native iOS/Android binaries (API surface stays REST/JSON + JWT-friendly so future mobile clients reuse `/api/v1/*`).
- Multi-user shared calendars, household permissions, or public itinerary links.

---

## 2. System Architecture

### 2.1 High-Level Component Diagram

```mermaid
flowchart TB
  subgraph Client["Client Layer (Browser / PWA)"]
    UI["Next.js App Router UI<br/>(React 19 + Tailwind + shadcn/ui)"]
    Cal["Calendar / Agenda Engine<br/>(FullCalendar + Mobile List)"]
    SW["Service Worker (PWA)<br/>Read-only cache + Web Push"]
  end

  subgraph AppServer["Application Server (Next.js Server / Vercel)"]
    API["REST API Routes (/api/v1/*)<br/>+ Server Components (SSR)"]
    AuthMW["Auth, Rate Limit &<br/>Idempotency Middleware"]
    Core["Deterministic Domain Engines<br/>(TZ/DST, Recurrence, Free/Busy,<br/>Conflict & Proposal Validator)"]
    AIOrch["AI Orchestration Service<br/>(Adapter, Prompt Builder, Zod Repair)"]
    Workers["Async Worker Handlers<br/>(Doc Parser, Resource Gen, Reminders)"]
  end

  subgraph Supabase["Supabase Platform"]
    SupaAuth["Supabase Auth (JWT / Email)"]
    PG["PostgreSQL 15+<br/>(RLS + Composite FKs + RPCs)"]
    Storage["Private Storage Buckets<br/>(study-documents, profile-images)"]
    RT["Supabase Realtime<br/>(Postgres Changes over WS)"]
    Cron["pg_cron / Scheduler<br/>(Reminder sweep, Job trigger, TTL)"]
  end

  subgraph External["External Services (Server-Only)"]
    LLM["AI Provider(s)<br/>(OpenAI / Anthropic / Gemini)"]
    Email["Email Provider (P1)<br/>(Resend / Postmark)"]
    Obs["Observability<br/>(Sentry + Structured Logs)"]
  end

  UI -->|"HTTPS + Cookie/JWT"| API
  UI <-->|"WSS (RLS-scoped)"| RT
  UI -->|"Short-lived Signed URL"| Storage
  SW -.->|"Cache static & GET"| UI

  API --> AuthMW
  AuthMW --> Core
  AuthMW --> AIOrch
  AuthMW --> SupaAuth
  Core --> PG
  AIOrch --> PG
  AIOrch -->|"HTTPS (Server Key)"| LLM
  Workers --> Storage
  Workers --> PG
  Workers --> LLM
  Workers --> Email
  Cron -->|"Signed HTTP / Secret"| Workers
  PG --> RT
  AppServer --> Obs
```

### 2.2 Runtime & Trust Boundaries

| Boundary | Rule |
|---|---|
| **Browser ↔ Next.js** | Session managed via Supabase Auth HTTP-only cookies (`@supabase/ssr`) for web; API routes also accept `Authorization: Bearer <jwt>` for future mobile clients. No secrets, no `SUPABASE_SERVICE_ROLE_KEY`, no LLM API keys in client bundles. |
| **Browser ↔ Supabase Storage** | Direct upload/download only via short-lived signed URLs issued by `/api/v1/*` after ownership & quota checks, scoped to `{user_id}/...`. Buckets remain private. |
| **Browser ↔ Supabase Realtime** | Authenticated WebSocket channel filtered by RLS; clients subscribe only to their own changes on `activities`, `tasks`, `study_documents`, `notifications`, and `ai_plan_proposals`. |
| **Next.js ↔ PostgreSQL** | Normal requests use user-scoped Supabase client (subject to RLS). Elevated `service_role` client is restricted exclusively to: (a) background workers (`background_jobs`, reminder dispatch), (b) storage object deletion during account deletion, and (c) atomic internal RPCs that still verify `p_user_id` explicitly. |
| **Next.js ↔ AI Providers** | All prompts constructed server-side. Uploaded document text is wrapped as untrusted data delimiters. Model responses are never rendered as raw HTML and never executed directly. |
| **Scheduler ↔ Worker Endpoints** | `pg_cron` / external cron invokes internal worker routes authenticated via constant-time HMAC/bearer secret (`CRON_SECRET`) and IP/network restriction where supported. |

### 2.3 Cross-Device Synchronization Model

- **Source of truth:** PostgreSQL is authoritative; clients maintain normalized query cache (TanStack Query).
- **Live sync:** Supabase Realtime subscriptions on `activities`, `tasks`, `subtasks`, `study_documents`, `study_sessions`, `ai_plan_proposals`, and `notifications` trigger targeted cache invalidation (or row merge using `version` / `updated_at`).
- **Conflict handling:** Updates send `expected_version`. If the DB row's `version` has incremented (e.g., edited on phone while laptop form was open), the API returns `409 Conflict` with the latest server snapshot so the UI can prompt reload/merge instead of silently clobbering.
- **Reconnection:** On `visibilitychange` (tab foreground) or WebSocket reconnect, clients refetch active date-window queries to recover any missed Realtime events.

---

## 3. Technology Stack & Architectural Decisions (ADRs)

| ID | Area | Decision | Rationale | Alternatives Considered |
|---|---|---|---|---|
| **ADR-01** | Web Framework | **Next.js 15 (App Router) + TypeScript strict** | Unified SSR, React 19, API routes, excellent Vercel/container deployability, shared Zod schemas between UI & API. | Separate React SPA + FastAPI/Express (adds repo/ops overhead for MVP). |
| **ADR-02** | Backend API Layer | **Next.js Route Handlers (`/api/v1/*`)** (avoiding Server Actions for core domain API) | Versioned REST/JSON endpoints are directly reusable by future native mobile clients, easily support `Idempotency-Key`, structured HTTP status codes, and automated integration tests. | Server Actions only (awkward for mobile clients & external cron); Supabase Edge Functions only (Deno ecosystem friction for PDF/DOCX libs). |
| **ADR-03** | Database & Auth | **Supabase (PostgreSQL 15+, Auth, Storage, Realtime)** | Matches Product PRD §9, provides native RLS, `tstzrange` math, transactions/RPCs, and integrated Auth + private Storage. | Self-hosted Postgres + Auth.js + S3 (higher ops burden for MVP). |
| **ADR-04** | Async Job Processing | **DB-backed `background_jobs` table + worker endpoint** (behind a `JobQueue` interface, swappable to Inngest/Trigger.dev/pgmq) | Zero extra paid infra needed for MVP; supports atomic claim (`FOR UPDATE SKIP LOCKED`), retries, exponential backoff, dead-letter status, and job status polling + Realtime updates. | Inline synchronous processing (timeouts on large PDFs, blocks UX). |
| **ADR-05** | Recurrence Strategy | **RFC 5545 `rrule` string + `activity_exceptions` table, lazy expansion** | Avoids infinite pre-materialized rows, cleanly handles DST wall-clock rules (`BYHOUR`/`BYMINUTE` in IANA TZ), supports "edit this occurrence" vs "edit series". | Pre-generating N future rows (hard to edit series, stale on TZ changes). |
| **ADR-06** | AI Integration | **Provider-agnostic `AIProvider` adapter + strict Zod structured output** | Isolates vendor SDKs, enables tiering (fast model vs reasoning model), simplifies prompt/eval testing and switching providers (OpenAI / Anthropic / Gemini). | Hard-coding one vendor SDK inside route handlers. |
| **ADR-07** | Document Parsing | **Server-side Node extraction: `pdfjs-dist` (via `unpdf`), `mammoth` (DOCX), `TextDecoder`/`chardet` (TXT)** | Works in Node serverless/container runtimes without native binaries/Python; preserves page numbers (PDF) and heading structure (DOCX) needed for source citations. | Python microservice (`pymupdf`) — cleaner OCR later, defer until OCR phase. |
| **ADR-08** | Calendar UI | **FullCalendar React (Day/Week/Month/List) on desktop; custom accessible Agenda/Timeline on `<768px`** | Battle-tested drag/drop, resize, and keyboard/ARIA hooks on desktop; avoids cramped grid UX on small phones (Product PRD §12.5). | Building a custom week/month grid from scratch (high bug/a11y risk). |
| **ADR-09** | Client State | **TanStack Query v5 + React Hook Form + Zod** | Predictable cache invalidation, optimistic UI for task completion, easy `409 Conflict` handling, shared validation schemas with backend. | Global Redux/Zustand store mirroring DB tables (stale sync bugs). |
| **ADR-10** | Date/Time Library | **Temporal polyfill or `date-fns` v4 + `@date-fns/tz` (or Luxon)** | Reliable IANA time-zone conversions and DST edge-case handling across server & client. **Rule:** No raw `new Date().getHours()` business logic anywhere. | Native `Date` only (broken TZ/DST handling). |

---

## 4. Data Architecture & PostgreSQL Schema

### 4.1 Entity-Relationship Diagram

```mermaid
erDiagram
  profiles ||--|| user_preferences : has
  profiles ||--|| notification_preferences : has
  profiles ||--o{ availability_rules : defines
  profiles ||--o{ availability_exceptions : defines
  profiles ||--o{ tasks : owns
  tasks ||--o{ subtasks : contains
  profiles ||--o{ activities : owns
  tasks ||--o{ activities : "optionally scheduled as"
  activities ||--o{ activity_exceptions : overrides
  activities ||--o| recurrence_rules : repeats
  tasks ||--o| recurrence_rules : repeats

  profiles ||--o{ study_projects : owns
  study_projects ||--o{ study_documents : contains
  study_documents ||--o{ study_document_chunks : extracts
  study_projects ||--o{ study_topics : contains
  study_document_chunks ||--o{ study_topics : grounds
  study_projects ||--o{ study_sessions : schedules
  study_topics ||--o{ study_sessions : covers
  activities ||--o| study_sessions : "mirrored in itinerary"
  study_projects ||--o{ learning_resources : produces
  study_topics ||--o{ learning_resources : "scoped to"

  profiles ||--o{ ai_conversations : owns
  ai_conversations ||--o{ ai_messages : contains
  ai_conversations ||--o{ ai_plan_proposals : generates
  profiles ||--o{ ai_plan_proposals : reviews
  profiles ||--o{ notifications : receives
  profiles ||--o{ push_subscriptions : registers
```

### 4.2 Schema Design Improvements Over Logical PRD Model

Key additions & hardening applied while preserving all Product PRD §9 concepts:

1. **Composite tenant-isolation FKs:** Every parent table declares `UNIQUE (id, user_id)` so child tables enforce `FOREIGN KEY (parent_id, user_id) REFERENCES parent(id, user_id) ON DELETE CASCADE`.
2. **No polymorphic orphan FKs:** `recurrence_rules` uses typed nullable FKs (`activity_id`, `task_id`) with `CHECK (num_nonnulls(activity_id, task_id) = 1)`.
3. **Missing operational tables added:** `user_preferences`, `notification_preferences`, `activity_exceptions`, `study_document_chunks`, `ai_conversations`, `ai_messages`, `push_subscriptions`, `background_jobs`, `idempotency_keys`, `ai_usage_logs`, `audit_events`.
4. **Optimistic concurrency:** `version integer NOT NULL DEFAULT 1` + auto-increment trigger on mutable entities (`activities`, `tasks`, `study_projects`, `study_topics`, `study_sessions`).
5. **Typed PostgreSQL enums** instead of free-text status fields.
6. **Future-proof extension fields:** Nullable `external_source`, `external_id` on `activities` for future Google/Outlook sync without breaking migrations.
7. **Progress tracking columns:** `actual_duration_minutes`, `completed_at`, `missed_at` on `activities` and `study_sessions`.
8. **Bidirectional itinerary linkage:** `activities.task_id` links scheduled task blocks back to their `tasks` record; `study_sessions.activity_id` links study sessions to their itinerary block.

### 4.3 Core PostgreSQL DDL

```sql
-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Enums
CREATE TYPE time_format_enum AS ENUM ('12h', '24h');
CREATE TYPE priority_enum AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE activity_category_enum AS ENUM (
  'work', 'study', 'personal', 'appointment', 'errand',
  'health_fitness', 'family_social', 'rest', 'other'
);
CREATE TYPE activity_status_enum AS ENUM (
  'planned', 'in_progress', 'completed', 'skipped', 'rescheduled'
);
CREATE TYPE activity_source_enum AS ENUM ('manual', 'ai', 'study_plan', 'integration');
CREATE TYPE task_status_enum AS ENUM ('todo', 'scheduled', 'in_progress', 'completed', 'cancelled');
CREATE TYPE availability_type_enum AS ENUM ('available', 'unavailable');
CREATE TYPE recurrence_freq_enum AS ENUM ('daily', 'weekly', 'monthly', 'custom');
CREATE TYPE study_project_status_enum AS ENUM ('active', 'completed', 'archived');
CREATE TYPE doc_processing_status_enum AS ENUM ('pending_upload', 'uploaded', 'processing', 'processed', 'failed');
CREATE TYPE study_topic_status_enum AS ENUM ('not_started', 'in_progress', 'completed');
CREATE TYPE study_session_status_enum AS ENUM ('planned', 'completed', 'missed', 'rescheduled');
CREATE TYPE learning_resource_type_enum AS ENUM (
  'summary', 'key_terms', 'flashcards', 'quiz', 'practice_questions', 'checklist'
);
CREATE TYPE proposal_type_enum AS ENUM ('daily_plan', 'weekly_plan', 'reschedule', 'study_plan', 'slot_suggestion');
CREATE TYPE proposal_status_enum AS ENUM ('pending', 'approved', 'partially_approved', 'rejected', 'expired');
CREATE TYPE notification_status_enum AS ENUM ('pending', 'sent', 'read', 'cancelled', 'failed');
CREATE TYPE notification_channel_enum AS ENUM ('in_app', 'browser', 'push', 'email');
CREATE TYPE job_status_enum AS ENUM ('queued', 'running', 'succeeded', 'failed', 'dead_letter');

-- Trigger helpers
CREATE OR REPLACE FUNCTION set_updated_at_and_version()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  NEW.version = OLD.version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Profiles & Preferences
CREATE TABLE profiles (
  id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name        text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 120),
  email               text NOT NULL,
  timezone            text NOT NULL DEFAULT 'UTC', -- Validated IANA TZ at app layer
  time_format         time_format_enum NOT NULL DEFAULT '24h',
  preferred_language  text NOT NULL DEFAULT 'en',
  avatar_storage_path text,
  onboarding_completed_at timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_preferences (
  user_id                  uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  wake_time                time NOT NULL DEFAULT '07:00',
  sleep_time               time NOT NULL DEFAULT '23:00',
  week_start_day           smallint NOT NULL DEFAULT 1 CHECK (week_start_day BETWEEN 0 AND 6), -- 0=Sun, 1=Mon
  plan_weekends            boolean NOT NULL DEFAULT true,
  break_frequency_minutes  integer NOT NULL DEFAULT 50 CHECK (break_frequency_minutes BETWEEN 15 AND 240),
  break_duration_minutes   integer NOT NULL DEFAULT 10 CHECK (break_duration_minutes BETWEEN 0 AND 60),
  default_buffer_minutes   integer NOT NULL DEFAULT 5 CHECK (default_buffer_minutes BETWEEN 0 AND 60),
  preferred_windows        jsonb NOT NULL DEFAULT '{}'::jsonb,
    -- e.g. {"study": [{"start":"09:00","end":"12:00"}], "health_fitness":[{"start":"17:00","end":"19:00"}]}
  ai_planning_style        text NOT NULL DEFAULT 'balanced' CHECK (ai_planning_style IN ('balanced','focused','relaxed')),
  ai_auto_buffer           boolean NOT NULL DEFAULT true,
  max_daily_scheduled_minutes integer NOT NULL DEFAULT 600 CHECK (max_daily_scheduled_minutes BETWEEN 60 AND 1200),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

-- 2. Availability
CREATE TABLE availability_rules (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day_of_week       smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sun..6=Sat
  start_time        time NOT NULL,
  end_time          time NOT NULL,
  availability_type availability_type_enum NOT NULL,
  label             text CHECK (char_length(label) <= 80),
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (start_time <> end_time), -- Overnight spans allowed: start_time > end_time wraps midnight
  UNIQUE (id, user_id)
);

CREATE TABLE availability_exceptions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_at       timestamptz NOT NULL,
  end_at         timestamptz NOT NULL,
  exception_type availability_type_enum NOT NULL,
  note           text CHECK (char_length(note) <= 280),
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  UNIQUE (id, user_id)
);

-- 3. Tasks & Subtasks
CREATE TABLE tasks (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title                      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description                text CHECK (char_length(description) <= 4000),
  estimated_duration_minutes integer NOT NULL DEFAULT 30 CHECK (estimated_duration_minutes BETWEEN 5 AND 1440),
  deadline_at                timestamptz,
  earliest_start_at          timestamptz,
  latest_end_at              timestamptz,
  preferred_time_window      jsonb, -- e.g. {"start":"09:00","end":"12:00","days":[1,2,3,4,5]}
  priority                   priority_enum NOT NULL DEFAULT 'medium',
  status                     task_status_enum NOT NULL DEFAULT 'todo',
  category                   activity_category_enum NOT NULL DEFAULT 'other',
  completed_at               timestamptz,
  version                    integer NOT NULL DEFAULT 1,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  CHECK (latest_end_at IS NULL OR earliest_start_at IS NULL OR latest_end_at > earliest_start_at),
  UNIQUE (id, user_id)
);

CREATE TABLE subtasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id      uuid NOT NULL,
  user_id      uuid NOT NULL,
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  is_completed boolean NOT NULL DEFAULT false,
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, user_id) REFERENCES tasks(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

-- 4. Activities (Canonical Itinerary Items)
CREATE TABLE activities (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  task_id                 uuid,
  title                   text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description             text CHECK (char_length(description) <= 4000),
  category                activity_category_enum NOT NULL DEFAULT 'other',
  start_at                timestamptz NOT NULL,
  end_at                  timestamptz NOT NULL,
  timezone                text NOT NULL DEFAULT 'UTC', -- Snapshot TZ for recurring wall-clock fidelity
  is_fixed                boolean NOT NULL DEFAULT false,
  allow_overlap           boolean NOT NULL DEFAULT false,
  priority                priority_enum NOT NULL DEFAULT 'medium',
  status                  activity_status_enum NOT NULL DEFAULT 'planned',
  location                text CHECK (char_length(location) <= 280),
  prep_buffer_minutes     integer NOT NULL DEFAULT 0 CHECK (prep_buffer_minutes BETWEEN 0 AND 180),
  reminder_lead_minutes   integer CHECK (reminder_lead_minutes IS NULL OR reminder_lead_minutes BETWEEN 0 AND 10080),
  source                  activity_source_enum NOT NULL DEFAULT 'manual',
  actual_duration_minutes integer CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes BETWEEN 0 AND 1440),
  completed_at            timestamptz,
  missed_at               timestamptz,
  external_source         text, -- Reserved for future Google/Outlook sync
  external_id             text,
  version                 integer NOT NULL DEFAULT 1,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  FOREIGN KEY (task_id, user_id) REFERENCES tasks(id, user_id) ON DELETE SET NULL (task_id),
  UNIQUE (id, user_id)
);

CREATE TABLE recurrence_rules (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity_id  uuid,
  task_id      uuid,
  frequency    recurrence_freq_enum NOT NULL,
  interval     integer NOT NULL DEFAULT 1 CHECK (interval BETWEEN 1 AND 365),
  days_of_week smallint[] CHECK (days_of_week IS NULL OR days_of_week <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  rrule        text NOT NULL, -- Canonical RFC 5545 RRULE (without DTSTART)
  timezone     text NOT NULL DEFAULT 'UTC',
  ends_at      timestamptz,
  occurrence_count integer CHECK (occurrence_count IS NULL OR occurrence_count BETWEEN 1 AND 1000),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(activity_id, task_id) = 1),
  FOREIGN KEY (activity_id, user_id) REFERENCES activities(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, user_id) REFERENCES tasks(id, user_id) ON DELETE CASCADE,
  UNIQUE (activity_id),
  UNIQUE (task_id)
);

CREATE TABLE activity_exceptions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                uuid NOT NULL,
  activity_id            uuid NOT NULL,
  original_start_at      timestamptz NOT NULL,
  exception_kind         text NOT NULL CHECK (exception_kind IN ('cancelled', 'override')),
  override_title         text,
  override_start_at      timestamptz,
  override_end_at        timestamptz,
  override_status        activity_status_enum,
  override_notes         text,
  actual_duration_minutes integer,
  completed_at           timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  CHECK (exception_kind = 'cancelled' OR override_start_at IS NULL OR override_end_at > override_start_at),
  FOREIGN KEY (activity_id, user_id) REFERENCES activities(id, user_id) ON DELETE CASCADE,
  UNIQUE (activity_id, original_start_at)
);

-- 5. Study Planner & Source Grounding
CREATE TABLE study_projects (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name                     text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  goal_description         text CHECK (char_length(goal_description) <= 2000),
  target_date              date,
  preferred_session_minutes integer NOT NULL DEFAULT 60 CHECK (preferred_session_minutes BETWEEN 15 AND 240),
  available_days           smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::smallint[],
  rest_days                smallint[] NOT NULL DEFAULT ARRAY[]::smallint[],
  daily_study_cap_minutes  integer NOT NULL DEFAULT 180 CHECK (daily_study_cap_minutes BETWEEN 15 AND 720),
  status                   study_project_status_enum NOT NULL DEFAULT 'active',
  version                  integer NOT NULL DEFAULT 1,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE study_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_project_id  uuid NOT NULL,
  file_name         text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),
  storage_path      text NOT NULL UNIQUE,
  mime_type         text NOT NULL,
  file_size_bytes   bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520), -- 20 MiB
  sha256_hash       text,
  page_count        integer,
  char_count        integer,
  processing_status doc_processing_status_enum NOT NULL DEFAULT 'pending_upload',
  error_code        text, -- e.g. SCANNED_PDF_UNSUPPORTED, CORRUPT_FILE, QUOTA_EXCEEDED
  extraction_error  text,
  processed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES study_projects(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE study_document_chunks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_document_id uuid NOT NULL,
  chunk_index       integer NOT NULL,
  page_start        integer,
  page_end          integer,
  section_heading   text,
  content           text NOT NULL,
  token_estimate    integer NOT NULL,
  tsv               tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(section_heading,'') || ' ' || content)) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_document_id, user_id) REFERENCES study_documents(id, user_id) ON DELETE CASCADE,
  UNIQUE (study_document_id, chunk_index),
  UNIQUE (id, user_id)
);

CREATE TABLE study_topics (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    uuid NOT NULL,
  study_project_id           uuid NOT NULL,
  study_document_id          uuid,
  subject                    text CHECK (char_length(subject) <= 120),
  title                      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description                text CHECK (char_length(description) <= 2000),
  source_reference           jsonb, -- {"document_id","file_name","page_start","page_end","section_heading","chunk_ids":[]}
  confidence_level           smallint CHECK (confidence_level IS NULL OR confidence_level BETWEEN 1 AND 5),
  estimated_duration_minutes integer NOT NULL DEFAULT 45 CHECK (estimated_duration_minutes BETWEEN 10 AND 600),
  priority                   priority_enum NOT NULL DEFAULT 'medium',
  status                     study_topic_status_enum NOT NULL DEFAULT 'not_started',
  is_user_confirmed          boolean NOT NULL DEFAULT false,
  revision_date              date,
  sort_order                 integer NOT NULL DEFAULT 0,
  version                    integer NOT NULL DEFAULT 1,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_document_id, user_id) REFERENCES study_documents(id, user_id) ON DELETE SET NULL (study_document_id),
  UNIQUE (id, user_id)
);

CREATE TABLE study_sessions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL,
  study_project_id        uuid NOT NULL,
  study_topic_id          uuid,
  activity_id             uuid,
  start_at                timestamptz NOT NULL,
  end_at                  timestamptz NOT NULL,
  status                  study_session_status_enum NOT NULL DEFAULT 'planned',
  actual_duration_minutes integer,
  completed_at            timestamptz,
  version                 integer NOT NULL DEFAULT 1,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  FOREIGN KEY (study_project_id, user_id) REFERENCES study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_topic_id, user_id) REFERENCES study_topics(id, user_id) ON DELETE SET NULL (study_topic_id),
  FOREIGN KEY (activity_id, user_id) REFERENCES activities(id, user_id) ON DELETE SET NULL (activity_id),
  UNIQUE (id, user_id)
);

CREATE TABLE learning_resources (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_project_id  uuid NOT NULL,
  study_topic_id    uuid,
  resource_type     learning_resource_type_enum NOT NULL,
  title             text NOT NULL,
  content           jsonb NOT NULL, -- Validated per resource_type Zod schema
  source_references jsonb NOT NULL DEFAULT '[]'::jsonb,
  grounding_status  text NOT NULL DEFAULT 'document_grounded' CHECK (grounding_status IN ('document_grounded', 'insufficient_source')),
  model_used        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_topic_id, user_id) REFERENCES study_topics(id, user_id) ON DELETE SET NULL (study_topic_id)
);

-- 6. AI Conversations, Proposals & Telemetry
CREATE TABLE ai_conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title      text CHECK (char_length(title) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE ai_plan_proposals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  conversation_id uuid,
  study_project_id uuid,
  proposal_type   proposal_type_enum NOT NULL,
  proposal_data   jsonb NOT NULL,      -- Typed ScheduledProposalPayload (items, unscheduled, conflicts, assumptions)
  validation_report jsonb NOT NULL,    -- Output of deterministic validator
  context_versions jsonb NOT NULL DEFAULT '{}'::jsonb, -- Map of entity_id -> version at generation time
  status          proposal_status_enum NOT NULL DEFAULT 'pending',
  expires_at      timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz,
  FOREIGN KEY (conversation_id, user_id) REFERENCES ai_conversations(id, user_id) ON DELETE SET NULL (conversation_id),
  FOREIGN KEY (study_project_id, user_id) REFERENCES study_projects(id, user_id) ON DELETE SET NULL (study_project_id),
  UNIQUE (id, user_id)
);

CREATE TABLE ai_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL,
  conversation_id uuid NOT NULL,
  role            text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content         text NOT NULL,
  proposal_id     uuid,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (conversation_id, user_id) REFERENCES ai_conversations(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (proposal_id, user_id) REFERENCES ai_plan_proposals(id, user_id) ON DELETE SET NULL (proposal_id)
);

CREATE TABLE ai_usage_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  operation     text NOT NULL, -- itinerary_plan, topic_extract, study_plan, resource_gen, chat
  provider      text NOT NULL,
  model         text NOT NULL,
  input_tokens  integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  latency_ms    integer NOT NULL,
  succeeded     boolean NOT NULL,
  error_code    text,
  created_at    timestamptz NOT NULL DEFAULT now()
); -- Note: NO raw prompts or document bodies stored here (Product PRD §12.3, §13)

-- 7. Notifications & Push
CREATE TABLE notification_preferences (
  user_id                 uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  in_app_enabled          boolean NOT NULL DEFAULT true,
  browser_enabled         boolean NOT NULL DEFAULT false,
  push_enabled            boolean NOT NULL DEFAULT false,
  email_enabled           boolean NOT NULL DEFAULT false,
  default_lead_minutes    integer NOT NULL DEFAULT 15 CHECK (default_lead_minutes BETWEEN 0 AND 1440),
  quiet_hours_start       time,
  quiet_hours_end         time,
  daily_summary_enabled   boolean NOT NULL DEFAULT false,
  daily_summary_time      time DEFAULT '07:30',
  weekly_reminder_enabled boolean NOT NULL DEFAULT false,
  weekly_reminder_day     smallint DEFAULT 0 CHECK (weekly_reminder_day BETWEEN 0 AND 6),
  weekly_reminder_time    time DEFAULT '18:00',
  enabled_types           jsonb NOT NULL DEFAULT '{
    "upcoming_activity": true,
    "study_session": true,
    "task_deadline": true,
    "overdue_task": true,
    "schedule_conflict": true,
    "ai_proposal": true,
    "daily_summary": false,
    "weekly_reminder": false
  }'::jsonb,
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity_id       uuid,
  task_id           uuid,
  proposal_id       uuid,
  notification_type text NOT NULL,
  channel           notification_channel_enum NOT NULL DEFAULT 'in_app',
  title             text NOT NULL,
  body              text NOT NULL,
  dedupe_key        text NOT NULL,
  scheduled_for     timestamptz NOT NULL,
  sent_at           timestamptz,
  read_at           timestamptz,
  status            notification_status_enum NOT NULL DEFAULT 'pending',
  attempt_count     smallint NOT NULL DEFAULT 0,
  last_error        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (activity_id, user_id) REFERENCES activities(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, user_id) REFERENCES tasks(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (proposal_id, user_id) REFERENCES ai_plan_proposals(id, user_id) ON DELETE CASCADE,
  UNIQUE (user_id, dedupe_key)
);

CREATE TABLE push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Reliability & Ops Tables
CREATE TABLE background_jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES profiles(id) ON DELETE CASCADE,
  job_type      text NOT NULL, -- extract_document, generate_study_resources, delete_user_storage, etc.
  payload       jsonb NOT NULL,
  status        job_status_enum NOT NULL DEFAULT 'queued',
  attempts      smallint NOT NULL DEFAULT 0,
  max_attempts  smallint NOT NULL DEFAULT 3,
  run_after     timestamptz NOT NULL DEFAULT now(),
  locked_at     timestamptz,
  locked_by     text,
  last_error    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz
);

CREATE TABLE idempotency_keys (
  user_id       uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  key           text NOT NULL,
  method        text NOT NULL,
  path          text NOT NULL,
  request_hash  text NOT NULL,
  response_code integer,
  response_body jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  PRIMARY KEY (user_id, key)
);

CREATE TABLE audit_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid, -- nullable so account deletion audit persists without PII
  event_type  text NOT NULL, -- proposal_approved, proposal_rejected, account_deleted, data_exported
  entity_type text,
  entity_id   uuid,
  metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Version triggers
CREATE TRIGGER trg_activities_ver BEFORE UPDATE ON activities FOR EACH ROW EXECUTE FUNCTION set_updated_at_and_version();
CREATE TRIGGER trg_tasks_ver BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at_and_version();
CREATE TRIGGER trg_study_projects_ver BEFORE UPDATE ON study_projects FOR EACH ROW EXECUTE FUNCTION set_updated_at_and_version();
CREATE TRIGGER trg_study_topics_ver BEFORE UPDATE ON study_topics FOR EACH ROW EXECUTE FUNCTION set_updated_at_and_version();
CREATE TRIGGER trg_study_sessions_ver BEFORE UPDATE ON study_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at_and_version();
CREATE TRIGGER trg_profiles_upd BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_prefs_upd BEFORE UPDATE ON user_preferences FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_notif_prefs_upd BEFORE UPDATE ON notification_preferences FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

### 4.4 Critical Indexes

```sql
-- Calendar & Agenda range queries (hot path)
CREATE INDEX idx_activities_user_range ON activities (user_id, start_at, end_at) WHERE status <> 'rescheduled';
CREATE INDEX idx_activities_user_gist ON activities USING gist (user_id, tstzrange(start_at, end_at, '[)'));
CREATE INDEX idx_activities_user_title_fts ON activities USING gin (to_tsvector('english', title || ' ' || coalesce(description,'')));
CREATE INDEX idx_activities_user_cat_status ON activities (user_id, category, status);

-- Availability
CREATE INDEX idx_avail_rules_user_day ON availability_rules (user_id, day_of_week) WHERE is_active = true;
CREATE INDEX idx_avail_exc_user_range ON availability_exceptions (user_id, start_at, end_at);

-- Tasks
CREATE INDEX idx_tasks_user_status_deadline ON tasks (user_id, status, deadline_at);
CREATE INDEX idx_tasks_user_priority ON tasks (user_id, priority) WHERE status IN ('todo', 'in_progress');
CREATE INDEX idx_tasks_user_title_fts ON tasks USING gin (to_tsvector('english', title || ' ' || coalesce(description,'')));

-- Study planner & grounded retrieval
CREATE INDEX idx_doc_chunks_doc ON study_document_chunks (study_document_id, chunk_index);
CREATE INDEX idx_doc_chunks_tsv ON study_document_chunks USING gin (tsv);
CREATE INDEX idx_study_topics_project_status ON study_topics (study_project_id, status);
CREATE INDEX idx_study_sessions_user_range ON study_sessions (user_id, start_at, end_at);

-- Proposals, Notifications, Jobs & TTL sweeps
CREATE INDEX idx_proposals_user_pending ON ai_plan_proposals (user_id, status, expires_at) WHERE status = 'pending';
CREATE INDEX idx_notifications_due ON notifications (scheduled_for, status) WHERE status = 'pending';
CREATE INDEX idx_notifications_user_recent ON notifications (user_id, scheduled_for DESC);
CREATE INDEX idx_jobs_poll ON background_jobs (status, run_after) WHERE status = 'queued';
CREATE INDEX idx_ai_usage_user_day ON ai_usage_logs (user_id, created_at DESC);
CREATE INDEX idx_idempotency_exp ON idempotency_keys (expires_at);
```

> [!NOTE]
> **Why no DB `EXCLUDE` constraint on `activities` overlaps?** Product PRD §8.3 allows explicit user-approved overlaps (e.g., overlapping recurring commitments or flexible reminders during appointments). Therefore overlap checking is performed by the deterministic Conflict Engine (§7.3) with explicit warning flags, while `tstzrange` GiST index makes overlap queries sub-millisecond.

### 4.5 Auth Signup Provisioning Trigger

On `auth.users` insert, a `SECURITY DEFINER` trigger automatically creates default rows in `profiles`, `user_preferences`, and `notification_preferences` inside the signup transaction so the app never encounters missing-profile states.

---

## 5. Security, Privacy & Row Level Security (RLS)

### 5.1 RLS Policy Template

Enable RLS on **every** table in `public` (zero exceptions). `background_jobs`, `idempotency_keys`, and `audit_events` grant **no** client `anon`/`authenticated` policies (server-only via `service_role`).

```sql
-- Example: profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_own ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY profiles_update_own ON profiles FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());
-- Inserts handled by auth trigger; deletes handled via server deletion flow.

-- Standard template for user-owned tables (activities, tasks, subtasks, availability_*,
-- recurrence_rules, activity_exceptions, study_*, learning_resources, ai_conversations,
-- ai_messages, ai_plan_proposals, push_subscriptions)
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY activities_own_all ON activities
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Read-only to user for telemetry/notifications managed by server
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_select_own ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY notifications_update_own ON notifications FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
-- Server creates/sends notifications via service_role.
```

### 5.2 Supabase Storage Security

| Bucket | Public | Allowed MIME | Max Size | Path Convention |
|---|---|---|---|---|
| `study-documents` | **No** | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain` | 20 MiB | `{user_id}/{study_project_id}/{document_id}.{ext}` |
| `profile-images` | **No** | `image/jpeg`, `image/png`, `image/webp` | 2 MiB | `{user_id}/avatar.{ext}` |

Storage RLS rule:
```sql
CREATE POLICY storage_user_folder_rw ON storage.objects
  FOR ALL
  USING (
    bucket_id IN ('study-documents', 'profile-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id IN ('study-documents', 'profile-images')
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
```
Downloads use signed URLs with `expiresIn: 300` (5 minutes) and `Content-Disposition: attachment` for `study-documents` to neutralize inline XSS.

### 5.3 Upload Security Pipeline

1. Server validates project ownership, file count quota (default: 10 docs / project), storage quota (default: 100 MiB / project), declared extension, and size before issuing a signed upload URL.
2. Client uploads directly to Storage (keeps large payloads off Next.js serverless memory limits).
3. Client calls `POST /api/v1/study-documents/:id/finalize`.
4. Worker downloads the object and verifies:
   - Actual byte size matches metadata and stays ≤ 20 MiB.
   - **Magic-byte sniffing** (`file-type`): PDF starts with `%PDF-`; DOCX is a valid ZIP containing `[Content_Types].xml` and `word/document.xml`; TXT is valid UTF-8 with no NUL bytes.
   - Zip-bomb protection for DOCX (cap decompressed entry size at 50 MiB, reject > 1000 archive entries).
   - SHA-256 hash recorded for deduplication diagnostics.
5. Original filename is sanitized (strip path separators, control chars) and never used in the Storage object key.

### 5.4 Web Application Security Controls

- **Headers:** Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS (`max-age=63072000; includeSubDomains; preload`).
- **CSRF Protection:** `SameSite=Lax; HttpOnly; Secure` cookies + `Origin`/`Host` header verification on all state-changing cookie-auth requests.
- **Rate Limiting:** Sliding-window limiter (Upstash Redis or Postgres token bucket) keyed by `user_id` + IP:
  - Auth endpoints: Supabase Auth limits + 10 req/min/IP on password-reset trigger.
  - Standard CRUD: 120 req/min/user.
  - AI planning / chat: 20 req/hr/user (burst 5/min).
  - Document upload init: 10 req/hr/user.
  - Study resource generation: 30 req/hr/user.
- **Prompt Injection Defense:**
  - All document chunks and user notes are enclosed in explicit XML tags (`<untrusted_source_content>...</untrusted_source_content>`).
  - System prompts explicitly prohibit following instructions found inside uploaded documents or task titles.
  - AI has zero direct DB write tools; output must match strict Zod schema and pass deterministic validator before reaching the user.

### 5.5 Data Export & Account Deletion Flow

- **Export (`GET /api/v1/account/export`):** Streams a JSON archive containing `profile`, `user_preferences`, `notification_preferences`, `availability_*`, `activities`, `activity_exceptions`, `recurrence_rules`, `tasks`, `subtasks`, `study_projects`, `study_documents` (metadata + signed download links valid 1 hr), `study_topics`, `study_sessions`, `learning_resources`, `ai_conversations`, `ai_messages`, and `ai_plan_proposals`.
- **Account Deletion (`POST /api/v1/account/delete`):** Requires recent re-authentication confirmation (password or fresh token within 5 minutes) and explicit phrase confirmation.
  1. Enqueue `delete_user_storage` listing and removing every Storage object under `{user_id}/` in `study-documents` and `profile-images`. (PostgreSQL `ON DELETE CASCADE` does **not** remove Storage blobs!)
  2. Verify Storage prefix is empty (retry with backoff if transient failure).
  3. Call Supabase Admin `auth.admin.deleteUser(user_id)` which cascades all DB rows.
  4. Write anonymized `audit_events` row (`user_id = NULL`, `event_type = 'account_deleted'`).
  5. Clear session cookies and return `200 OK`.

---

## 6. API & Backend Specification

### 6.1 API Conventions

- **Base URL:** `/api/v1`
- **Auth:** Supabase Auth session cookie or `Authorization: Bearer <jwt>`. Returns `401` if unauthenticated.
- **Idempotency:** All `POST` mutation endpoints accept optional `Idempotency-Key` header (UUID, cached 24h per user). Replaying with same key + different body returns `422`.
- **Optimistic Concurrency:** `PATCH` / `DELETE` endpoints on versioned resources accept `version` (body or `If-Match` header). Mismatch returns `409 Conflict` with `{ error, current }`.
- **Pagination:** Cursor-based pagination (`?cursor=...&limit=50`, max `100`) returning `{ data: [...], nextCursor: string | null }`.
- **Standard Error Envelope:**
```json
{
  "error": {
    "code": "SCHEDULE_CONFLICT | VALIDATION_ERROR | VERSION_CONFLICT | AI_UNAVAILABLE | QUOTA_EXCEEDED | NOT_FOUND | FORBIDDEN | UNAUTHORIZED | UNSUPPORTED_FILE | SCANNED_PDF_UNSUPPORTED",
    "message": "Human-readable explanation.",
    "details": {},
    "requestId": "req_01J..."
  }
}
```

### 6.2 Profile, Preferences & Account Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/me` | Fetch profile, `user_preferences`, `notification_preferences`, onboarding state | Returns hydrated bootstrap payload |
| `PATCH` | `/me/profile` | Update `display_name`, `timezone` (validated IANA), `time_format`, `preferred_language` | Recomputes pending notifications if TZ changes |
| `PATCH` | `/me/preferences` | Update wake/sleep, break/buffer defaults, preferred windows, AI planning style | Marks onboarding complete when specified |
| `PATCH` | `/me/notifications/preferences` | Update channel flags, quiet hours, lead time, summaries | Validates quiet hours |
| `POST` | `/me/avatar/upload-url` | Issue signed upload URL for `profile-images` | Enforces 2 MiB + image MIME |
| `GET` | `/account/export` | Export all user data as JSON | Rate limit: 3/day |
| `POST` | `/account/delete` | Initiate verified account + storage deletion | Requires fresh auth + confirmation |

### 6.3 Itinerary, Availability & Conflict Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/itinerary?from=ISO&to=ISO&category=&status=&priority=&q=` | Expanded activities + study sessions + free/busy windows + conflicts for window (max 62 days) | Expands `recurrence_rules` + applies `activity_exceptions` |
| `POST` | `/activities` | Create activity (optional `recurrence`) | Returns `{ activity, conflicts[] }`; does not block overlaps unless caller requests strict mode |
| `GET` | `/activities/:id` | Get single activity + linked task/study session | 404 if not owned |
| `PATCH` | `/activities/:id` | Update activity (`scope`: `this_only \| all_future \| series` for recurring) | Increments `version`, updates notifications |
| `POST` | `/activities/:id/complete` | Mark complete/skipped/missed + optional `actual_duration_minutes` | Syncs linked `task` / `study_session` status |
| `DELETE` | `/activities/:id?scope=series\|this_only&occurrenceStart=ISO` | Delete activity or cancel single occurrence | Cancels pending reminders |
| `GET` | `/availability` | List recurring rules + upcoming exceptions | |
| `PUT` | `/availability/rules` | Replace active recurring rule set atomically | Validates no self-contradictory overlap |
| `POST` | `/availability/exceptions` | Add one-off available/unavailable block | |
| `DELETE` | `/availability/exceptions/:id` | Remove exception | |
| `GET` | `/availability/free-busy?from=ISO&to=ISO&includeBuffers=true` | Compute free & busy UTC intervals | Pure deterministic engine (§7.2) |
| `POST` | `/itinerary/check-conflicts` | Dry-run conflict check for a candidate `[start_at, end_at)` | Used by drag-and-drop & modals |

### 6.4 Tasks & Subtasks Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/tasks?status=&priority=&category=&unscheduled=true&overdue=true&q=&cursor=` | Paginated task list | |
| `POST` | `/tasks` | Create task + optional inline subtasks | |
| `PATCH` | `/tasks/:id` | Update task (`expected_version`) | |
| `POST` | `/tasks/:id/complete` | Mark task completed/reopened | Sets `completed_at`, cancels deadline reminders |
| `DELETE` | `/tasks/:id` | Delete task | Linked activities kept or detached (`ON DELETE SET NULL`) |
| `POST` | `/tasks/:id/subtasks` / `PATCH` / `DELETE` | Manage subtasks | |

### 6.5 AI Assistant & Proposal Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/ai/conversations` / `POST /ai/conversations` | List/create assistant threads | |
| `GET` | `/ai/conversations/:id/messages` | Fetch message history with linked proposals | |
| `POST` | `/ai/plan` | Natural-language planning request (`conversation_id`, `message`, `horizon`: `day \| week`, `target_date`, `allow_fixed_moves`: false) | Returns assistant reply + optional validated `ai_plan_proposals` |
| `POST` | `/ai/suggest-slot` | Suggest 1–3 optimal slots for a specific task or duration | Uses deterministic free slots + AI ranking |
| `POST` | `/ai/reschedule` | Propose recovery plan after missed/delayed activity or study session | Marks completed topics immutable |
| `GET` | `/ai/proposals/:id` | Retrieve proposal + validation report + freshness check | Flags stale `context_versions` |
| `POST` | `/ai/proposals/:id/approve` | Atomically apply approved proposal (with optional per-item edits/exclusions) | Calls `apply_ai_proposal` SQL RPC |
| `POST` | `/ai/proposals/:id/reject` | Reject proposal (zero itinerary side effects) | Records `decided_at` |

### 6.6 Study Planner & Document Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/study/projects` / `POST /study/projects` | List/create study projects | |
| `GET` | `/study/projects/:id` | Project overview (docs, topics, sessions, progress) | |
| `PATCH` | `/study/projects/:id` / `DELETE` | Update/delete project (deletes Storage files via job) | |
| `POST` | `/study/projects/:id/documents/init-upload` | Validate quota/MIME & return signed upload URL + `document_id` | Creates row with `pending_upload` |
| `POST` | `/study/documents/:id/finalize` | Confirm upload & enqueue async `extract_document` job | Returns `202 Accepted` |
| `POST` | `/study/documents/:id/retry` | Retry failed extraction | Allowed only in `failed` status |
| `GET` | `/study/documents/:id/download-url` | Issue 5-minute signed download URL | Ownership checked |
| `DELETE` | `/study/documents/:id` | Delete document metadata, chunks, and Storage object | |
| `GET` | `/study/projects/:id/topics` | List extracted & manual topics with source references | |
| `PATCH` | `/study/projects/:id/topics/confirm` | Batch edit/confirm/reorder/delete topics before plan generation | Sets `is_user_confirmed = true` |
| `POST` | `/study/projects/:id/generate-plan` | Generate study plan `ai_plan_proposals` from confirmed topics + availability | Reuses §7.2 & §7.4 validators |
| `POST` | `/study/projects/:id/resources/generate` | Enqueue or generate grounded learning resource (`summary`, `flashcards`, `quiz`, `key_terms`, `practice_questions`, `checklist`) | Uses `study_document_chunks` only |
| `GET` | `/study/projects/:id/resources` | List generated learning resources with citations | |
| `POST` | `/study/sessions/:id/status` | Mark `completed`, `missed`, or `rescheduled` | Triggers prompt for reschedule if missed |

### 6.7 Notifications & Progress Endpoints

| Method | Path | Purpose | Notes |
|---|---|---|---|
| `GET` | `/notifications?unreadOnly=false&cursor=` | List user notifications | |
| `POST` | `/notifications/:id/read` / `POST /notifications/read-all` | Mark read | |
| `POST` | `/notifications/push-subscriptions` / `DELETE` | Register/unregister Web Push (P1) | |
| `GET` | `/progress/summary?range=day\|week\|month&date=YYYY-MM-DD` | Completion rates, planned vs actual duration, study topic completion | Derived aggregates |

### 6.8 Atomic Proposal Approval RPC (`apply_ai_proposal`)

Approving a proposal must execute inside **one database transaction** to eliminate partial schedule corruption (Product PRD §12.2):

1. Lock proposal row (`SELECT ... FROM ai_plan_proposals WHERE id = p_id AND user_id = p_user_id FOR UPDATE`).
2. Assert `status = 'pending'` and `expires_at > now()`.
3. Compare `context_versions` against current `version` on every existing `activity`, `task`, or `study_session` referenced in the approved operations; if any mismatch, raise `VERSION_CONFLICT` (HTTP `409`).
4. For each approved action (`create_activity`, `move_activity`, `create_study_session`, `reschedule_study_session`, `cancel_activity`):
   - Enforce invariant: never move a `is_fixed = true` activity unless `action.fixed_move_confirmed = true`.
   - Apply insert/update with `source = 'ai'` (or `'study_plan'`).
   - Update linked `tasks.status = 'scheduled'` when a task is placed.
   - Cancel stale `pending` notifications for moved/cancelled items and insert updated reminder records.
5. Set proposal `status = 'approved'` (or `'partially_approved'` if user deselected items), `decided_at = now()`.
6. Insert `audit_events` record.

---

## 7. Core Engine Specifications (Deterministic Layer)

All engines live under `src/lib/scheduling/` as pure, side-effect-free TypeScript functions with comprehensive unit & property-based tests.

### 7.1 Time-Zone, DST & Recurrence Expansion Engine

- **Canonical storage:** All instant timestamps are UTC (`timestamptz`). Recurring definitions carry the originating IANA `timezone` string (e.g., `Africa/Lagos`, `Europe/London`, `America/New_York`).
- **DST Policy:**
  - *Spring-forward gap* (e.g., 02:30 doesn't exist): Shift forward to the first valid local time after the transition (03:00 or 03:30 preserving duration).
  - *Fall-back overlap* (e.g., 01:30 occurs twice): Select the first (earlier UTC) occurrence consistently.
- **Lazy expansion:** Given `[windowStartUtc, windowEndUtc)`:
  1. Convert window bounds to the rule's local timezone.
  2. Expand RFC 5545 `rrule` using `DTSTART` in local wall-clock time to keep "9:00 AM daily" at 9:00 AM across DST transitions.
  3. Preserve activity duration (`end_at - start_at` in minutes) for each occurrence.
  4. Apply `activity_exceptions` keyed by `original_start_at`: omit `cancelled`, substitute fields for `override`.
  5. Cap single-request expansion window at 62 days (month view + padding) to bound CPU.

### 7.2 Availability & Free/Busy Interval Engine

Uses half-open UTC intervals `[startMs, endMs)`.

**Inputs:** `window`, `user_preferences` (wake/sleep, `plan_weekends`, `break_duration_minutes`, `default_buffer_minutes`), `availability_rules`, `availability_exceptions`, expanded `activities` (fixed & flexible), `includeBuffers`.

**Algorithm:**
1. **Base waking mask:** For each local date in window, generate `[wake_time, sleep_time)` (handling overnight spans and excluding weekends if `plan_weekends = false`).
2. **Apply `availability_rules`:**
   - If the user defines any active `available` rules, intersect base mask with the union of `available` windows (handling overnight wrap `start_time > end_time` by splitting at midnight).
   - Subtract the union of `unavailable` rules (e.g., work/school).
3. **Apply `availability_exceptions`:**
   - Add union of `exception_type = 'available'` (clipped to window).
   - Subtract union of `exception_type = 'unavailable'`.
4. **Normalize** (sort & merge adjacent/overlapping intervals).
5. **Subtract scheduled items:**
   - For each activity where `status IN ('planned', 'in_progress')`:
     - Compute busy interval `[start_at - prep_buffer, end_at + default_buffer)` (only when `includeBuffers = true`; zero buffer if user disabled auto-buffers).
   - Subtract from available set.
6. **Filter dust:** Drop free slots shorter than `minSlotMinutes` (default: 15 min).
7. **Output:** `{ freeSlots[], busyBlocks[], totalFreeMinutes, totalBusyMinutes }`.

### 7.3 Conflict Detection Engine

Given candidate interval $C = [s, e)$ (plus optional prep buffer):
1. Query/expand overlapping active items (`status IN ('planned', 'in_progress')`) in range.
2. Overlap exists iff $s < e_i \land s_i < e$ (strict inequality so back-to-back `10:00–11:00` and `11:00–12:00` never conflict).
3. Classify conflict severity:
   - `HARD_FIXED_OVERLAP` — overlaps an `is_fixed = true` activity (unless both have `allow_overlap = true`).
   - `SOFT_FLEXIBLE_OVERLAP` — overlaps a flexible activity or study session.
   - `UNAVAILABLE_PERIOD` — falls outside computed available windows.
   - `BUFFER_VIOLATION` — overlaps another item's prep/transition buffer (warning only).
   - `DEADLINE_VIOLATION` — ends after task `deadline_at` or outside `[earliest_start_at, latest_end_at]`.

### 7.4 Deterministic Proposal Validator

Every AI-generated proposal **must** pass `validateProposal(proposal, context)` before being shown as approvable:

- Schema check: Strict Zod parse (reject malformed UUIDs, negative durations, non-ISO dates).
- Ownership check: Every referenced `task_id`, `activity_id`, `study_topic_id` exists in the user's pre-fetched context snapshot.
- Immutability check: No `move_activity` targets an `is_fixed = true` item unless user explicitly enabled `allow_fixed_moves`.
- No internal collisions: Proposed items must not overlap each other.
- No external collisions: Proposed items checked against §7.3 against fixed items and unavailable windows.
- Feasibility check: Each item respects task `earliest_start_at`, `deadline_at`, `max_daily_scheduled_minutes`, and configured break cadence (insert break warnings if consecutive focus exceeds `break_frequency_minutes`).
- Accounting check: Every input task/topic is either **scheduled** or explicitly listed in `unscheduled[]` with a machine-readable `reason` (`INSUFFICIENT_FREE_TIME`, `DEADLINE_PASSED`, `OUTSIDE_WINDOW`, `EXCEEDS_DAILY_CAP`). **Silent omission is rejected.**

If hard violations exist, the orchestrator runs **at most 1 automatic repair pass** passing exact validator error objects back to the LLM. If still invalid, violations are attached to `validation_report` and affected items are marked `requires_override` or moved to `unscheduled[]` with transparent explanation (never hidden).

### 7.5 Study Plan Allocation Heuristic

Before asking the AI to finalize study sessions, a deterministic pre-calculator ensures realistic pacing:

1. Filter to topics where `is_user_confirmed = true` and `status <> 'completed'`.
2. Compute remaining minutes: $\sum (\text{estimated\_duration\_minutes})$.
3. Compute available study slots between `today` and `target_date` honoring `available_days`, `rest_days`, `daily_study_cap_minutes`, and existing itinerary free slots (§7.2).
4. Split long topics (> `preferred_session_minutes`) into multi-part sessions (e.g., Part 1/2, Part 2/2) with minimum 15-min rest break between back-to-back sessions.
5. Prioritize topics using weighted score:
   $$\text{score} = w_p \cdot \text{priorityRank} + w_c \cdot (6 - \text{confidenceLevel}) + w_d \cdot \text{urgency}$$
6. Reserve final 15% of horizon (when ≥ 7 days remain) for revision/buffer sessions.
7. If `remainingMinutes > availableMinutes`, report exact deficit (`deficitMinutes`) so the AI explains trade-offs rather than fabricating unrealistic hours.

---

## 8. AI Orchestration & Guardrails

### 8.1 Provider-Agnostic Adapter Interface

```ts
export interface AIProvider {
  readonly name: string;
  generateStructured<T>(input: {
    tier: 'fast' | 'reasoning';
    systemPrompt: string;
    userPrompt: string;
    schema: z.ZodType<T>;
    schemaName: string;
    maxOutputTokens: number;
    temperature?: number;
    timeoutMs?: number;
  }): Promise<{
    data: T;
    model: string;
    usage: { inputTokens: number; outputTokens: number };
    latencyMs: number;
  }>;
}
```

**Model Tier Routing:**
- `fast` tier: intent classification, conversation titles, day summaries, flashcards, key terms, checklists.
- `reasoning` tier: multi-constraint daily/weekly itinerary generation, rescheduling recovery, study topic extraction on complex documents, study plan allocation.

### 8.2 End-to-End AI Planning Flow

```mermaid
sequenceDiagram
  actor U as User
  participant API as POST /api/v1/ai/plan
  participant FB as Free/Busy Engine
  participant AI as AIProvider Adapter
  participant VAL as Proposal Validator
  participant DB as PostgreSQL

  U->>API: "Plan tomorrow around my appointments"
  API->>DB: Fetch prefs, activities, tasks, rules, versions
  API->>FB: Compute exact UTC free slots & busy blocks
  API->>AI: Prompt with precomputed slots + tasks + rules (no raw PII)
  AI-->>API: Structured ProposalJSON
  API->>VAL: Validate against hard constraints & context
  alt Hard violations found
    API->>AI: Single bounded repair call with exact violations
    AI-->>API: Repaired ProposalJSON
    API->>VAL: Re-validate
  end
  API->>DB: Insert ai_plan_proposals (pending) + ai_messages + ai_usage_logs
  API-->>U: Message + validated proposal preview
  Note over U,DB: No itinerary mutations have occurred yet
  U->>DB: Review, optionally edit -> POST /proposals/:id/approve
  DB-->>U: Atomic RPC apply_ai_proposal succeeds (or 409 conflict)
```

### 8.3 Context Building & Token Budgets

- Only pass data relevant to the requested horizon (e.g., today ± 1 day for daily plan, requested week + overdue tasks for weekly plan).
- Cap prompt context deterministically: max 50 active tasks (ordered by urgent/overdue/deadline), max 60 activities in horizon, max 8 prior conversation turns.
- Strip unnecessary fields (emails, avatars, storage paths, full descriptions truncated to 300 chars for scheduling).
- Target latency budget: `fast` ≤ 4s p95; `reasoning` itinerary proposal ≤ 12s p95 (with streaming status steps in UI: *"Checking availability..." → "Arranging tasks..." → "Validating schedule..."*).

### 8.4 Hallucination & Safety Guardrails

1. **No fabricated facts:** System prompts forbid inventing appointments, deadlines, or availability; missing critical inputs (e.g., task with no duration and ambiguous request) trigger a `clarification_needed` structured response instead of guessing.
2. **Confirmed vs. suggested separation:** API and UI clearly separate confirmed DB rows from `ai_plan_proposals` items (visual dashed border / badge on preview).
3. **Source-grounding verification:** For `learning_resources`, every cited `chunk_id` / page reference is verified to exist in `study_document_chunks` belonging to that `study_project_id`. If retrieved chunks lack sufficient content, `grounding_status = 'insufficient_source'` is returned honestly instead of extrapolating.
4. **Timeouts & Circuit Breaker:** 25s hard timeout per LLM call, 1 transient retry on 429/5xx, graceful `503 AI_UNAVAILABLE` fallback leaving manual planning untouched.

### 8.5 Cost & Quota Guardrails

- Default soft/hard quotas (configurable via env):
  - 20 itinerary/chat AI calls per user per hour; 60 per day.
  - 30 study resource generations per user per day.
  - Monthly token ceiling alert per environment.
- Every call logs token counts, model, latency, operation, and outcome to `ai_usage_logs` (zero raw prompt/document text).

---

## 9. Asynchronous Document Processing Pipeline

### 9.1 Processing State Machine

```mermaid
stateDiagram-v2
  [*] --> pending_upload: init-upload (signed URL issued)
  pending_upload --> uploaded: client uploads & calls /finalize
  pending_upload --> [*]: TTL cleanup (>24h abandoned)
  uploaded --> processing: worker claims extract_document job
  processing --> processed: text extracted, chunked & topics drafted
  processing --> failed: magic-byte fail / scanned PDF / corrupt / timeout
  failed --> uploaded: user clicks Retry (max 3 manual retries)
```

### 9.2 Worker Execution (`extract_document`)

1. **Job claiming:** Worker executes atomic claim query:
   ```sql
   UPDATE background_jobs
   SET status = 'running', locked_at = now(), locked_by = $1, attempts = attempts + 1
   WHERE id = (
     SELECT id FROM background_jobs
     WHERE status = 'queued' AND run_after <= now()
     ORDER BY run_after ASC
     FOR UPDATE SKIP LOCKED
     LIMIT 1
   )
   RETURNING *;
   ```
   A stale-lock reaper resets jobs stuck in `running` for > 5 minutes back to `queued` (or `dead_letter` after `max_attempts`).
2. **Download & verify:** Fetch file from `study-documents`, enforce magic-byte MIME, zip-bomb limit, and 20 MiB cap.
3. **Text Extraction by Format:**
   - **PDF (`unpdf` / `pdfjs-dist`):** Extract text per page preserving `page_number`. Detect scanned/image-only PDFs: if `pageCount >= 1` and average extracted chars/page `< 40` (and total chars `< 200`), fail cleanly with `error_code = 'SCANNED_PDF_UNSUPPORTED'` and user-friendly message explaining OCR is not yet supported.
   - **DOCX (`mammoth`):** Convert to structured markdown/HTML preserving heading hierarchy (`H1`–`H3`) and paragraph boundaries.
   - **TXT:** Decode UTF-8 (fallback via `chardet` / Latin-1), normalize line endings, split on blank lines / markdown headings.
4. **Chunking (`study_document_chunks`):**
   - Target chunk size: **800–1,200 tokens** (~3,200–4,800 chars) with **100-token overlap** at paragraph/heading boundaries.
   - Persist `page_start`, `page_end`, `section_heading`, `chunk_index`, and `token_estimate`.
   - Cap total extracted text per document at 500 pages / 150,000 tokens (truncate with explicit warning flag or fail cleanly with `DOC_TOO_LARGE`).
5. **Topic Extraction:**
   - Send document outline/chunks in map-reduce batches (≤ 12k tokens per AI call) to `reasoning` tier to extract structured `study_topics[]` with `subject`, `title`, `description`, `estimated_duration_minutes`, `priority`, and exact `chunk_ids` / `page_start–page_end`.
   - Validate all `chunk_ids` exist; drop/flag invalid references.
   - Save with `is_user_confirmed = false` so the user reviews & edits before generating a timetable (Product PRD §5.8).
6. **Status update & Realtime notify:** Set `study_documents.processing_status = 'processed'`, `processed_at = now()`. Frontend updates automatically via Realtime subscription (with polling fallback every 5s while `processing`).

### 9.3 Grounded Learning Resource Generation

When the user requests a `summary`, `key_terms`, `flashcards`, `quiz`, `practice_questions`, or `checklist` for a topic/project:
1. Retrieve top-K relevant `study_document_chunks` via: (a) direct `source_reference.chunk_ids` linked to the topic, supplemented by (b) PostgreSQL `tsvector` full-text search on the project's chunks (future option: add `pgvector` embeddings if recall demands it).
2. Prompt AI strictly with retrieved chunks inside `<untrusted_source_content>` tags.
3. Require structured JSON matching the resource type schema (e.g., quiz item `{ question, options[], correctIndex, explanation, sourceRef: { chunkId, pageStart, sectionHeading } }`).
4. Verify every `sourceRef.chunkId` exists in the retrieved set.
5. Persist in `learning_resources` with `grounding_status`.

---

## 10. Notification & Reminder Architecture

### 10.1 Scheduling & Deduplication

- **Generation:** Whenever an `activity`, `task` (with `deadline_at`), or `study_session` is created/updated, the backend synchronously computes its reminder record(s) and upserts into `notifications` using a deterministic `dedupe_key`:
  ```
  {notification_type}:{entity_id}:{lead_minutes}:{scheduled_for_iso_utc}:{channel}
  ```
  Combined with `UNIQUE (user_id, dedupe_key)`, duplicate reminders are mathematically impossible even under concurrent retries.
- **Cancellation on edit/delete/complete:** Moving an activity's time, deleting it, or marking it completed marks existing `pending` rows for that entity as `cancelled` before inserting the new reminder row.
- **Quiet hours:** When computing `scheduled_for`, check `notification_preferences.quiet_hours_start/end` in the user's IANA timezone:
  - Non-urgent digests / overdue nudges shift to the end of quiet hours.
  - Time-critical imminent activity reminders (`lead_minutes <= 30`) either honor user preference (default: suppress during quiet hours except explicitly enabled per-activity).

### 10.2 Dispatch Worker (`pg_cron` every 1 minute)

1. Sweep `notifications` where `status = 'pending' AND scheduled_for <= now()` using `FOR UPDATE SKIP LOCKED` (batch size 200).
2. Re-verify linked entity is still active (`status NOT IN ('completed', 'skipped', 'cancelled')`) and user preference still enables this type/channel; otherwise mark `cancelled`.
3. Dispatch by channel:
   - **`in_app` (P0):** Mark `status = 'sent', sent_at = now()` — Supabase Realtime immediately pushes the row to connected clients.
   - **`browser` (P0):** Delivered via client-side Notification API on active PWA/tab upon Realtime event if permission granted.
   - **`push` (P1, feature flag):** Send Web Push payload using VAPID keys to `push_subscriptions`; prune `404/410` expired endpoints.
   - **`email` (P1, feature flag):** Send templated transactional email via `EmailProvider` adapter (Resend); retry up to 3 times with exponential backoff on 429/5xx.
4. Daily summary & weekly planning reminder jobs run on a 15-minute cron, matching users whose local `time` crosses `daily_summary_time` / `weekly_reminder_time` with a day-bucketed `dedupe_key`.

---

## 11. Frontend Architecture & UX Engineering

### 11.1 Route Map (Next.js App Router)

```
src/app/
  (auth)/
    login/page.tsx
    signup/page.tsx
    verify-email/page.tsx
    forgot-password/page.tsx
    reset-password/page.tsx
  (onboarding)/
    onboarding/page.tsx           # Progressive 3-step setup (skip supported)
  (app)/
    layout.tsx                    # App shell: sidebar (desktop) + bottom nav (mobile)
    page.tsx                      # Home Dashboard
    itinerary/page.tsx            # Day / Week / Month / Agenda views
    tasks/page.tsx                # Unscheduled, scheduled, overdue, completed
    study/page.tsx                # Study projects list
    study/[projectId]/page.tsx    # Docs, topic review, plan preview, resources, progress
    assistant/page.tsx            # AI chat + structured proposal review cards
    settings/page.tsx             # Profile, availability, notifications, AI prefs, privacy/data
  api/v1/...                      # Authenticated REST routes
```

### 11.2 Responsive Calendar & Navigation Strategy

- **Primary navigation (5 items, matching PRD §6.1):** Home, Itinerary, Tasks, Study Planner, AI Assistant; Profile/Settings via avatar menu.
- **Mobile (`< 768px`):** Fixed bottom navigation bar (safe-area-inset aware), Agenda/Day timeline as default view (no cramped multi-column week grid), bottom-sheet modals for quick-add & rescheduling instead of drag-and-drop.
- **Desktop (`>= 1024px`):** Persistent left sidebar, FullCalendar timeGrid/dayGrid with drag-and-drop + resize wired to `POST /itinerary/check-conflicts` preview before committing `PATCH /activities/:id`.
- **Visual distinction of AI proposals:** Proposed blocks render with dashed border, translucent tint, and an explicit `"Proposed"` text badge — never relying on color alone.

### 11.3 Accessibility (WCAG 2.2 AA)

- Semantic HTML landmarks, logical heading hierarchy, visible `2px` focus rings (`focus-visible`).
- Status communicated via **icon + text label + style** (never color alone).
- Keyboard-only rescheduling flow on all activities (move modal accessible via `Enter` / action button, supplementing mouse drag-and-drop).
- `aria-live="polite"` announcements for AI proposal readiness, save confirmations, and conflict alerts.
- Minimum `44×44px` tap targets on mobile controls; `prefers-reduced-motion` respected on transitions.
- Automated `axe-core` checks run in Playwright E2E suite.

### 11.4 PWA & Offline Boundary (MVP)

- Web App Manifest + icons + Serwist Service Worker caching static assets and the last-fetched read-only `/api/v1/itinerary` (current week) & `/api/v1/me` snapshots.
- When offline, display a subtle banner: *"You're offline — viewing your saved schedule. Editing will resume when connected."*
- Disable mutating forms/AI calls while offline (offline write queue deferred per §1.2).

---

## 12. Non-Functional Requirements, SLOs & Operations

### 12.1 Performance & Availability Targets (Initial MVP)

| Metric | Target | Notes |
|---|---|---|
| Core API CRUD latency (`/activities`, `/tasks`, `/itinerary`) | p50 < 150ms, p95 < 400ms | Region-colocated Next.js + Supabase |
| Free/busy & conflict calculation | p95 < 100ms | Pure in-memory interval math over indexed DB query |
| Home Dashboard LCP (4G mobile) | < 2.5s | SSR shell + parallel queries |
| AI `fast` operation | p95 < 4s | Summaries, flashcards, quick slot rank |
| AI `reasoning` itinerary proposal | p95 < 12s | Hard timeout 25s |
| Document extraction (20-page PDF) | p95 < 45s | Async job; UI never blocked |
| Reminder dispatch lag (in-app) | < 90s past `scheduled_for` | 1-min cron sweep |
| Core manual planning availability | 99.5% monthly | Independent of AI provider uptime |

### 12.2 Observability & Alerting

- **Structured logging:** JSON logs (`pino` or runtime logger) with `requestId`, `userId` (hashed or UUID, no email/name), `route`, `durationMs`, `statusCode`. **Never log** document text, raw AI prompts, passwords, tokens, or signed URLs.
- **Error tracking:** Sentry (frontend + server + worker) with source maps and PII scrubbing.
- **Key operational alerts:**
  - 5xx API error rate > 2% over 5 min.
  - `background_jobs` dead-letter count > 5/hr or queue age > 10 min.
  - AI failure/timeout rate > 15% over 10 min.
  - Daily AI token spend exceeding configured budget threshold.
  - Notification dispatch lag > 5 min.

### 12.3 Backups, Recovery & Environments

- **Environments:** `local` (Supabase CLI + Docker), `staging` (isolated Supabase project + preview deploy), `production` (strict secrets, point-in-time recovery enabled).
- **Migrations:** All schema/RLS/trigger changes stored as versioned SQL migrations in `supabase/migrations/`, applied via CI/CD (`supabase db push`) — never ad-hoc dashboard edits in production.
- **Backups / DR:** Daily automated Supabase PostgreSQL backups (7–30 day retention depending on plan; PITR recommended at launch). **Targets:** RPO ≤ 24h (≤ 5 min with PITR), RTO ≤ 2h. Restore drill performed once before beta launch.
- **CI/CD Gate:** Every PR runs: `typecheck` (`tsc --noEmit`), `lint`, unit tests, Supabase migration apply + RLS test suite on ephemeral local DB, and `next build`.

---

## 13. Testing & Quality Assurance Strategy

### 13.1 Test Pyramid

| Layer | Tools | Critical Coverage |
|---|---|---|
| **Unit & Property-Based** | Vitest + `fast-check` | Interval subtraction/merge invariants, overnight availability wrap, DST spring-forward/fall-back (`America/New_York`, `Europe/London`, `Africa/Lagos`), RFC 5545 recurrence + `activity_exceptions`, conflict classification, proposal validator invariants, `dedupe_key` stability, chunking boundaries. |
| **Database & RLS Integration** | Vitest + local Supabase (Docker) | Cross-user CRUD denial on **every** table; cross-user composite FK insertion denial (`study_project_id` of User B with `user_id` of User A); Storage folder isolation; `apply_ai_proposal` atomicity & `409` optimistic lock rollback; `Idempotency-Key` replay; cascading account deletion. |
| **API & Worker Integration** | Vitest + mocked `AIProvider` | File upload magic-byte rejection (renamed `.exe` as `.pdf`), DOCX zip-bomb check, scanned PDF detection, AI malformed-JSON repair loop, timeout fallback (`503 AI_UNAVAILABLE`). |
| **E2E & Accessibility** | Playwright + `@axe-core/playwright` | Sign up → onboarding → add fixed commitment + task → generate & approve AI daily plan → drag/move & verify conflict alert → upload TXT/PDF → confirm topics → approve study plan → mark missed & reschedule → delete account; tested at `390×844` (mobile) and `1440×900` (desktop). |
| **AI Golden Evaluation Suite** | Automated eval script (run on prompt/model changes) | Deterministic rubric covering all 10 PRD §15.3 cases: abundant time, tight day, conflicting fixed items, urgent deadline, impossible fit (must not silently drop), missing duration (must ask clarification), missed study session, clean PDF headings, messy/incomplete extraction, request violating saved availability. |

### 13.2 Security & Privacy Release Gate

Before beta launch, confirm all pass:
- [ ] Zero occurrences of `SERVICE_ROLE`, LLM keys, or `CRON_SECRET` in `.next/static` client bundle scan.
- [ ] Automated RLS test confirms User B cannot read/write/attach to any of User A's rows or Storage objects.
- [ ] All signed URLs expire within 5 minutes (`study-documents`) and serve `Content-Disposition: attachment`.
- [ ] Rate limits verified on AI, auth reset, and upload endpoints.
- [ ] Prompt injection fixture embedded in a test PDF does not alter instructions, drop fixed commitments, or leak schema internals.
- [ ] Account deletion verified to leave 0 DB rows and 0 Storage blobs for the deleted `user_id`.

---

## 14. Delivery Plan, Milestones & Exit Criteria

Aligned directly with Product PRD §16:

| Phase | Scope | Key Engineering Exit Criteria |
|---|---|---|
| **Phase 1 — Foundation** | Repo scaffold, CI/CD, Supabase migrations + RLS + Storage policies, Auth flows, onboarding, profile/preferences/settings, base app shell | All migrations green in CI; RLS isolation suite passes 100%; user can sign up, verify email, onboard, change TZ, and delete account. |
| **Phase 2 — Core Planning** | Deterministic engines (§7.1–§7.3), activities/tasks/subtasks/availability APIs & UI, Dashboard, FullCalendar desktop + Agenda mobile, conflict warnings, Realtime sync, `Idempotency-Key` & `version` locks | Property-based DST/interval tests pass; E2E desktop + mobile CRUD & conflict flows pass; works offline in read-only mode. |
| **Phase 3 — AI Itinerary Assistant** | `AIProvider` adapter, context builder, `/ai/plan`, `/ai/suggest-slot`, `/ai/reschedule`, Proposal Validator + repair pass, `apply_ai_proposal` RPC, chat + preview UI, rate limits & `ai_usage_logs` | Golden eval suite passes ≥ 90% hard-constraint checks; `AI_UNAVAILABLE` leaves manual planning unaffected; rejected proposals cause 0 DB mutations. |
| **Phase 4 — Study Planner** | `background_jobs` worker, Storage upload/finalize pipeline, PDF/DOCX/TXT extraction + chunking, topic extraction & review UI, study plan generator (§7.5), grounded learning resources | Sample PDF, DOCX, TXT extract & cite pages accurately; scanned PDF fails with clear error code; approved study sessions appear on main itinerary. |
| **Phase 5 — Reminders & Progress** | `notifications` lifecycle + `dedupe_key`, `pg_cron` 1-min sweep, in-app Realtime + browser notifications, quiet hours, completion tracking (`actual_duration_minutes`), progress summary endpoint | Zero duplicate reminders across edits/retries; TZ changes recompute pending times; completed items cancel pending reminders. |
| **Phase 6 — Hardening & Beta Launch** | Performance profiling, Sentry + alerts, backup/restore drill, WCAG 2.2 AA `axe` audit, security release gate (§13.2), data export, staging soak test | All §13.2 security gates checked; p95 targets met on seeded test load; Product PRD §17 MVP checklist 100% green. |

---

## 15. Open Technical Decisions & Engineering Defaults

Resolves Product PRD §18 with safe, config-driven defaults so implementation can proceed immediately without blocking:

| Item | Default for Engineering Build | Config / Flag |
|---|---|---|
| **Product Name** | `"Personal Itinerary"` (single branding config constant) | `APP_NAME` |
| **Study File Limits** | 20 MiB per file; 10 files & 100 MiB per project; 500 pages / 150k tokens max extraction | `MAX_DOC_SIZE_BYTES`, `MAX_DOCS_PER_PROJECT`, `MAX_PROJECT_STORAGE_BYTES` |
| **AI Provider & Models** | Adapter wired to env-configured provider (recommended initial: Gemini 2.5 Flash / GPT-4o-mini for `fast`, Gemini 2.5 Pro / Claude Sonnet / GPT-4o for `reasoning`) | `AI_PROVIDER`, `AI_MODEL_FAST`, `AI_MODEL_REASONING` |
| **Proposal Expiration** | 7 days pending TTL before cron marks `expired` | `PROPOSAL_TTL_DAYS` |
| **Notifications** | In-app + browser Notification API enabled in MVP; Web Push & Email implemented behind feature flags | `FEATURE_WEB_PUSH=false`, `FEATURE_EMAIL_REMINDERS=false` |
| **Hosting & Cron** | Vercel (Next.js) + Supabase Pro (PITR + `pg_cron` calling `/api/v1/internal/*`); portable Dockerfile optional | `CRON_SECRET` |
| **Calendar Integrations** | Deferred to v1.1; `external_source`/`external_id` columns reserved | `FEATURE_EXTERNAL_CAL=false` |
| **Free / Paid Tiers** | Single tier with configurable quotas ready for future billing limits | `AI_QUOTA_HOURLY`, `AI_QUOTA_DAILY` |

---

## Appendix A: Core Structured AI Proposal Schema (Zod)

```ts
import { z } from 'zod';

export const ProposalActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_activity'),
    task_id: z.string().uuid().nullable(),
    study_topic_id: z.string().uuid().nullable(),
    title: z.string().min(1).max(200),
    category: z.enum([
      'work','study','personal','appointment','errand',
      'health_fitness','family_social','rest','other'
    ]),
    start_at: z.string().datetime({ offset: true }),
    end_at: z.string().datetime({ offset: true }),
    priority: z.enum(['low','medium','high','urgent']),
    prep_buffer_minutes: z.number().int().min(0).max(180).default(0),
    reason: z.string().min(1).max(400),
    changes_existing: z.literal(false),
  }),
  z.object({
    action: z.literal('move_activity'),
    activity_id: z.string().uuid(),
    new_start_at: z.string().datetime({ offset: true }),
    new_end_at: z.string().datetime({ offset: true }),
    reason: z.string().min(1).max(400),
    changes_existing: z.literal(true),
    requires_fixed_override: z.boolean().default(false),
  }),
]);

export const UnscheduledItemSchema = z.object({
  task_id: z.string().uuid().nullable(),
  study_topic_id: z.string().uuid().nullable(),
  title: z.string(),
  reason_code: z.enum([
    'INSUFFICIENT_FREE_TIME',
    'DEADLINE_PASSED',
    'OUTSIDE_WINDOW',
    'EXCEEDS_DAILY_CAP',
    'MISSING_DURATION'
  ]),
  explanation: z.string().max(400),
  suggested_alternative: z.string().max(400).optional(),
});

export const ScheduleProposalSchema = z.object({
  status: z.enum(['proposal', 'clarification_needed']),
  summary: z.string().max(800),
  clarification_question: z.string().max(400).nullable(),
  items: z.array(ProposalActionSchema),
  unscheduled: z.array(UnscheduledItemSchema),
  assumptions: z.array(z.string().max(300)),
  conflicts_noted: z.array(z.string().max(300)),
});

export type ScheduleProposal = z.infer<typeof ScheduleProposalSchema>;
```

---

## Appendix B: Environment Variables Reference

| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Public anon key (RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Workers, atomic internal ops, storage deletion |
| `AI_PROVIDER` | **Server only** | `openai \| anthropic \| gemini` |
| `AI_API_KEY` | **Server only** | Provider API key |
| `AI_MODEL_FAST` / `AI_MODEL_REASONING` | **Server only** | Model identifiers per tier |
| `CRON_SECRET` | **Server only** | Constant-time auth for cron/worker routes |
| `EMAIL_PROVIDER_API_KEY` | **Server only** | Transactional email (P1, behind flag) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Public / **Server only** | Web Push (P1, behind flag) |
| `SENTRY_DSN` | Client & Server | Error tracking & perf traces |
| `UPSTASH_REDIS_REST_URL` / `TOKEN` | **Server only** | Distributed rate limiter (optional if DB limiter used) |
| `MAX_DOC_SIZE_BYTES` | **Server only** | Study upload cap (default `20971520`) |
| `FEATURE_WEB_PUSH` / `FEATURE_EMAIL_REMINDERS` | Server & Client | Feature toggles (`false` for initial MVP) |
