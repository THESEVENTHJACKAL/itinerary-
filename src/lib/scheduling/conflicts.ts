import { intervalsOverlap, MINUTE_MS } from './intervals';
import type {
  ExpandedActivity,
  FreeBusyResult,
  ScheduleConflict,
  TimeInterval,
} from './types';

export interface CandidateSlot {
  start_at: string;
  end_at: string;
  allow_overlap?: boolean;
  prep_buffer_minutes?: number;
  exclude_activity_id?: string;
  deadline_at?: string | null;
}

/**
 * Classifies conflicts for a candidate activity interval against existing activities,
 * optional buffer windows, optional task deadline, and computed free/busy windows.
 */
export function detectConflicts(
  candidate: CandidateSlot,
  existingActivities: readonly ExpandedActivity[],
  options?: {
    freeBusy?: FreeBusyResult;
    defaultBufferMinutes?: number;
  },
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const startMs = new Date(candidate.start_at).getTime();
  const endMs = new Date(candidate.end_at).getTime();
  if (!(endMs > startMs)) return conflicts;

  const core: TimeInterval = { startMs, endMs };
  const candidatePrepMs = Math.max(0, candidate.prep_buffer_minutes ?? 0) * MINUTE_MS;
  const defaultBufMs = Math.max(0, options?.defaultBufferMinutes ?? 0) * MINUTE_MS;
  const buffered: TimeInterval = {
    startMs: startMs - candidatePrepMs,
    endMs: endMs + defaultBufMs,
  };

  for (const act of existingActivities) {
    if (candidate.exclude_activity_id && act.id === candidate.exclude_activity_id) continue;
    if (act.status !== 'planned' && act.status !== 'in_progress') continue;

    const actCore: TimeInterval = {
      startMs: new Date(act.start_at).getTime(),
      endMs: new Date(act.end_at).getTime(),
    };
    const actPrepMs = Math.max(0, act.prep_buffer_minutes) * MINUTE_MS;
    const actBuffered: TimeInterval = {
      startMs: actCore.startMs - actPrepMs,
      endMs: actCore.endMs + defaultBufMs,
    };

    if (intervalsOverlap(core, actCore)) {
      if (candidate.allow_overlap && act.allow_overlap) continue;

      const overlapStart = new Date(Math.max(core.startMs, actCore.startMs)).toISOString();
      const overlapEnd = new Date(Math.min(core.endMs, actCore.endMs)).toISOString();

      conflicts.push({
        severity: act.is_fixed ? 'HARD_FIXED_OVERLAP' : 'SOFT_FLEXIBLE_OVERLAP',
        message: act.is_fixed
          ? `Overlaps fixed commitment "${act.title}".`
          : `Overlaps flexible activity "${act.title}".`,
        conflicting_activity_id: act.id,
        conflicting_title: act.title,
        overlap_start_at: overlapStart,
        overlap_end_at: overlapEnd,
      });
    } else if (
      (candidatePrepMs > 0 || actPrepMs > 0 || defaultBufMs > 0) &&
      intervalsOverlap(buffered, actBuffered)
    ) {
      const overlapStart = new Date(Math.max(buffered.startMs, actBuffered.startMs)).toISOString();
      const overlapEnd = new Date(Math.min(buffered.endMs, actBuffered.endMs)).toISOString();
      conflicts.push({
        severity: 'BUFFER_VIOLATION',
        message: `Cuts into the buffer around "${act.title}".`,
        conflicting_activity_id: act.id,
        conflicting_title: act.title,
        overlap_start_at: overlapStart,
        overlap_end_at: overlapEnd,
      });
    }
  }

  if (candidate.deadline_at) {
    const deadlineMs = new Date(candidate.deadline_at).getTime();
    if (endMs > deadlineMs) {
      conflicts.push({
        severity: 'DEADLINE_VIOLATION',
        message: 'Scheduled end time is after the task deadline.',
        overlap_start_at: new Date(Math.max(startMs, deadlineMs)).toISOString(),
        overlap_end_at: candidate.end_at,
      });
    }
  }

  // Flag if candidate falls completely outside all computed free slots
  if (options?.freeBusy) {
    const insideAnyFreeSlot = options.freeBusy.free_slots.some((slot) => {
      const s = new Date(slot.start_at).getTime();
      const e = new Date(slot.end_at).getTime();
      return startMs >= s && endMs <= e;
    });
    const alreadyOverlapping = conflicts.some(
      (c) => c.severity === 'HARD_FIXED_OVERLAP' || c.severity === 'SOFT_FLEXIBLE_OVERLAP',
    );
    if (!insideAnyFreeSlot && !alreadyOverlapping) {
      conflicts.push({
        severity: 'UNAVAILABLE_PERIOD',
        message: 'Falls outside your configured available hours.',
        overlap_start_at: candidate.start_at,
        overlap_end_at: candidate.end_at,
      });
    }
  }

  return conflicts;
}
