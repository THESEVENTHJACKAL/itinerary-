-- ============================================================================
-- Migration 0001: Initial Schema (PostgreSQL 15+)
-- Personal Itinerary & AI Planning App — Phase 1 Foundation
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
CREATE TYPE public.time_format_enum AS ENUM ('12h', '24h');
CREATE TYPE public.priority_enum AS ENUM ('low', 'medium', 'high', 'urgent');
CREATE TYPE public.activity_category_enum AS ENUM (
  'work', 'study', 'personal', 'appointment', 'errand',
  'health_fitness', 'family_social', 'rest', 'other'
);
CREATE TYPE public.activity_status_enum AS ENUM (
  'planned', 'in_progress', 'completed', 'skipped', 'rescheduled'
);
CREATE TYPE public.activity_source_enum AS ENUM ('manual', 'ai', 'study_plan', 'integration');
CREATE TYPE public.task_status_enum AS ENUM ('todo', 'scheduled', 'in_progress', 'completed', 'cancelled');
CREATE TYPE public.availability_type_enum AS ENUM ('available', 'unavailable');
CREATE TYPE public.recurrence_freq_enum AS ENUM ('daily', 'weekly', 'monthly', 'custom');
CREATE TYPE public.study_project_status_enum AS ENUM ('active', 'completed', 'archived');
CREATE TYPE public.doc_processing_status_enum AS ENUM (
  'pending_upload', 'uploaded', 'processing', 'processed', 'failed'
);
CREATE TYPE public.study_topic_status_enum AS ENUM ('not_started', 'in_progress', 'completed');
CREATE TYPE public.study_session_status_enum AS ENUM ('planned', 'completed', 'missed', 'rescheduled');
CREATE TYPE public.learning_resource_type_enum AS ENUM (
  'summary', 'key_terms', 'flashcards', 'quiz', 'practice_questions', 'checklist'
);
CREATE TYPE public.proposal_type_enum AS ENUM (
  'daily_plan', 'weekly_plan', 'reschedule', 'study_plan', 'slot_suggestion'
);
CREATE TYPE public.proposal_status_enum AS ENUM (
  'pending', 'approved', 'partially_approved', 'rejected', 'expired'
);
CREATE TYPE public.notification_status_enum AS ENUM (
  'pending', 'sent', 'read', 'cancelled', 'failed'
);
CREATE TYPE public.notification_channel_enum AS ENUM ('in_app', 'browser', 'push', 'email');
CREATE TYPE public.job_status_enum AS ENUM ('queued', 'running', 'succeeded', 'failed', 'dead_letter');

