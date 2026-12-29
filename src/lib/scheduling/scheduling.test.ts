import { describe, expect, it } from 'vitest';
import {
  intersectIntervals,
  mergeIntervals,
  subtractIntervals,
} from './intervals';
import { expandActivities, buildRRule } from './recurrence';
import { computeFreeBusy } from './free-busy';
import { detectConflicts } from './conflicts';
import { getLocalParts, localToUtcMs } from './time';
import type { ActivityRecord, ExpandedActivity, UserSchedulingPrefs } from './types';

const basePrefs: UserSchedulingPrefs = {
  timezone: 'UTC',
  wake_time: '08:00',
  sleep_time: '20:00',
  plan_weekends: true,
  default_buffer_minutes: 0,
  break_duration_minutes: 10,
};

function mkActivity(overrides: Partial<ActivityRecord>): ActivityRecord {
  return {
    id: overrides.id ?? 'act-1',
    title: overrides.title ?? 'Meeting',
    category: overrides.category ?? 'work',
    start_at: overrides.start_at ?? '2026-12-28T09:00:00.000Z',
    end_at: overrides.end_at ?? '2026-12-28T10:00:00.000Z',
    timezone: overrides.timezone ?? 'UTC',
    is_fixed: overrides.is_fixed ?? true,
    allow_overlap: overrides.allow_overlap ?? false,
    priority: overrides.priority ?? 'medium',
    status: overrides.status ?? 'planned',
    prep_buffer_minutes: overrides.prep_buffer_minutes ?? 0,
    source: overrides.source ?? 'manual',
    version: overrides.version ?? 1,
  };
}

describe('interval math', () => {
  it('merges overlapping and adjacent intervals', () => {
    const res = mergeIntervals([
      { startMs: 10, endMs: 20 },
      { startMs: 20, endMs: 30 },
      { startMs: 15, endMs: 25 },
      { startMs: 40, endMs: 50 },
    ]);
    expect(res).toEqual([
      { startMs: 10, endMs: 30 },
      { startMs: 40, endMs: 50 },
    ]);
  });

  it('subtracts multiple busy spans accurately', () => {
    const res = subtractIntervals(
      [{ startMs: 0, endMs: 100 }],
      [
        { startMs: 20, endMs: 40 },
        { startMs: 70, endMs: 120 },
      ],
    );
    expect(res).toEqual([
      { startMs: 0, endMs: 20 },
      { startMs: 40, endMs: 70 },
    ]);
  });

  it('intersects two normalized sets', () => {
    const res = intersectIntervals(
      [
        { startMs: 0, endMs: 50 },
        { startMs: 60, endMs: 100 },
      ],
      [{ startMs: 25, endMs: 80 }],
    );
    expect(res).toEqual([
      { startMs: 25, endMs: 50 },
      { startMs: 60, endMs: 80 },
    ]);
  });
});

describe('timezone & DST handling', () => {
  it('keeps 9:00 AM America/New_York consistent across DST spring-forward', () => {
    // 2026-03-08 is DST spring-forward in America/New_York (EST -5 -> EDT -4)
    const beforeDst = localToUtcMs(
      { year: 2026, month: 3, day: 7, hour: 9, minute: 0, second: 0 },
      'America/New_York',
    );
    const afterDst = localToUtcMs(
      { year: 2026, month: 3, day: 9, hour: 9, minute: 0, second: 0 },
      'America/New_York',
    );

    expect(new Date(beforeDst).toISOString()).toBe('2026-03-07T14:00:00.000Z');
    expect(new Date(afterDst).toISOString()).toBe('2026-03-09T13:00:00.000Z');
    expect(getLocalParts(afterDst, 'America/New_York').hour).toBe(9);
  });

  it('selects earlier UTC occurrence on fall-back overlap', () => {
    // 2026-11-01 01:30 occurs twice in America/New_York (EDT -4 and EST -5)
    const fallback = localToUtcMs(
      { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0 },
      'America/New_York',
    );
    expect(new Date(fallback).toISOString()).toBe('2026-11-01T05:30:00.000Z');
  });
});

