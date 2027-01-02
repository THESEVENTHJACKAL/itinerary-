import {
  addLocalDays,
  getLocalParts,
  localToUtcMs,
  parseTimeHHMM,
} from '@/lib/scheduling/time';

export type NotificationChannel = 'in_app' | 'browser' | 'push' | 'email';

export interface QuietHoursConfig {
  quiet_hours_start?: string | null; // HH:mm
  quiet_hours_end?: string | null; // HH:mm
  timezone: string;
}

/**
 * Deterministic deduplication key (Technical PRD §10.1).
 * Combined with UNIQUE (user_id, dedupe_key), duplicate reminders are impossible
 * across retries or concurrent workers.
 */
export function buildDedupeKey(input: {
  notificationType: string;
  entityId: string;
  leadMinutes: number;
  scheduledForIso: string;
  channel: NotificationChannel;
}): string {
  const bucketIso = new Date(Math.floor(Date.parse(input.scheduledForIso) / 60_000) * 60_000).toISOString();
  return `${input.notificationType}:${input.entityId}:${input.leadMinutes}:${bucketIso}:${input.channel}`;
}

/**
 * Shifts a candidate reminder UTC instant forward to the end of quiet hours
 * when it lands inside the user's configured local quiet window.
 * Supports overnight spans (e.g. 22:00 -> 07:00).
 */
export function applyQuietHours(scheduledForMs: number, config: QuietHoursConfig): number {
  if (!config.quiet_hours_start || !config.quiet_hours_end) {
    return scheduledForMs;
  }

  const start = parseTimeHHMM(config.quiet_hours_start.slice(0, 5));
  const end = parseTimeHHMM(config.quiet_hours_end.slice(0, 5));
  const startMin = start.hour * 60 + start.minute;
  const endMin = end.hour * 60 + end.minute;
  if (startMin === endMin) return scheduledForMs;

  const tz = config.timezone || 'UTC';
  const local = getLocalParts(scheduledForMs, tz);
  const currentMin = local.hour * 60 + local.minute;

  const overnight = startMin > endMin;
  const inQuiet = overnight
    ? currentMin >= startMin || currentMin < endMin
    : currentMin >= startMin && currentMin < endMin;

  if (!inQuiet) return scheduledForMs;

  const targetDate =
    overnight && currentMin >= startMin
      ? addLocalDays({ year: local.year, month: local.month, day: local.day }, 1)
      : { year: local.year, month: local.month, day: local.day };

  return localToUtcMs(
    { ...targetDate, hour: end.hour, minute: end.minute, second: 0 },
    tz,
  );
}
