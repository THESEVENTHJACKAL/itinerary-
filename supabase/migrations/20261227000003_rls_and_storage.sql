-- ============================================================================
-- Migration 0003: Row Level Security (RLS) & Private Storage Policies
-- ============================================================================

-- Enable RLS on ALL public tables (zero exceptions)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_plan_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Profiles & Preferences
-- ----------------------------------------------------------------------------
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY user_preferences_own ON public.user_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY notification_preferences_own ON public.notification_preferences
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Core Planning Tables (user_id = auth.uid() + composite FK protection)
-- ----------------------------------------------------------------------------
CREATE POLICY availability_rules_own ON public.availability_rules
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY availability_exceptions_own ON public.availability_exceptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY tasks_own ON public.tasks
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY subtasks_own ON public.subtasks
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY activities_own ON public.activities
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY recurrence_rules_own ON public.recurrence_rules
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY activity_exceptions_own ON public.activity_exceptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Study Planner Tables
-- ----------------------------------------------------------------------------
CREATE POLICY study_projects_own ON public.study_projects
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY study_documents_own ON public.study_documents
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Chunks are server-written during extraction, user read-only (+ delete cascade)
CREATE POLICY study_document_chunks_select_own ON public.study_document_chunks
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY study_topics_own ON public.study_topics
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY study_sessions_own ON public.study_sessions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY learning_resources_select_own ON public.learning_resources
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY learning_resources_delete_own ON public.learning_resources
  FOR DELETE USING (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- AI Tables
-- ----------------------------------------------------------------------------
CREATE POLICY ai_conversations_own ON public.ai_conversations
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY ai_messages_own ON public.ai_messages
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Proposals created & decided via server/RPC; users can inspect their own
CREATE POLICY ai_plan_proposals_select_own ON public.ai_plan_proposals
  FOR SELECT USING (user_id = auth.uid());

-- Usage logs are server-written; no client read/write needed
-- background_jobs, idempotency_keys, audit_events intentionally have NO client policies (service_role only)

-- ----------------------------------------------------------------------------
-- Notifications & Push Subscriptions
-- ----------------------------------------------------------------------------
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY push_subscriptions_own ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Private Storage Buckets & Folder-Scoped Policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'study-documents',
    'study-documents',
    false,
    20971520, -- 20 MiB
    ARRAY[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    ]
  ),
  (
    'profile-images',
    'profile-images',
    false,
    2097152, -- 2 MiB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY storage_study_docs_own ON storage.objects
  FOR ALL
  USING (
    bucket_id = 'study-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'study-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_profile_images_own ON storage.objects
  FOR ALL
  USING (
    bucket_id = 'profile-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'profile-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
