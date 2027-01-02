import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { loadSchedulingContext } from '@/lib/scheduling/loader';
import { allocateStudySessions, type AllocatableTopic } from '@/lib/study/allocator';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ScheduleProposal } from '@/lib/validation/schemas';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: projectId } = await context.params;

  const [projectRes, topicsRes] = await Promise.all([
    supabase
      .from('study_projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('study_topics')
      .select('*')
      .eq('study_project_id', projectId)
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true }),
  ]);

  if (!projectRes.data) return apiError(404, 'NOT_FOUND', 'Study project not found.');

  const project = projectRes.data;
  const topics = (topicsRes.data ?? []) as AllocatableTopic[];
  const confirmedPending = topics.filter((t) => t.is_user_confirmed && t.status !== 'completed');

  if (confirmedPending.length === 0) {
    return apiError(
      400,
      'VALIDATION_ERROR',
      'Confirm at least one incomplete study topic before generating a plan.',
    );
  }

  const nowMs = Date.now();
  const targetMs = project.target_date
    ? Date.parse(`${project.target_date as string}T23:59:59.000Z`)
    : nowMs + 14 * 86_400_000;
  const windowEndMs = Math.max(nowMs + 86_400_000, Math.min(targetMs, nowMs + 30 * 86_400_000));

  const sched = await loadSchedulingContext(supabase, user.id, nowMs, windowEndMs, {
    includeBuffers: true,
  });

  const allocation = allocateStudySessions({
    topics: confirmedPending,
    freeSlots: sched.freeBusy.free_slots,
    preferredSessionMinutes: (project.preferred_session_minutes as number) || 60,
    dailyCapMinutes: (project.daily_study_cap_minutes as number) || 180,
    availableDays: (project.available_days as number[]) ?? [1, 2, 3, 4, 5],
    restDays: (project.rest_days as number[]) ?? [],
    breakMinutes: 15,
  });

  const proposalData: ScheduleProposal = {
    status: 'proposal',
    summary:
      allocation.deficit_minutes > 0
        ? `Scheduled ${allocation.sessions.length} study session(s) (${allocation.total_scheduled_minutes} min). ${allocation.deficit_minutes} min could not fit within your current availability and daily cap.`
        : `Scheduled all ${allocation.sessions.length} study session(s) (${allocation.total_scheduled_minutes} min) across your available hours.`,
    clarification_question: null,
    items: allocation.sessions.map((s) => ({
      action: 'create_activity' as const,
      task_id: null,
      study_topic_id: s.study_topic_id,
      title: s.title,
      category: 'study' as const,
      start_at: s.start_at,
      end_at: s.end_at,
      priority: s.priority,
      prep_buffer_minutes: 0,
      reason: s.reason,
      changes_existing: false as const,
    })),
    unscheduled: allocation.unscheduled.map((u) => ({
      task_id: null,
      study_topic_id: u.study_topic_id,
      title: u.title,
      reason_code: 'INSUFFICIENT_FREE_TIME' as const,
      explanation: `${u.remaining_minutes} min remaining: ${u.reason}`,
      suggested_alternative: 'Extend your target date or increase your daily study cap.',
    })),
    assumptions: [
      `Used ${project.preferred_session_minutes}-minute preferred sessions with 15-minute breaks.`,
      `Respected daily cap of ${project.daily_study_cap_minutes} minutes.`,
    ],
    conflicts_noted: [],
  };

  let proposalId: string | null = null;
  if (proposalData.items.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    const { data: saved } = await admin
      .from('ai_plan_proposals')
      .insert({
        user_id: user.id,
        study_project_id: projectId,
        proposal_type: 'study_plan',
        proposal_data: proposalData,
        validation_report: {
          valid: true,
          hard_violation_count: 0,
          warning_count: allocation.deficit_minutes > 0 ? 1 : 0,
          violations: [],
        },
        context_versions: {},
        status: 'pending',
      })
      .select('id')
      .single();
    proposalId = (saved?.id as string | undefined) ?? null;
  }

  return apiOk({
    proposal_id: proposalId,
    proposal: proposalData,
    allocation,
  });
}
