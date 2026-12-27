import { describe, expect, it } from 'vitest';
import {
  CreateActivitySchema,
  ScheduleProposalSchema,
  TimeZoneSchema,
} from './schemas';

describe('validation schemas', () => {
  it('accepts valid IANA timezones and rejects invalid ones', () => {
    expect(TimeZoneSchema.safeParse('UTC').success).toBe(true);
    expect(TimeZoneSchema.safeParse('Africa/Lagos').success).toBe(true);
    expect(TimeZoneSchema.safeParse('Mars/Olympus_Mons').success).toBe(false);
  });

  it('rejects activities where end_at is not after start_at', () => {
    const result = CreateActivitySchema.safeParse({
      title: 'Deep work',
      start_at: '2026-12-28T10:00:00Z',
      end_at: '2026-12-28T09:00:00Z',
    });
    expect(result.success).toBe(false);
  });

  it('validates structured AI schedule proposals', () => {
    const parsed = ScheduleProposalSchema.safeParse({
      status: 'proposal',
      summary: 'Scheduled your two priority tasks around your 10:00 meeting.',
      clarification_question: null,
      items: [
        {
          action: 'create_activity',
          task_id: null,
          study_topic_id: null,
          title: 'Write outline',
          category: 'work',
          start_at: '2026-12-28T11:00:00Z',
          end_at: '2026-12-28T12:00:00Z',
          priority: 'high',
          prep_buffer_minutes: 5,
          reason: 'Fits the first open 60-minute slot after your fixed meeting.',
          changes_existing: false,
        },
      ],
      unscheduled: [],
      assumptions: ['Used default 5-minute buffer between blocks.'],
      conflicts_noted: [],
    });

    expect(parsed.success).toBe(true);
  });
});