-- ----------------------------------------------------------------------------
-- Trigger Helpers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at_and_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  NEW.version = OLD.version + 1;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Profiles & User Preferences
-- ----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id                      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name            text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 120),
  email                   text NOT NULL,
  timezone                text NOT NULL DEFAULT 'UTC',
  time_format             public.time_format_enum NOT NULL DEFAULT '24h',
  preferred_language      text NOT NULL DEFAULT 'en',
  avatar_storage_path     text,
  onboarding_completed_at timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_preferences (
  user_id                     uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  wake_time                   time NOT NULL DEFAULT '07:00',
  sleep_time                  time NOT NULL DEFAULT '23:00',
  week_start_day              smallint NOT NULL DEFAULT 1 CHECK (week_start_day BETWEEN 0 AND 6),
  plan_weekends               boolean NOT NULL DEFAULT true,
  break_frequency_minutes     integer NOT NULL DEFAULT 50 CHECK (break_frequency_minutes BETWEEN 15 AND 240),
  break_duration_minutes      integer NOT NULL DEFAULT 10 CHECK (break_duration_minutes BETWEEN 0 AND 60),
  default_buffer_minutes      integer NOT NULL DEFAULT 5 CHECK (default_buffer_minutes BETWEEN 0 AND 60),
  preferred_windows           jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_planning_style           text NOT NULL DEFAULT 'balanced' CHECK (ai_planning_style IN ('balanced', 'focused', 'relaxed')),
  ai_auto_buffer              boolean NOT NULL DEFAULT true,
  max_daily_scheduled_minutes integer NOT NULL DEFAULT 600 CHECK (max_daily_scheduled_minutes BETWEEN 60 AND 1200),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notification_preferences (
  user_id                 uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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

-- ----------------------------------------------------------------------------
-- 2. Availability
-- ----------------------------------------------------------------------------
CREATE TABLE public.availability_rules (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day_of_week       smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time        time NOT NULL,
  end_time          time NOT NULL,
  availability_type public.availability_type_enum NOT NULL,
  label             text CHECK (char_length(label) <= 80),
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (start_time <> end_time),
  UNIQUE (id, user_id)
);

CREATE TABLE public.availability_exceptions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_at       timestamptz NOT NULL,
  end_at         timestamptz NOT NULL,
  exception_type public.availability_type_enum NOT NULL,
  note           text CHECK (char_length(note) <= 280),
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  UNIQUE (id, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. Tasks & Subtasks
-- ----------------------------------------------------------------------------
CREATE TABLE public.tasks (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title                      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description                text CHECK (char_length(description) <= 4000),
  estimated_duration_minutes integer NOT NULL DEFAULT 30 CHECK (estimated_duration_minutes BETWEEN 5 AND 1440),
  deadline_at                timestamptz,
  earliest_start_at          timestamptz,
  latest_end_at              timestamptz,
  preferred_time_window      jsonb,
  priority                   public.priority_enum NOT NULL DEFAULT 'medium',
  status                     public.task_status_enum NOT NULL DEFAULT 'todo',
  category                   public.activity_category_enum NOT NULL DEFAULT 'other',
  completed_at               timestamptz,
  version                    integer NOT NULL DEFAULT 1,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  CHECK (latest_end_at IS NULL OR earliest_start_at IS NULL OR latest_end_at > earliest_start_at),
  UNIQUE (id, user_id)
);

CREATE TABLE public.subtasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id      uuid NOT NULL,
  user_id      uuid NOT NULL,
  title        text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  is_completed boolean NOT NULL DEFAULT false,
  sort_order   integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

-- ----------------------------------------------------------------------------
-- 4. Activities, Recurrence Rules & Exceptions
-- ----------------------------------------------------------------------------
CREATE TABLE public.activities (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  task_id                 uuid,
  title                   text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description             text CHECK (char_length(description) <= 4000),
  category                public.activity_category_enum NOT NULL DEFAULT 'other',
  start_at                timestamptz NOT NULL,
  end_at                  timestamptz NOT NULL,
  timezone                text NOT NULL DEFAULT 'UTC',
  is_fixed                boolean NOT NULL DEFAULT false,
  allow_overlap           boolean NOT NULL DEFAULT false,
  priority                public.priority_enum NOT NULL DEFAULT 'medium',
  status                  public.activity_status_enum NOT NULL DEFAULT 'planned',
  location                text CHECK (char_length(location) <= 280),
  prep_buffer_minutes     integer NOT NULL DEFAULT 0 CHECK (prep_buffer_minutes BETWEEN 0 AND 180),
  reminder_lead_minutes   integer CHECK (reminder_lead_minutes IS NULL OR reminder_lead_minutes BETWEEN 0 AND 10080),
  source                  public.activity_source_enum NOT NULL DEFAULT 'manual',
  actual_duration_minutes integer CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes BETWEEN 0 AND 1440),
  completed_at            timestamptz,
  missed_at               timestamptz,
  external_source         text,
  external_id             text,
  version                 integer NOT NULL DEFAULT 1,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE SET NULL (task_id),
  UNIQUE (id, user_id)
);

CREATE TABLE public.recurrence_rules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_id      uuid,
  task_id          uuid,
  frequency        public.recurrence_freq_enum NOT NULL,
  interval         integer NOT NULL DEFAULT 1 CHECK (interval BETWEEN 1 AND 365),
  days_of_week     smallint[] CHECK (days_of_week IS NULL OR days_of_week <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  rrule            text NOT NULL,
  timezone         text NOT NULL DEFAULT 'UTC',
  ends_at          timestamptz,
  occurrence_count integer CHECK (occurrence_count IS NULL OR occurrence_count BETWEEN 1 AND 1000),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(activity_id, task_id) = 1),
  FOREIGN KEY (activity_id, user_id) REFERENCES public.activities(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE CASCADE,
  UNIQUE (activity_id),
  UNIQUE (task_id)
);

CREATE TABLE public.activity_exceptions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL,
  activity_id             uuid NOT NULL,
  original_start_at       timestamptz NOT NULL,
  exception_kind          text NOT NULL CHECK (exception_kind IN ('cancelled', 'override')),
  override_title          text,
  override_start_at       timestamptz,
  override_end_at         timestamptz,
  override_status         public.activity_status_enum,
  override_notes          text,
  actual_duration_minutes integer CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes BETWEEN 0 AND 1440),
  completed_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (exception_kind = 'cancelled' OR override_start_at IS NULL OR override_end_at > override_start_at),
  FOREIGN KEY (activity_id, user_id) REFERENCES public.activities(id, user_id) ON DELETE CASCADE,
  UNIQUE (activity_id, original_start_at)
);

