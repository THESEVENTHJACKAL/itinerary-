import type { IsoInterval, Priority } from '@/lib/scheduling/types';

export interface AllocatableTopic {
  id: string;
  title: string;
  estimated_duration_minutes: number;
  priority: Priority;
  confidence_level: number | null;
  status: 'not_started' | 'in_progress' | 'completed';
  is_user_confirmed: boolean;
}

export interface PlannedStudySession {
  study_topic_id: string;
  title: string;
  start_at: string;
  end_at: string;
  priority: Priority;
  duration_minutes: number;
  reason: string;
}

export interface UnscheduledStudyTopic {
  study_topic_id: string;
  title: string;
  remaining_minutes: number;
  reason: string;
}

export interface StudyAllocationResult {
  sessions: PlannedStudySession[];
  unscheduled: UnscheduledStudyTopic[];
  total_required_minutes: number;
  total_scheduled_minutes: number;
  deficit_minutes: number;
}

const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Deterministic study plan allocator (Technical PRD §7.5).
 * Respects confirmed topics, skips completed ones, splits long topics into
 * preferred session lengths with 15-min breaks, honors available/rest days
 * and daily study caps, and transparently reports any deficit.
 */
export function allocateStudySessions(input: {
  topics: readonly AllocatableTopic[];
  freeSlots: readonly IsoInterval[];
  preferredSessionMinutes: number;
  dailyCapMinutes: number;
  availableDays: readonly number[];
  restDays: readonly number[];
  breakMinutes?: number;
}): StudyAllocationResult {
  const {
    topics,
    freeSlots,
    preferredSessionMinutes,
    dailyCapMinutes,
    availableDays,
    restDays,
    breakMinutes = 15,
  } = input;

  const eligible = topics
    .filter((t) => t.is_user_confirmed && t.status !== 'completed')
    .sort((a, b) => {
      const scoreA =
        (PRIORITY_WEIGHT[a.priority] ?? 2) * 10 + (6 - (a.confidence_level ?? 3)) * 3;
      const scoreB =
        (PRIORITY_WEIGHT[b.priority] ?? 2) * 10 + (6 - (b.confidence_level ?? 3)) * 3;
      return scoreB - scoreA;
    });

  const availSet = new Set(availableDays);
  const restSet = new Set(restDays);
  const dayUsedMinutes = new Map<string, number>();

  // Filter free slots to allowed study days
  const slotCursors = freeSlots
    .map((s) => ({
      startMs: Date.parse(s.start_at),
      endMs: Date.parse(s.end_at),
    }))
    .filter((s) => {
      const dow = new Date(s.startMs).getUTCDay();
      return availSet.has(dow) && !restSet.has(dow) && s.endMs - s.startMs >= 15 * 60_000;
    });

  const sessions: PlannedStudySession[] = [];
  const unscheduled: UnscheduledStudyTopic[] = [];
  let totalRequired = 0;
  let totalScheduled = 0;

  for (const topic of eligible) {
    let remaining = topic.estimated_duration_minutes;
    totalRequired += remaining;
    const totalParts = Math.max(1, Math.ceil(remaining / preferredSessionMinutes));
    let part = 1;

    while (remaining > 0) {
      const desired = Math.min(remaining, preferredSessionMinutes);
      let placed = false;

      for (const slot of slotCursors) {
        const dayKey = new Date(slot.startMs).toISOString().slice(0, 10);
        const usedToday = dayUsedMinutes.get(dayKey) ?? 0;
        const capLeft = dailyCapMinutes - usedToday;
        if (capLeft < 15) continue;

        const availInSlot = Math.floor((slot.endMs - slot.startMs) / 60_000);
        const blockMinutes = Math.min(desired, capLeft, availInSlot);
        if (blockMinutes < 15) continue;

        const startMs = slot.startMs;
        const endMs = startMs + blockMinutes * 60_000;

        sessions.push({
          study_topic_id: topic.id,
          title:
            totalParts > 1
              ? `Study: ${topic.title} (Part ${part}/${totalParts})`
              : `Study: ${topic.title}`,
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          priority: topic.priority,
          duration_minutes: blockMinutes,
          reason: `Scheduled based on ${topic.priority} priority${topic.confidence_level ? ` and confidence ${topic.confidence_level}/5` : ''} within your daily study cap.`,
        });

        slot.startMs = endMs + breakMinutes * 60_000;
        dayUsedMinutes.set(dayKey, usedToday + blockMinutes);
        remaining -= blockMinutes;
        totalScheduled += blockMinutes;
        part++;
        placed = true;
        break;
      }

      if (!placed) break;
    }

    if (remaining > 0) {
      unscheduled.push({
        study_topic_id: topic.id,
        title: topic.title,
        remaining_minutes: remaining,
        reason: 'Insufficient available study time before your target date within your daily cap.',
      });
    }
  }

  return {
    sessions,
    unscheduled,
    total_required_minutes: totalRequired,
    total_scheduled_minutes: totalScheduled,
    deficit_minutes: Math.max(0, totalRequired - totalScheduled),
  };
}
