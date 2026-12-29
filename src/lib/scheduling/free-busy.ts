import {
  clipIntervals,
  intersectIntervals,
  mergeIntervals,
  MINUTE_MS,
  subtractIntervals,
  toIsoIntervals,
  totalMinutes,
  unionIntervals,
} from './intervals';
import {
  addLocalDays,
  compareLocalDates,
  getLocalDayOfWeek,
  getLocalParts,
  localToUtcMs,
  parseTimeHHMM,
} from './time';
import type {
  AvailabilityException,
  AvailabilityRule,
  ExpandedActivity,
  FreeBusyResult,
  TimeInterval,
  UserSchedulingPrefs,
} from './types';

function expandDailyTimeSpan(
  date: { year: number; month: number; day: number },
  startTime: string,
  endTime: string,
  timeZone: string,
): TimeInterval {
  const s = parseTimeHHMM(startTime);
  const e = parseTimeHHMM(endTime);
  const startMs = localToUtcMs({ ...date, hour: s.hour, minute: s.minute, second: 0 }, timeZone);

  // Overnight wrap (e.g. 22:00 -> 06:00 next day)
  const endDate =
    e.hour < s.hour || (e.hour === s.hour && e.minute <= s.minute)
      ? addLocalDays(date, 1)
      : date;
  const endMs = localToUtcMs({ ...endDate, hour: e.hour, minute: e.minute, second: 0 }, timeZone);

  return { startMs, endMs };
}

/**
 * Computes exact UTC free & busy intervals from user preferences, availability rules,
 * one-off exceptions, and expanded scheduled activities.
 */
export function computeFreeBusy(input: {
  windowStartMs: number;
  windowEndMs: number;
  prefs: UserSchedulingPrefs;
  rules: readonly AvailabilityRule[];
  exceptions: readonly AvailabilityException[];
  activities: readonly ExpandedActivity[];
  includeBuffers?: boolean;
  minSlotMinutes?: number;
}): FreeBusyResult {
  const {
    windowStartMs,
    windowEndMs,
    prefs,
    rules,
    exceptions,
    activities,
    includeBuffers = true,
    minSlotMinutes = 15,
  } = input;

  const bounds: TimeInterval = { startMs: windowStartMs, endMs: windowEndMs };
  if (windowEndMs <= windowStartMs) {
    return { free_slots: [], busy_blocks: [], total_free_minutes: 0, total_busy_minutes: 0 };
  }

  const tz = prefs.timezone || 'UTC';
  const startLocal = getLocalParts(windowStartMs, tz);
  const endLocal = getLocalParts(windowEndMs, tz);

  // Step back 1 day to catch overnight rules starting on the prior local date
  let cursor = addLocalDays({ year: startLocal.year, month: startLocal.month, day: startLocal.day }, -1);
  const endDate = { year: endLocal.year, month: endLocal.month, day: endLocal.day };

  const activeRules = rules.filter((r) => r.is_active);
  const hasExplicitAvailableRules = activeRules.some((r) => r.availability_type === 'available');

  const wakingRaw: TimeInterval[] = [];
  const availableRuleRaw: TimeInterval[] = [];
  const unavailableRuleRaw: TimeInterval[] = [];

  while (compareLocalDates(cursor, endDate) <= 0) {
    const dow = getLocalDayOfWeek(cursor);
    const isWeekend = dow === 0 || dow === 6;

    if (!isWeekend || prefs.plan_weekends) {
      wakingRaw.push(expandDailyTimeSpan(cursor, prefs.wake_time, prefs.sleep_time, tz));
    }

    for (const rule of activeRules) {
      if (rule.day_of_week !== dow) continue;
      const span = expandDailyTimeSpan(cursor, rule.start_time, rule.end_time, tz);
      if (rule.availability_type === 'available') {
        availableRuleRaw.push(span);
      } else {
        unavailableRuleRaw.push(span);
      }
    }

    cursor = addLocalDays(cursor, 1);
  }

  // Step 1: Base waking mask
  let available = clipIntervals(wakingRaw, bounds);

  // Step 2: Intersect explicit available rules & subtract unavailable rules
  if (hasExplicitAvailableRules) {
    available = intersectIntervals(available, clipIntervals(availableRuleRaw, bounds));
  }
  available = subtractIntervals(available, clipIntervals(unavailableRuleRaw, bounds));

  // Step 3: Apply one-off availability exceptions
  const excAvailable = clipIntervals(
    exceptions
      .filter((e) => e.exception_type === 'available')
      .map((e) => ({ startMs: new Date(e.start_at).getTime(), endMs: new Date(e.end_at).getTime() })),
    bounds,
  );
  const excUnavailable = clipIntervals(
    exceptions
      .filter((e) => e.exception_type === 'unavailable')
      .map((e) => ({ startMs: new Date(e.start_at).getTime(), endMs: new Date(e.end_at).getTime() })),
    bounds,
  );

  available = unionIntervals(available, excAvailable);
  available = subtractIntervals(available, excUnavailable);

  // Step 4: Subtract active scheduled activities (with optional prep & transition buffers)
  const bufferMs = includeBuffers ? Math.max(0, prefs.default_buffer_minutes) * MINUTE_MS : 0;
  const activityBusyRaw: TimeInterval[] = [];

  for (const act of activities) {
    if (act.status !== 'planned' && act.status !== 'in_progress') continue;
    const prepMs = includeBuffers ? Math.max(0, act.prep_buffer_minutes) * MINUTE_MS : 0;
    activityBusyRaw.push({
      startMs: new Date(act.start_at).getTime() - prepMs,
      endMs: new Date(act.end_at).getTime() + bufferMs,
    });
  }

  const busyBlocks = clipIntervals(mergeIntervals([...excUnavailable, ...activityBusyRaw]), bounds);
  const rawFree = subtractIntervals(available, clipIntervals(activityBusyRaw, bounds));

  // Step 5: Filter dust shorter than minSlotMinutes
  const minMs = Math.max(0, minSlotMinutes) * MINUTE_MS;
  const freeSlots = rawFree.filter((slot) => slot.endMs - slot.startMs >= minMs);

  return {
    free_slots: toIsoIntervals(freeSlots),
    busy_blocks: toIsoIntervals(busyBlocks),
    total_free_minutes: totalMinutes(freeSlots),
    total_busy_minutes: totalMinutes(busyBlocks),
  };
}