-- ----------------------------------------------------------------------------
-- 5. Study Planner & Source Grounding
-- ----------------------------------------------------------------------------
CREATE TABLE public.study_projects (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name                      text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  goal_description          text CHECK (char_length(goal_description) <= 2000),
  target_date               date,
  preferred_session_minutes integer NOT NULL DEFAULT 60 CHECK (preferred_session_minutes BETWEEN 15 AND 240),
  available_days            smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::smallint[],
  rest_days                 smallint[] NOT NULL DEFAULT ARRAY[]::smallint[],
  daily_study_cap_minutes   integer NOT NULL DEFAULT 180 CHECK (daily_study_cap_minutes BETWEEN 15 AND 720),
  status                    public.study_project_status_enum NOT NULL DEFAULT 'active',
  version                   integer NOT NULL DEFAULT 1,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE public.study_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_project_id  uuid NOT NULL,
  file_name         text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 255),
  storage_path      text NOT NULL UNIQUE,
  mime_type         text NOT NULL,
  file_size_bytes   bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  sha256_hash       text,
  page_count        integer,
  char_count        integer,
  processing_status public.doc_processing_status_enum NOT NULL DEFAULT 'pending_upload',
  error_code        text,
  extraction_error  text,
  processed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES public.study_projects(id, user_id) ON DELETE CASCADE,
  UNIQUE (id, user_id)
);

CREATE TABLE public.study_document_chunks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_document_id uuid NOT NULL,
  chunk_index       integer NOT NULL,
  page_start        integer,
  page_end          integer,
  section_heading   text,
  content           text NOT NULL,
  token_estimate    integer NOT NULL,
  tsv               tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(section_heading, '') || ' ' || content)
  ) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_document_id, user_id) REFERENCES public.study_documents(id, user_id) ON DELETE CASCADE,
  UNIQUE (study_document_id, chunk_index),
  UNIQUE (id, user_id)
);

CREATE TABLE public.study_topics (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    uuid NOT NULL,
  study_project_id           uuid NOT NULL,
  study_document_id          uuid,
  subject                    text CHECK (char_length(subject) <= 120),
  title                      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description                text CHECK (char_length(description) <= 2000),
  source_reference           jsonb,
  confidence_level           smallint CHECK (confidence_level IS NULL OR confidence_level BETWEEN 1 AND 5),
  estimated_duration_minutes integer NOT NULL DEFAULT 45 CHECK (estimated_duration_minutes BETWEEN 10 AND 600),
  priority                   public.priority_enum NOT NULL DEFAULT 'medium',
  status                     public.study_topic_status_enum NOT NULL DEFAULT 'not_started',
  is_user_confirmed          boolean NOT NULL DEFAULT false,
  revision_date              date,
  sort_order                 integer NOT NULL DEFAULT 0,
  version                    integer NOT NULL DEFAULT 1,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES public.study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_document_id, user_id) REFERENCES public.study_documents(id, user_id) ON DELETE SET NULL (study_document_id),
  UNIQUE (id, user_id)
);

CREATE TABLE public.study_sessions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL,
  study_project_id        uuid NOT NULL,
  study_topic_id          uuid,
  activity_id             uuid,
  start_at                timestamptz NOT NULL,
  end_at                  timestamptz NOT NULL,
  status                  public.study_session_status_enum NOT NULL DEFAULT 'planned',
  actual_duration_minutes integer CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes BETWEEN 0 AND 1440),
  completed_at            timestamptz,
  version                 integer NOT NULL DEFAULT 1,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  FOREIGN KEY (study_project_id, user_id) REFERENCES public.study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_topic_id, user_id) REFERENCES public.study_topics(id, user_id) ON DELETE SET NULL (study_topic_id),
  FOREIGN KEY (activity_id, user_id) REFERENCES public.activities(id, user_id) ON DELETE SET NULL (activity_id),
  UNIQUE (id, user_id)
);

