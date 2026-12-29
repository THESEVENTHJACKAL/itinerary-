import { describe, expect, it } from 'vitest';
import { validateProposal } from './validator';
import type { PlanningContext } from './context';
import type { ScheduleProposal } from '@/lib/validation/schemas';

const baseContext: PlanningContext = {
  horizonFrom: '2026-12-28T00:00:00.000Z',
  horizonTo: '2026-12-29T00:00:00.000Z',
  prefs: {
    timezone: 'UTC',
    wake_time: '08:00',
    sleep_time: '20:00',
    plan_weekends: true,
    default_buffer_minutes: 0,
    break_duration_minutes: 10,
  },
  activities: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'Team standup',
      category: 'work',
      start_at: '2026-12-28T09:00:00.000Z',
      end_at: '2026-12-28T10:00:00.000Z',
      timezone: 'UTC',
      is_fixed: true,
      allow_overlap: false,
      priority: 'high',
      status: 'planned',
      prep_buffer_minutes: 0,
      source: 'manual',
      version: 1,
      original_start_at: '2026-12-28T09:00:00.000Z',
      is_recurring_instance: false,
    },
  ],
  tasks: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Finish report',
      estimated_duration_minutes: 60,
      deadline_at: '2026-12-28T17:00:00.000Z',
      earliest_start_at: null,
      latest_end_at: null,
      priority: 'urgent',
      status: 'todo',
      category: 'work',
    },
  ],
  freeBusy: {
    free_slots: [
      { start_at: '2026-12-28T08:00:00.000Z', end_at: '2026-12-28T09:00:00.000Z', duration_minutes: 60 },
      { start_at: '2026-12-28T10:00:00.000Z', end_at: '2026-12-28T20:00:00.000Z', duration_minutes: 600 },
    ],
    busy_blocks: [
      { start_at: '2026-12-28T09:00:00.000Z', end_at: '2026-12-28T10:00:00.000Z', duration_minutes: 60 },
    ],
    total_free_minutes: 660,
    total_busy_minutes: 60,
  },
  contextVersions: {},
};

describe('proposal validator', () => {
  it('approves a conflict-free proposal respecting all constraints', () => {
    const proposal: ScheduleProposal = {
      status: 'proposal',
      summary: 'Scheduled Finish report right after your standup.',
      clarification_question: null,
      items: [
        {
          action: 'create_activity',
          task_id: '22222222-2222-4222-8222-222222222222',
          study_topic_id: null,
          title: 'Finish report',
          category: 'work',
          start_at: '2026-12-28T10:00:00.000Z',
          end_at: '2026-12-28T11:00:00.000Z',
          priority: 'urgent',
          prep_buffer_minutes: 0,
          reason: 'First open slot after fixed meeting.',
          changes_existing: false,
        },
      ],
      unscheduled: [],
      assumptions: [],
      conflicts_noted: [],
    };

    const report = validateProposal(proposal, baseContext, { requireAllTasksAccounted: true });
    expect(report.valid).toBe(true);
    expect(report.hard_violation_count).toBe(0);
    expect(report.warning_count).toBe(0);
  });

  it('blocks moving fixed commitments without explicit override', () => {
    const proposal: ScheduleProposal = {
      status: 'proposal',
      summary: 'Moving standup.',
      clarification_question: null,
      items: [
        {
          action: 'move_activity',
          activity_id: '11111111-1111-4111-8111-111111111111',
          new_start_at: '2026-12-28T11:00:00.000Z',
          new_end_at: '2026-12-28T12:00:00.000Z',
          reason: 'Made room',
          changes_existing: true,
          requires_fixed_override: false,
        },
      ],
      unscheduled: [],
      assumptions: [],
      conflicts_noted: [],
    };

    const report = validateProposal(proposal, baseContext);
    expect(report.valid).toBe(false);
    expect(report.violations.some((v) => v.code === 'FIXED_ACTIVITY_PROTECTED')).toBe(true);
  });

  it('detects internal overlap and silently dropped tasks', () => {
    const proposal: ScheduleProposal = {
      status: 'proposal',
      summary: 'Two overlapping blocks.',
      clarification_question: null,
      items: [
        {
          action: 'create_activity',
          task_id: null,
          study_topic_id: null,
          title: 'Block A',
          category: 'work',
          start_at: '2026-12-28T11:00:00.000Z',
          end_at: '2026-12-28T12:00:00.000Z',
          priority: 'medium',
          prep_buffer_minutes: 0,
          reason: 'Test',
          changes_existing: false,
        },
        {
          action: 'create_activity',
          task_id: null,
          study_topic_id: null,
          title: 'Block B',
          category: 'work',
          start_at: '2026-12-28T11:30:00.000Z',
          end_at: '2026-12-28T12:30:00.000Z',
          priority: 'medium',
          prep_buffer_minutes: 0,
          reason: 'Test',
          changes_existing: false,
        },
      ],
      unscheduled: [],
      assumptions: [],
      conflicts_noted: [],
    };

    const report = validateProposal(proposal, baseContext, { requireAllTasksAccounted: true });
    expect(report.valid).toBe(false);
    expect(report.violations.some((v) => v.code === 'INTERNAL_OVERLAP')).toBe(true);
    expect(report.violations.some((v) => v.code === 'UNACCOUNTED_TASK')).toBe(true);
  });
});
