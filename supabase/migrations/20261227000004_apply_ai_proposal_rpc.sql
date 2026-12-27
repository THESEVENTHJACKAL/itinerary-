-- ============================================================================
-- Migration 0004: Atomic AI Proposal Approval RPC
-- Ensures all-or-nothing itinerary updates with optimistic concurrency checks
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_ai_proposal(
  p_proposal_id       uuid,
  p_user_id           uuid,
  p_approved_indices  integer[] DEFAULT NULL,
  p_allow_fixed_moves boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_proposal        public.ai_plan_proposals%ROWTYPE;
  v_items           jsonb;
  v_item            jsonb;
  v_idx             integer := 0;
  v_action          text;
  v_activity_id     uuid;
  v_task_id         uuid;
  v_study_topic_id  uuid;
  v_target          public.activities%ROWTYPE;
  v_expected_ver    integer;
  v_created_count   integer := 0;
  v_moved_count     integer := 0;
  v_final_status    public.proposal_status_enum;
  v_total_items     integer;
  v_selected_count  integer := 0;
  v_user_tz         text;
  v_source          public.activity_source_enum;
BEGIN
  -- Enforce caller identity unless invoked by service_role
  IF current_setting('role', true) <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() <> p_user_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  -- Lock proposal row
  SELECT *
  INTO v_proposal
  FROM public.ai_plan_proposals
  WHERE id = p_proposal_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_proposal.status <> 'pending' THEN
    RAISE EXCEPTION 'PROPOSAL_NOT_PENDING' USING ERRCODE = 'P0001';
  END IF;

  IF v_proposal.expires_at <= now() THEN
    UPDATE public.ai_plan_proposals
    SET status = 'expired', decided_at = now()
    WHERE id = p_proposal_id;
    RAISE EXCEPTION 'PROPOSAL_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  SELECT timezone INTO v_user_tz FROM public.profiles WHERE id = p_user_id;
  v_user_tz := coalesce(v_user_tz, 'UTC');

  v_items := coalesce(v_proposal.proposal_data -> 'items', '[]'::jsonb);
  v_total_items := jsonb_array_length(v_items);
  v_source := CASE WHEN v_proposal.proposal_type = 'study_plan' THEN 'study_plan'::public.activity_source_enum ELSE 'ai'::public.activity_source_enum END;

  FOR v_idx IN 0 .. (v_total_items - 1) LOOP
    IF p_approved_indices IS NOT NULL AND NOT (v_idx = ANY(p_approved_indices)) THEN
      CONTINUE;
    END IF;

    v_selected_count := v_selected_count + 1;
    v_item := v_items -> v_idx;
    v_action := v_item ->> 'action';

    IF v_action = 'create_activity' THEN
      v_task_id := NULLIF(v_item ->> 'task_id', '')::uuid;
      v_study_topic_id := NULLIF(v_item ->> 'study_topic_id', '')::uuid;

      INSERT INTO public.activities (
        user_id, task_id, title, category, start_at, end_at, timezone,
        is_fixed, priority, status, prep_buffer_minutes, source
      ) VALUES (
        p_user_id,
        v_task_id,
        v_item ->> 'title',
        (v_item ->> 'category')::public.activity_category_enum,
        (v_item ->> 'start_at')::timestamptz,
        (v_item ->> 'end_at')::timestamptz,
        v_user_tz,
        false,
        (v_item ->> 'priority')::public.priority_enum,
        'planned',
        coalesce((v_item ->> 'prep_buffer_minutes')::integer, 0),
        v_source
      )
      RETURNING id INTO v_activity_id;

      IF v_task_id IS NOT NULL THEN
        UPDATE public.tasks
        SET status = 'scheduled'
        WHERE id = v_task_id AND user_id = p_user_id AND status = 'todo';
      END IF;

      IF v_study_topic_id IS NOT NULL AND v_proposal.study_project_id IS NOT NULL THEN
        INSERT INTO public.study_sessions (
          user_id, study_project_id, study_topic_id, activity_id, start_at, end_at, status
        ) VALUES (
          p_user_id,
          v_proposal.study_project_id,
          v_study_topic_id,
          v_activity_id,
          (v_item ->> 'start_at')::timestamptz,
          (v_item ->> 'end_at')::timestamptz,
          'planned'
        );
      END IF;

      v_created_count := v_created_count + 1;

    ELSIF v_action = 'move_activity' THEN
      v_activity_id := (v_item ->> 'activity_id')::uuid;

      SELECT *
      INTO v_target
      FROM public.activities
      WHERE id = v_activity_id AND user_id = p_user_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'ACTIVITY_NOT_FOUND:%', v_activity_id USING ERRCODE = 'P0002';
      END IF;

      -- Optimistic concurrency check against proposal generation snapshot
      IF v_proposal.context_versions ? v_activity_id::text THEN
        v_expected_ver := (v_proposal.context_versions ->> v_activity_id::text)::integer;
        IF v_target.version <> v_expected_ver THEN
          RAISE EXCEPTION 'VERSION_CONFLICT:%', v_activity_id USING ERRCODE = '40001';
        END IF;
      END IF;

      -- Fixed commitment guard
      IF v_target.is_fixed AND NOT p_allow_fixed_moves THEN
        RAISE EXCEPTION 'FIXED_ACTIVITY_PROTECTED:%', v_activity_id USING ERRCODE = 'P0001';
      END IF;

      UPDATE public.activities
      SET
        start_at = (v_item ->> 'new_start_at')::timestamptz,
        end_at = (v_item ->> 'new_end_at')::timestamptz,
        source = v_source
      WHERE id = v_activity_id AND user_id = p_user_id;

      -- Cancel stale pending notifications for the moved activity
      UPDATE public.notifications
      SET status = 'cancelled'
      WHERE user_id = p_user_id AND activity_id = v_activity_id AND status = 'pending';

      v_moved_count := v_moved_count + 1;
    END IF;
  END LOOP;

  v_final_status := CASE
    WHEN v_selected_count < v_total_items THEN 'partially_approved'::public.proposal_status_enum
    ELSE 'approved'::public.proposal_status_enum
  END;

  UPDATE public.ai_plan_proposals
  SET status = v_final_status, decided_at = now()
  WHERE id = p_proposal_id;

  INSERT INTO public.audit_events (user_id, event_type, entity_type, entity_id, metadata)
  VALUES (
    p_user_id,
    'proposal_approved',
    'ai_plan_proposal',
    p_proposal_id,
    jsonb_build_object(
      'status', v_final_status,
      'created_count', v_created_count,
      'moved_count', v_moved_count
    )
  );

  RETURN jsonb_build_object(
    'proposal_id', p_proposal_id,
    'status', v_final_status,
    'created_count', v_created_count,
    'moved_count', v_moved_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_ai_proposal(uuid, uuid, integer[], boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_ai_proposal(uuid, uuid, integer[], boolean) TO authenticated, service_role;