CREATE TABLE public.learning_resources (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL,
  study_project_id  uuid NOT NULL,
  study_topic_id    uuid,
  resource_type     public.learning_resource_type_enum NOT NULL,
  title             text NOT NULL,
  content           jsonb NOT NULL,
  source_references jsonb NOT NULL DEFAULT '[]'::jsonb,
  grounding_status  text NOT NULL DEFAULT 'document_grounded' CHECK (grounding_status IN ('document_grounded', 'insufficient_source')),
  model_used        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (study_project_id, user_id) REFERENCES public.study_projects(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (study_topic_id, user_id) REFERENCES public.study_topics(id, user_id) ON DELETE SET NULL (study_topic_id)
);

-- ----------------------------------------------------------------------------
-- 6. AI Conversations, Proposals & Telemetry
-- ----------------------------------------------------------------------------
CREATE TABLE public.ai_conversations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      text CHECK (char_length(title) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE public.ai_plan_proposals (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id   uuid,
  study_project_id  uuid,
  proposal_type     public.proposal_type_enum NOT NULL,
  proposal_data     jsonb NOT NULL,
  validation_report jsonb NOT NULL,
  context_versions  jsonb NOT NULL DEFAULT '{}'::jsonb,
  status            public.proposal_status_enum NOT NULL DEFAULT 'pending',
  expires_at        timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at        timestamptz NOT NULL DEFAULT now(),
  decided_at        timestamptz,
  FOREIGN KEY (conversation_id, user_id) REFERENCES public.ai_conversations(id, user_id) ON DELETE SET NULL (conversation_id),
  FOREIGN KEY (study_project_id, user_id) REFERENCES public.study_projects(id, user_id) ON DELETE SET NULL (study_project_id),
  UNIQUE (id, user_id)
);

CREATE TABLE public.ai_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL,
  conversation_id uuid NOT NULL,
  role            text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content         text NOT NULL,
  proposal_id     uuid,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (conversation_id, user_id) REFERENCES public.ai_conversations(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (proposal_id, user_id) REFERENCES public.ai_plan_proposals(id, user_id) ON DELETE SET NULL (proposal_id)
);

CREATE TABLE public.ai_usage_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  operation     text NOT NULL,
  provider      text NOT NULL,
  model         text NOT NULL,
  input_tokens  integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  latency_ms    integer NOT NULL,
  succeeded     boolean NOT NULL,
  error_code    text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 7. Notifications & Push Subscriptions
-- ----------------------------------------------------------------------------
CREATE TABLE public.notifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  activity_id       uuid,
  task_id           uuid,
  proposal_id       uuid,
  notification_type text NOT NULL,
  channel           public.notification_channel_enum NOT NULL DEFAULT 'in_app',
  title             text NOT NULL,
  body              text NOT NULL,
  dedupe_key        text NOT NULL,
  scheduled_for     timestamptz NOT NULL,
  sent_at           timestamptz,
  read_at           timestamptz,
  status            public.notification_status_enum NOT NULL DEFAULT 'pending',
  attempt_count     smallint NOT NULL DEFAULT 0,
  last_error        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (activity_id, user_id) REFERENCES public.activities(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id, user_id) REFERENCES public.tasks(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (proposal_id, user_id) REFERENCES public.ai_plan_proposals(id, user_id) ON DELETE CASCADE,
  UNIQUE (user_id, dedupe_key)
);

CREATE TABLE public.push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint   text NOT NULL UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. Reliability & Audit Tables (server-only)
-- ----------------------------------------------------------------------------
CREATE TABLE public.background_jobs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  job_type     text NOT NULL,
  payload      jsonb NOT NULL,
  status       public.job_status_enum NOT NULL DEFAULT 'queued',
  attempts     smallint NOT NULL DEFAULT 0,
  max_attempts smallint NOT NULL DEFAULT 3,
  run_after    timestamptz NOT NULL DEFAULT now(),
  locked_at    timestamptz,
  locked_by    text,
  last_error   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE public.idempotency_keys (
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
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

CREATE TABLE public.audit_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid,
  event_type  text NOT NULL,
  entity_type text,
  entity_id   uuid,
  metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Triggers (updated_at & optimistic locking version)
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_user_prefs_updated_at BEFORE UPDATE ON public.user_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_notif_prefs_updated_at BEFORE UPDATE ON public.notification_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_avail_rules_updated_at BEFORE UPDATE ON public.availability_rules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_ai_conv_updated_at BEFORE UPDATE ON public.ai_conversations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_activities_ver BEFORE UPDATE ON public.activities FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_and_version();
CREATE TRIGGER trg_tasks_ver BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_and_version();
CREATE TRIGGER trg_study_projects_ver BEFORE UPDATE ON public.study_projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_and_version();
CREATE TRIGGER trg_study_topics_ver BEFORE UPDATE ON public.study_topics FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_and_version();
CREATE TRIGGER trg_study_sessions_ver BEFORE UPDATE ON public.study_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_and_version();

-- ----------------------------------------------------------------------------
-- Auto-provision profile + default preferences on auth.users signup
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name text;
  v_timezone     text;
BEGIN
  v_display_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
    'User'
  );
  v_display_name := left(v_display_name, 120);

  v_timezone := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'timezone'), ''),
    'UTC'
  );

  INSERT INTO public.profiles (id, display_name, email, timezone)
  VALUES (NEW.id, v_display_name, coalesce(NEW.email, ''), v_timezone)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
