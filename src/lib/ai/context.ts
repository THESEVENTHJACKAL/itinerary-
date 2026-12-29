import type { SupabaseClient } from '@supabase/supabase-js';
import { loadSchedulingContext } from '@/lib/scheduling/loader';
import type { ExpandedActivity, FreeBusyResult, Priority, UserSchedulingPrefs } from '@/lib/scheduling/types';

export interface PlanningTaskSummary {
  id: string;
  title: string;
  estimated_duration_minutes: number;
  deadline_at: string | null;
  earliest_start_at: string | null;
  latest_end_at: string | null;
  priority: Priority;
  status: string;
  category: string;
}

export interface PlanningContext {
  horizonFrom: string;
  horizonTo: string;
  prefs: UserSchedulingPrefs;
  activities: ExpandedActivity[];
  tasks: PlanningTaskSummary[];
  freeBusy: FreeBusyResult;
  contextVersions: Record<string, number>;
}

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/**
 * Builds a minimal, privacy-scrubbed, token-bounded scheduling context (Technical PRD §8.3).
 * Never includes user email, avatars, storage paths, or full descriptions > 300 chars.
 */
export async function buildPlanningContext(
  supabase: SupabaseClient,
  userId: string,
  windowStartMs: number,
  windowEndMs: number,
): Promise<PlanningContext> {
  const [sched, tasksRes] = await Promise.all([
    loadSchedulingContext(supabase, userId, windowStartMs, windowEndMs, { includeBuffers: true }),
    supabase
      .from('tasks')
      .select(
        'id, title, estimated_duration_minutes, deadline_at, earliest_start_at, latest_end_at, priority, status, category, version',
      )
      .eq('user_id', userId)
      .in('status', ['todo', 'in_progress'])
      .limit(100),
  ]);

  const sortedTasks = ((tasksRes.data ?? []) as (PlanningTaskSummary & { version: number })[])
    .sort((a, b) => {
      const pDiff = (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3);
      if (pDiff !== 0) return pDiff;
      const aDue = a.deadline_at ? Date.parse(a.deadline_at) : Infinity;
      const bDue = b.deadline_at ? Date.parse(b.deadline_at) : Infinity;
      return aDue - bDue;
    })
    .slice(0, 50);

  const boundedActivities = sched.expandedActivities.slice(0, 60);
  const contextVersions: Record<string, number> = {};
  for (const act of boundedActivities) {
    contextVersions[act.id] = act.version;
  }
  for (const t of sortedTasks) {
    contextVersions[t.id] = t.version;
  }

  return {
    horizonFrom: new Date(windowStartMs).toISOString(),
    horizonTo: new Date(windowEndMs).toISOString(),
    prefs: sched.prefs,
    activities: boundedActivities,
    tasks: sortedTasks.map(({ version: _v, ...rest }) => rest),
    freeBusy: sched.freeBusy,
    contextVersions,
  };
}
