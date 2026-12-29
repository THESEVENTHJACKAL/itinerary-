/**
 * Pure IANA time-zone & DST-safe wall-clock helpers using Intl.DateTimeFormat.
 *
 * DST Policies (Technical PRD §7.1):
 * - Spring-forward gap (non-existent local time): shift forward to first valid instant after gap.
 * - Fall-back overlap (ambiguous local time): select the first (earlier UTC) occurrence consistently.
 */

export interface LocalDateTimeParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function getLocalParts(utcMs: number, timeZone: string): LocalDateTimeParts {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year ?? 1970,
    month: map.month ?? 1,
    day: map.day ?? 1,
    hour: map.hour === 24 ? 0 : (map.hour ?? 0),
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

/** Returns UTC offset in milliseconds (local - UTC) at a given UTC instant. */
export function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const p = getLocalParts(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Converts a local wall-clock date/time in an IANA timezone to a UTC epoch ms.
 * Handles DST spring-forward gaps (shifts forward) and fall-back overlaps (earlier instant).
 */
export function localToUtcMs(parts: LocalDateTimeParts, timeZone: string): number {
  const guessUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  // Check offset around the guess (±24h catches any DST shift cleanly)
  const offsetBefore = getTimeZoneOffsetMs(guessUtc - 3 * 3600_000, timeZone);
  const offsetAfter = getTimeZoneOffsetMs(guessUtc + 3 * 3600_000, timeZone);

  const candidateA = guessUtc - offsetBefore;
  const candidateB = guessUtc - offsetAfter;

  const matches = (utcMs: number): boolean => {
    const p = getLocalParts(utcMs, timeZone);
    return (
      p.year === parts.year &&
      p.month === parts.month &&
      p.day === parts.day &&
      p.hour === parts.hour &&
      p.minute === parts.minute &&
      p.second === parts.second
    );
  };

  const matchA = matches(candidateA);
  const matchB = matches(candidateB);

  if (matchA && matchB) {
    // Fall-back ambiguity: pick earlier UTC occurrence consistently
    return Math.min(candidateA, candidateB);
  }
  if (matchA) return candidateA;
  if (matchB) return candidateB;

  // Spring-forward gap: local wall-clock time does not exist.
  // Shift forward to the exact transition instant (or preserving offsetBefore delta).
  const iter = guessUtc - offsetBefore;
  return iter;
}

export function parseTimeHHMM(time: string): { hour: number; minute: number } {
  const [hStr, mStr] = time.split(':');
  const hour = Number(hStr ?? 0);
  const minute = Number(mStr ?? 0);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    throw new Error(`Invalid HH:mm time: "${time}"`);
  }
  return { hour, minute };
}

export function addLocalDays(
  date: { year: number; month: number; day: number },
  days: number,
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/** Returns JS day of week (0=Sun..6=Sat) for a local calendar date. */
export function getLocalDayOfWeek(date: { year: number; month: number; day: number }): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatLocalDateKey(date: { year: number; month: number; day: number }): string {
  const y = String(date.year).padStart(4, '0');
  const m = String(date.month).padStart(2, '0');
  const d = String(date.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function compareLocalDates(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}
