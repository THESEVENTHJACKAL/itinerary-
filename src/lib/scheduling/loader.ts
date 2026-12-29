import type { SupabaseClient } from '@supabase/supabase-js';
import { computeFreeBusy } from './free-busy';
import { expandActivities, MAX_EXPANSION_DAYS } from './recurrence';
import type {
  ActivityExceptionRecord,
  ActivityRecord,
  AvailabilityException,
  AvailabilityRule,
  ExpandedActivity,
  FreeBusyResult,
  RecurrenceRuleRecord,
  UserSchedulingPrefs,
} from './types';

export const DEFAULT_PREFS: UserSchedulingPrefs = {
  timezone: 'UTC',
  wake_time: '07:00',
  sleep_time: '23:00',
  plan_weekends: true,
  default_buffer_minutes: 5,
  break_duration_minutes: 10,
};

export function clampWindow(fromIso: string, toIso: string): {
  windowStartMs: number;
  windowEndMs: number;
} | null {
  const start = Date.parse(fromIso);
  const end = Date.parse(toIso);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return null;
  }
  const maxMs = MAX_EXPANSION_DAYS * 86_400_000;
  return {
    windowStartMs: start,
    windowEndMs: Math.min(end, start + maxMs),
  };
}

export async function loadSchedulingContext(
  supabase: SupabaseClient,
  userId: string,
  windowStartMs: number,
  windowEndMs: number,
  options?: { includeBuffers?: boolean },
): Promise<{
  prefs: UserSchedulingPrefs;
  rules: AvailabilityRule[];
  availExceptions: AvailabilityException[];
  expandedActivities: ExpandedActivity[];
  freeBusy: FreeBusyResult;
}> {
  const fromIso = new Date(windowStartMs).toISOString();
  const toIso = new Date(windowEndMs).toISOString();

  const [profileRes, prefsRes, rulesRes, availExcRes, recurRes, activitiesRes, actExcRes] =
    await Promise.all([
      supabase.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
      supabase
        .from('user_preferences')
        .select('wake_time, sleep_time, plan_weekends, default_buffer_minutes, break_duration_minutes')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase.from('availability_rules').select('*').eq('user_id', userId).eq('is_active', true),
      supabase
        .from('availability_exceptions')
        .select('*')
        .eq('user_id', userId)
        .lt('start_at', toIso)
        .gt('end_at', fromIso),
      supabase
        .from('recurrence_rules')
        .select('*')
        .eq('user_id', userId)
        .not('activity_id', 'is', null),
      supabase
        .from('activities')
        .select('*')
        .eq('user_id', userId)
        .neq('status', 'rescheduled')
        .lt('start_at', toIso),
      supabase.from('activity_exceptions').select('*').eq('user_id', userId),
    ]);

  const prefs: UserSchedulingPrefs = {
    timezone: (profileRes.data?.timezone as string | undefined) ?? DEFAULT_PREFS.timezone,
    wake_time: (prefsRes.data?.wake_time as string | undefined)?.slice(0, 5) ?? DEFAULT_PREFS.wake_time,
    sleep_time: (prefsRes.data?.sleep_time as string | undefined)?.slice(0, 5) ?? DEFAULT_PREFS.sleep_time,
    plan_weekends: (prefsRes.data?.plan_weekends as boolean | undefined) ?? DEFAULT_PREFS.plan_weekends,
    default_buffer_minutes:
      (prefsRes.data?.default_buffer_minutes as number | undefined) ?? DEFAULT_PREFS.default_buffer_minutes,
    break_duration_minutes:
      (prefsRes.data?.break_duration_minutes as number | undefined) ?? DEFAULT_PREFS.break_duration_minutes,
  };

  const rules = (rulesRes.data ?? []) as AvailabilityRule[];
  const availExceptions = (availExcRes.data ?? []) as AvailabilityException[];
  const recurrenceRules = (recurRes.data ?? []) as RecurrenceRuleRecord[];
  const activities = (activitiesRes.data ?? []) as ActivityRecord[];
  const actExceptions = (actExcRes.data ?? []) as ActivityExceptionRecord[];

  const expandedActivities = expandActivities(
    activities,
    recurrenceRules,
    actExceptions,
    windowStartMs,
    windowEndMs,
  );

  const freeBusy = computeFreeBusy({
    windowStartMs,
    windowEndMs,
    prefs,
    rules,
    exceptions: availExceptions,
    activities: expandedActivities,
    includeBuffers: options?.includeBuffers ?? true,
  });

  return { prefs, rules, availExceptions, expandedActivities, freeBusy };
}