describe('recurrence expansion', () => {
  it('expands weekly activity and applies cancel + override exceptions', () => {
    const base = mkActivity({
      id: 'series-1',
      title: 'Standup',
      start_at: '2026-12-28T09:00:00.000Z', // Monday
      end_at: '2026-12-28T09:30:00.000Z',
    });

    const expanded = expandActivities(
      [base],
      [
        {
          id: 'rule-1',
          activity_id: 'series-1',
          frequency: 'weekly',
          interval: 1,
          days_of_week: [1, 3], // Mon, Wed
          rrule: buildRRule({ frequency: 'weekly', interval: 1, days_of_week: [1, 3] }),
          timezone: 'UTC',
        },
      ],
      [
        {
          id: 'exc-1',
          activity_id: 'series-1',
          original_start_at: '2026-12-30T09:00:00.000Z', // Wed cancelled
          exception_kind: 'cancelled',
        },
        {
          id: 'exc-2',
          activity_id: 'series-1',
          original_start_at: '2027-01-04T09:00:00.000Z', // Next Mon overridden
          exception_kind: 'override',
          override_title: 'Retrospective',
        },
      ],
      Date.parse('2026-12-28T00:00:00.000Z'),
      Date.parse('2027-01-06T00:00:00.000Z'),
    );

    expect(expanded.map((e) => e.title)).toEqual(['Standup', 'Retrospective']);
    expect(expanded[1]?.original_start_at).toBe('2027-01-04T09:00:00.000Z');
  });
});

describe('free/busy & conflict detection', () => {
  it('computes free windows around unavailable rules and fixed meetings', () => {
    const activity: ExpandedActivity = {
      ...mkActivity({
        start_at: '2026-12-28T10:00:00.000Z',
        end_at: '2026-12-28T12:00:00.000Z',
      }),
      original_start_at: '2026-12-28T10:00:00.000Z',
      is_recurring_instance: false,
    };

    const result = computeFreeBusy({
      windowStartMs: Date.parse('2026-12-28T00:00:00.000Z'),
      windowEndMs: Date.parse('2026-12-29T00:00:00.000Z'),
      prefs: basePrefs,
      rules: [
        {
          id: 'r1',
          day_of_week: 1, // Monday
          start_time: '13:00',
          end_time: '17:00',
          availability_type: 'unavailable',
          is_active: true,
        },
      ],
      exceptions: [],
      activities: [activity],
      includeBuffers: false,
    });

    expect(result.free_slots).toEqual([
      { start_at: '2026-12-28T08:00:00.000Z', end_at: '2026-12-28T10:00:00.000Z', duration_minutes: 120 },
      { start_at: '2026-12-28T12:00:00.000Z', end_at: '2026-12-28T13:00:00.000Z', duration_minutes: 60 },
      { start_at: '2026-12-28T17:00:00.000Z', end_at: '2026-12-28T20:00:00.000Z', duration_minutes: 180 },
    ]);
    expect(result.total_free_minutes).toBe(360);
  });

  it('classifies fixed overlaps, allows back-to-back, and catches buffer violations', () => {
    const fixed: ExpandedActivity = {
      ...mkActivity({
        id: 'fixed-1',
        title: 'Doctor',
        start_at: '2026-12-28T10:00:00.000Z',
        end_at: '2026-12-28T11:00:00.000Z',
        is_fixed: true,
        prep_buffer_minutes: 15,
      }),
      original_start_at: '2026-12-28T10:00:00.000Z',
      is_recurring_instance: false,
    };

    const hard = detectConflicts(
      { start_at: '2026-12-28T10:30:00.000Z', end_at: '2026-12-28T11:30:00.000Z' },
      [fixed],
    );
    expect(hard[0]?.severity).toBe('HARD_FIXED_OVERLAP');

    const backToBackNoBuf = detectConflicts(
      { start_at: '2026-12-28T11:00:00.000Z', end_at: '2026-12-28T12:00:00.000Z' },
      [{ ...fixed, prep_buffer_minutes: 0 }],
    );
    expect(backToBackNoBuf).toEqual([]);

    const bufferHit = detectConflicts(
      { start_at: '2026-12-28T09:30:00.000Z', end_at: '2026-12-28T09:55:00.000Z' },
      [fixed],
    );
    expect(bufferHit[0]?.severity).toBe('BUFFER_VIOLATION');
  });
});
