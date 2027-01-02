import { describe, expect, it } from 'vitest';
import { applyQuietHours, buildDedupeKey } from './dedupe';
import { computeProgressSummary } from '@/lib/progress/summary';

describe('notification dedupe & quiet hours', () => {
  it('generates identical dedupe keys for the same minute bucket', () => {
    const a = buildDedupeKey({
      notificationType: 'upcoming_activity',
      entityId: 'act-1',
      leadMinutes: 15,
      scheduledForIso: '2027-01-02T10:00:12.000Z',
      channel: 'in_app',
    });
    const b = buildDedupeKey({
      notificationType: 'upcoming_activity',
      entityId: 'act-1',
      leadMinutes: 15,
      scheduledForIso: '2027-01-02T10:00:55.000Z',
      channel: 'in_app',
    });
    expect(a).toBe(b);
  });

  it('shifts reminders falling inside overnight quiet hours to quiet_hours_end', () => {
    const lateNight = Date.parse('2027-01-02T23:30:00.000Z');
    const shifted = applyQuietHours(lateNight, {
      quiet_hours_start: '22:00',
      quiet_hours_end: '07:00',
      timezone: 'UTC',
    });
    expect(new Date(shifted).toISOString()).toBe('2027-01-03T07:00:00.000Z');

    const daytime = Date.parse('2027-01-02T14:00:00.000Z');
    expect(
      applyQuietHours(daytime, {
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:00',
        timezone: 'UTC',
      }),
    ).toBe(daytime);
  });
});

describe('progress summary aggregator', () => {
  it('computes completion rates, planned vs actual minutes, and study progress', () => {
    const summary = computeProgressSummary({
      activities: [
        {
          start_at: '2027-01-02T09:00:00.000Z',
          end_at: '2027-01-02T10:00:00.000Z',
          status: 'completed',
          actual_duration_minutes: 55,
        },
        {
          start_at: '2027-01-02T11:00:00.000Z',
          end_at: '2027-01-02T12:00:00.000Z',
          status: 'skipped',
        },
      ],
      tasks: [{ status: 'completed' }, { status: 'todo' }],
      studySessions: [{ status: 'completed' }, { status: 'missed' }],
      studyTopics: [{ status: 'completed' }, { status: 'in_progress' }],
    });

    expect(summary.activity_completion_rate).toBe(50);
    expect(summary.planned_minutes).toBe(120);
    expect(summary.actual_minutes_logged).toBe(55);
    expect(summary.tasks_completed).toBe(1);
    expect(summary.study_sessions_completed).toBe(1);
    expect(summary.study_sessions_missed).toBe(1);
    expect(summary.study_topics_completed).toBe(1);
  });
});
