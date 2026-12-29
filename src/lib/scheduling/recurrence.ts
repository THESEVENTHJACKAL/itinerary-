import {
  addLocalDays,
  compareLocalDates,
  daysInMonth,
  getLocalDayOfWeek,
  getLocalParts,
  localToUtcMs,
} from './time';
import type {
  ActivityExceptionRecord,
  ActivityRecord,
  ExpandedActivity,
  RecurrenceRuleRecord,
} from './types';

export const MAX_EXPANSION_DAYS = 62;

/**
 * Lazily expands recurring activities into concrete UTC occurrences inside [windowStartMs, windowEndMs),
 * preserving local wall-clock time across DST transitions and applying activity_exceptions overrides.
 */
export function expandActivities(
  activities: readonly ActivityRecord[],
  recurrenceRules: readonly RecurrenceRuleRecord[],
  exceptions: readonly ActivityExceptionRecord[],
  windowStartMs: number,
  windowEndMs: number,
): ExpandedActivity[] {
  if (windowEndMs <= windowStartMs) return [];

  const ruleByActivity = new Map<string, RecurrenceRuleRecord>();
  for (const rule of recurrenceRules) {
    if (rule.activity_id) {
      ruleByActivity.set(rule.activity_id, rule);
    }
  }

  const exceptionsByActivity = new Map<string, Map<number, ActivityExceptionRecord>>();
  for (const exc of exceptions) {
    let map = exceptionsByActivity.get(exc.activity_id);
    if (!map) {
      map = new Map();
      exceptionsByActivity.set(exc.activity_id, map);
    }
    map.set(new Date(exc.original_start_at).getTime(), exc);
  }

  const results: ExpandedActivity[] = [];

  for (const activity of activities) {
    const rule = ruleByActivity.get(activity.id);
    const baseStartMs = new Date(activity.start_at).getTime();
    const baseEndMs = new Date(activity.end_at).getTime();
    const durationMs = baseEndMs - baseStartMs;

    if (!rule) {
      if (baseStartMs < windowEndMs && baseEndMs > windowStartMs) {
        results.push({
          ...activity,
          original_start_at: activity.start_at,
          is_recurring_instance: false,
          recurrence_rule_id: null,
        });
      }
      continue;
    }

    const tz = rule.timezone || activity.timezone || 'UTC';
    const excMap = exceptionsByActivity.get(activity.id);
    const seriesEndMs = rule.ends_at ? new Date(rule.ends_at).getTime() : Infinity;
    const maxCount = rule.occurrence_count ?? Infinity;
    const interval = Math.max(1, rule.interval || 1);

    const baseLocal = getLocalParts(baseStartMs, tz);
    const baseDate = { year: baseLocal.year, month: baseLocal.month, day: baseLocal.day };
    const winEndLocal = getLocalParts(windowEndMs, tz);
    const winEndDate = { year: winEndLocal.year, month: winEndLocal.month, day: winEndLocal.day };

    let occurrenceIndex = 0;

    const pushIfInWindow = (occStartMs: number) => {
      if (occStartMs > seriesEndMs) return false;
      if (occurrenceIndex >= maxCount) return false;
      occurrenceIndex++;

      const exc = excMap?.get(occStartMs);
      if (exc?.exception_kind === 'cancelled') {
        return true;
      }

      const effStartMs = exc?.override_start_at
        ? new Date(exc.override_start_at).getTime()
        : occStartMs;
      const effEndMs = exc?.override_end_at
        ? new Date(exc.override_end_at).getTime()
        : effStartMs + durationMs;

      if (effStartMs < windowEndMs && effEndMs > windowStartMs) {
        results.push({
          ...activity,
          title: exc?.override_title ?? activity.title,
          description: exc?.override_notes ?? activity.description,
          start_at: new Date(effStartMs).toISOString(),
          end_at: new Date(effEndMs).toISOString(),
          status: exc?.override_status ?? activity.status,
          actual_duration_minutes:
            exc?.actual_duration_minutes ?? activity.actual_duration_minutes,
          completed_at: exc?.completed_at ?? activity.completed_at,
          original_start_at: new Date(occStartMs).toISOString(),
          is_recurring_instance: true,
          recurrence_rule_id: rule.id,
        });
      }
      return true;
    };

    if (rule.frequency === 'daily' || rule.frequency === 'custom') {
      let cursor = baseDate;
      while (compareLocalDates(cursor, winEndDate) <= 0) {
        const occStartMs = localToUtcMs(
          { ...cursor, hour: baseLocal.hour, minute: baseLocal.minute, second: baseLocal.second },
          tz,
        );
        if (!pushIfInWindow(occStartMs)) break;
        if (occStartMs >= windowEndMs) break;
        cursor = addLocalDays(cursor, interval);
      }
    } else if (rule.frequency === 'weekly') {
      const targetDays =
        rule.days_of_week && rule.days_of_week.length > 0
          ? [...new Set(rule.days_of_week)].sort((a, b) => a - b)
          : [getLocalDayOfWeek(baseDate)];

      const baseDow = getLocalDayOfWeek(baseDate);
      let weekStart = addLocalDays(baseDate, -baseDow);

      let safety = 0;
      while (compareLocalDates(weekStart, winEndDate) <= 0 && safety < 520) {
        safety++;
        let stop = false;
        for (const dow of targetDays) {
          const day = addLocalDays(weekStart, dow);
          if (compareLocalDates(day, baseDate) < 0) continue;
          const occStartMs = localToUtcMs(
            { ...day, hour: baseLocal.hour, minute: baseLocal.minute, second: baseLocal.second },
            tz,
          );
          if (!pushIfInWindow(occStartMs)) {
            stop = true;
            break;
          }
        }
        if (stop) break;
        weekStart = addLocalDays(weekStart, 7 * interval);
      }
    } else if (rule.frequency === 'monthly') {
      let year = baseLocal.year;
      let month = baseLocal.month;
      let safety = 0;

      while (safety < 120) {
        safety++;
        const clampedDay = Math.min(baseLocal.day, daysInMonth(year, month));
        const cursor = { year, month, day: clampedDay };
        if (compareLocalDates(cursor, winEndDate) > 0) break;

        const occStartMs = localToUtcMs(
          { ...cursor, hour: baseLocal.hour, minute: baseLocal.minute, second: baseLocal.second },
          tz,
        );
        if (!pushIfInWindow(occStartMs)) break;

        const totalMonths = year * 12 + (month - 1) + interval;
        year = Math.floor(totalMonths / 12);
        month = (totalMonths % 12) + 1;
      }
    }
  }

  return results.sort(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
  );
}

/** Builds a canonical RFC 5545 RRULE string (without DTSTART). */
export function buildRRule(input: {
  frequency: 'daily' | 'weekly' | 'monthly' | 'custom';
  interval: number;
  days_of_week?: number[] | null;
  ends_at?: string | null;
  occurrence_count?: number | null;
}): string {
  const dayNames = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
  const freq = input.frequency === 'custom' ? 'DAILY' : input.frequency.toUpperCase();
  const parts: string[] = [`FREQ=${freq}`, `INTERVAL=${Math.max(1, input.interval)}`];

  if (input.frequency === 'weekly' && input.days_of_week && input.days_of_week.length > 0) {
    const byDay = [...new Set(input.days_of_week)]
      .filter((d) => d >= 0 && d <= 6)
      .sort((a, b) => a - b)
      .map((d) => dayNames[d]!)
      .join(',');
    if (byDay) parts.push(`BYDAY=${byDay}`);
  }

  if (input.occurrence_count) {
    parts.push(`COUNT=${input.occurrence_count}`);
  } else if (input.ends_at) {
    const d = new Date(input.ends_at);
    const pad = (n: number) => String(n).padStart(2, '0');
    parts.push(
      `UNTIL=${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`,
    );
  }

  return parts.join(';');
}
