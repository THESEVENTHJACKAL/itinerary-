import type { IsoInterval, TimeInterval } from './types';

export const MINUTE_MS = 60_000;

/**
 * Sorts and merges overlapping or adjacent half-open intervals [startMs, endMs).
 * Invalid/empty intervals (endMs <= startMs) are dropped.
 */
export function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
  const valid = intervals
    .filter((i) => Number.isFinite(i.startMs) && Number.isFinite(i.endMs) && i.endMs > i.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  const merged: TimeInterval[] = [];
  for (const current of valid) {
    const prev = merged[merged.length - 1];
    if (prev && current.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, current.endMs);
    } else {
      merged.push({ startMs: current.startMs, endMs: current.endMs });
    }
  }
  return merged;
}

/** Clips intervals to [bounds.startMs, bounds.endMs). */
export function clipIntervals(
  intervals: readonly TimeInterval[],
  bounds: TimeInterval,
): TimeInterval[] {
  const out: TimeInterval[] = [];
  for (const i of intervals) {
    const startMs = Math.max(i.startMs, bounds.startMs);
    const endMs = Math.min(i.endMs, bounds.endMs);
    if (endMs > startMs) {
      out.push({ startMs, endMs });
    }
  }
  return mergeIntervals(out);
}

/** Returns union of two interval sets. */
export function unionIntervals(
  a: readonly TimeInterval[],
  b: readonly TimeInterval[],
): TimeInterval[] {
  return mergeIntervals([...a, ...b]);
}

/** Returns intersection of two interval sets. */
export function intersectIntervals(
  a: readonly TimeInterval[],
  b: readonly TimeInterval[],
): TimeInterval[] {
  const normA = mergeIntervals(a);
  const normB = mergeIntervals(b);
  const out: TimeInterval[] = [];

  let i = 0;
  let j = 0;
  while (i < normA.length && j < normB.length) {
    const left = normA[i]!;
    const right = normB[j]!;
    const startMs = Math.max(left.startMs, right.startMs);
    const endMs = Math.min(left.endMs, right.endMs);
    if (endMs > startMs) {
      out.push({ startMs, endMs });
    }
    if (left.endMs < right.endMs) {
      i++;
    } else {
      j++;
    }
  }
  return out;
}

/** Subtracts interval set `subtract` from `base` (base \ subtract). */
export function subtractIntervals(
  base: readonly TimeInterval[],
  subtract: readonly TimeInterval[],
): TimeInterval[] {
  const normBase = mergeIntervals(base);
  const normSub = mergeIntervals(subtract);
  if (normSub.length === 0) return normBase;

  const out: TimeInterval[] = [];
  let j = 0;

  for (const b of normBase) {
    let cursor = b.startMs;

    while (j < normSub.length && normSub[j]!.endMs <= cursor) {
      j++;
    }

    let k = j;
    while (k < normSub.length && normSub[k]!.startMs < b.endMs) {
      const s = normSub[k]!;
      if (s.startMs > cursor) {
        out.push({ startMs: cursor, endMs: Math.min(s.startMs, b.endMs) });
      }
      cursor = Math.max(cursor, s.endMs);
      if (cursor >= b.endMs) break;
      k++;
    }

    if (cursor < b.endMs) {
      out.push({ startMs: cursor, endMs: b.endMs });
    }
  }

  return out;
}

/** Strict half-open overlap check: back-to-back intervals do NOT overlap. */
export function intervalsOverlap(a: TimeInterval, b: TimeInterval): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export function totalMinutes(intervals: readonly TimeInterval[]): number {
  let ms = 0;
  for (const i of intervals) {
    if (i.endMs > i.startMs) ms += i.endMs - i.startMs;
  }
  return Math.round(ms / MINUTE_MS);
}

export function toIsoIntervals(intervals: readonly TimeInterval[]): IsoInterval[] {
  return intervals.map((i) => ({
    start_at: new Date(i.startMs).toISOString(),
    end_at: new Date(i.endMs).toISOString(),
    duration_minutes: Math.round((i.endMs - i.startMs) / MINUTE_MS),
  }));
}
