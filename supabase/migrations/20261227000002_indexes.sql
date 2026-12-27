-- ============================================================================
-- Migration 0002: Hot-Path, Range, Full-Text & Operational Indexes
-- ============================================================================

-- Activities (calendar & conflict detection hot path)
CREATE INDEX idx_activities_user_range
  ON public.activities (user_id, start_at, end_at)
  WHERE status <> 'rescheduled';

CREATE INDEX idx_activities_user_gist
  ON public.activities USING gist (user_id, tstzrange(start_at, end_at, '[)'));

CREATE INDEX idx_activities_user_title_fts
  ON public.activities USING gin (to_tsvector('english', title || ' ' || coalesce(description, '')));

CREATE INDEX idx_activities_user_cat_status
  ON public.activities (user_id, category, status);

CREATE INDEX idx_activities_task_id
  ON public.activities (task_id)
  WHERE task_id IS NOT NULL;

-- Availability
CREATE INDEX idx_avail_rules_user_day
  ON public.availability_rules (user_id, day_of_week)
  WHERE is_active = true;

CREATE INDEX idx_avail_exc_user_range
  ON public.availability_exceptions (user_id, start_at, end_at);

-- Tasks
CREATE INDEX idx_tasks_user_status_deadline
  ON public.tasks (user_id, status, deadline_at);

CREATE INDEX idx_tasks_user_priority
  ON public.tasks (user_id, priority)
  WHERE status IN ('todo', 'in_progress');

CREATE INDEX idx_tasks_user_title_fts
  ON public.tasks USING gin (to_tsvector('english', title || ' ' || coalesce(description, '')));

CREATE INDEX idx_subtasks_task_order
  ON public.subtasks (task_id, sort_order);

-- Study planner & grounded retrieval
CREATE INDEX idx_study_docs_project_status
  ON public.study_documents (study_project_id, processing_status);

CREATE INDEX idx_doc_chunks_doc
  ON public.study_document_chunks (study_document_id, chunk_index);

CREATE INDEX idx_doc_chunks_tsv
  ON public.study_document_chunks USING gin (tsv);

CREATE INDEX idx_study_topics_project_status
  ON public.study_topics (study_project_id, status);

CREATE INDEX idx_study_sessions_user_range
  ON public.study_sessions (user_id, start_at, end_at);

-- AI proposals, conversations & usage telemetry
CREATE INDEX idx_ai_messages_conv_created
  ON public.ai_messages (conversation_id, created_at ASC);

CREATE INDEX idx_proposals_user_pending
  ON public.ai_plan_proposals (user_id, status, expires_at)
  WHERE status = 'pending';

CREATE INDEX idx_ai_usage_user_day
  ON public.ai_usage_logs (user_id, created_at DESC);

-- Notifications, jobs & idempotency sweeps
CREATE INDEX idx_notifications_due
  ON public.notifications (scheduled_for, status)
  WHERE status = 'pending';

CREATE INDEX idx_notifications_user_recent
  ON public.notifications (user_id, scheduled_for DESC);

CREATE INDEX idx_jobs_poll
  ON public.background_jobs (status, run_after)
  WHERE status = 'queued';

CREATE INDEX idx_idempotency_exp
  ON public.idempotency_keys (expires_at);
