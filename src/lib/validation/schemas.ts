import { z } from 'zod';
import { isValidTimeZone } from '@/lib/utils';

export const TimeFormatSchema = z.enum(['12h', '24h']);
export const PrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export const ActivityCategorySchema = z.enum([
  'work',
  'study',
  'personal',
  'appointment',
  'errand',
  'health_fitness',
  'family_social',
  'rest',
  'other',
]);
export const ActivityStatusSchema = z.enum([
  'planned',
  'in_progress',
  'completed',
  'skipped',
  'rescheduled',
]);
export const TaskStatusSchema = z.enum([
  'todo',
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
]);

export const TimeHHMMSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected 24-hour HH:mm format');

export const TimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, 'Invalid IANA time zone');

export const UpdateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  timezone: TimeZoneSchema.optional(),
  time_format: TimeFormatSchema.optional(),
  preferred_language: z.string().trim().min(2).max(10).optional(),
});

export const UpdatePreferencesSchema = z.object({
  wake_time: TimeHHMMSchema.optional(),
  sleep_time: TimeHHMMSchema.optional(),
  week_start_day: z.number().int().min(0).max(6).optional(),
  plan_weekends: z.boolean().optional(),
  break_frequency_minutes: z.number().int().min(15).max(240).optional(),
  break_duration_minutes: z.number().int().min(0).max(60).optional(),
  default_buffer_minutes: z.number().int().min(0).max(60).optional(),
  ai_planning_style: z.enum(['balanced', 'focused', 'relaxed']).optional(),
  ai_auto_buffer: z.boolean().optional(),
  max_daily_scheduled_minutes: z.number().int().min(60).max(1200).optional(),
  complete_onboarding: z.boolean().optional(),
});

export const RecurrenceInputSchema = z.object({
  frequency: z.enum(['daily', 'weekly', 'monthly', 'custom']),
  interval: z.number().int().min(1).max(365).default(1),
  days_of_week: z.array(z.number().int().min(0).max(6)).max(7).nullable().optional(),
  ends_at: z.string().datetime({ offset: true }).nullable().optional(),
  occurrence_count: z.number().int().min(1).max(1000).nullable().optional(),
});

export const CreateActivitySchema = z
  .object({
    task_id: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(4000).nullable().optional(),
    category: ActivityCategorySchema.default('other'),
    start_at: z.string().datetime({ offset: true }),
    end_at: z.string().datetime({ offset: true }),
    is_fixed: z.boolean().default(false),
    allow_overlap: z.boolean().default(false),
    priority: PrioritySchema.default('medium'),
    location: z.string().max(280).nullable().optional(),
    prep_buffer_minutes: z.number().int().min(0).max(180).default(0),
    reminder_lead_minutes: z.number().int().min(0).max(10080).nullable().optional(),
    recurrence: RecurrenceInputSchema.nullable().optional(),
  })
  .refine((v) => new Date(v.end_at).getTime() > new Date(v.start_at).getTime(), {
    message: 'end_at must be after start_at',
    path: ['end_at'],
  });

export const UpdateActivitySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
  category: ActivityCategorySchema.optional(),
  start_at: z.string().datetime({ offset: true }).optional(),
  end_at: z.string().datetime({ offset: true }).optional(),
  is_fixed: z.boolean().optional(),
  allow_overlap: z.boolean().optional(),
  priority: PrioritySchema.optional(),
  status: ActivityStatusSchema.optional(),
  location: z.string().max(280).nullable().optional(),
  prep_buffer_minutes: z.number().int().min(0).max(180).optional(),
  reminder_lead_minutes: z.number().int().min(0).max(10080).nullable().optional(),
  expected_version: z.number().int().positive().optional(),
  scope: z.enum(['series', 'this_only']).default('series'),
  occurrence_start_at: z.string().datetime({ offset: true }).optional(),
});

export const CompleteActivitySchema = z.object({
  status: z.enum(['completed', 'skipped', 'planned']).default('completed'),
  actual_duration_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  occurrence_start_at: z.string().datetime({ offset: true }).optional(),
});

export const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(4000).nullable().optional(),
  estimated_duration_minutes: z.number().int().min(5).max(1440).default(30),
  deadline_at: z.string().datetime({ offset: true }).nullable().optional(),
  earliest_start_at: z.string().datetime({ offset: true }).nullable().optional(),
  latest_end_at: z.string().datetime({ offset: true }).nullable().optional(),
  priority: PrioritySchema.default('medium'),
  category: ActivityCategorySchema.default('other'),
  subtasks: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
});

export const UpdateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
  estimated_duration_minutes: z.number().int().min(5).max(1440).optional(),
  deadline_at: z.string().datetime({ offset: true }).nullable().optional(),
  earliest_start_at: z.string().datetime({ offset: true }).nullable().optional(),
  latest_end_at: z.string().datetime({ offset: true }).nullable().optional(),
  priority: PrioritySchema.optional(),
  status: TaskStatusSchema.optional(),
  category: ActivityCategorySchema.optional(),
  expected_version: z.number().int().positive().optional(),
});

export const CompleteTaskSchema = z.object({
  completed: z.boolean().default(true),
});

export const CreateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  sort_order: z.number().int().min(0).max(1000).optional(),
});

export const UpdateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  is_completed: z.boolean().optional(),
  sort_order: z.number().int().min(0).max(1000).optional(),
});

export const AvailabilityRuleInputSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    start_time: TimeHHMMSchema,
    end_time: TimeHHMMSchema,
    availability_type: z.enum(['available', 'unavailable']),
    label: z.string().trim().max(80).nullable().optional(),
    is_active: z.boolean().default(true),
  })
  .refine((v) => v.start_time !== v.end_time, {
    message: 'start_time and end_time cannot be equal',
    path: ['end_time'],
  });

export const PutAvailabilityRulesSchema = z.object({
  rules: z.array(AvailabilityRuleInputSchema).max(100),
});

export const CreateAvailabilityExceptionSchema = z
  .object({
    start_at: z.string().datetime({ offset: true }),
    end_at: z.string().datetime({ offset: true }),
    exception_type: z.enum(['available', 'unavailable']),
    note: z.string().trim().max(280).nullable().optional(),
  })
  .refine((v) => new Date(v.end_at).getTime() > new Date(v.start_at).getTime(), {
    message: 'end_at must be after start_at',
    path: ['end_at'],
  });

export const CheckConflictsSchema = z
  .object({
    start_at: z.string().datetime({ offset: true }),
    end_at: z.string().datetime({ offset: true }),
    allow_overlap: z.boolean().optional(),
    prep_buffer_minutes: z.number().int().min(0).max(180).optional(),
    exclude_activity_id: z.string().uuid().optional(),
    deadline_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((v) => new Date(v.end_at).getTime() > new Date(v.start_at).getTime(), {
    message: 'end_at must be after start_at',
    path: ['end_at'],
  });

export const ProposalActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_activity'),
    task_id: z.string().uuid().nullable(),
    study_topic_id: z.string().uuid().nullable(),
    title: z.string().min(1).max(200),
    category: ActivityCategorySchema,
    start_at: z.string().datetime({ offset: true }),
    end_at: z.string().datetime({ offset: true }),
    priority: PrioritySchema,
    prep_buffer_minutes: z.number().int().min(0).max(180).default(0),
    reason: z.string().min(1).max(400),
    changes_existing: z.literal(false),
  }),
  z.object({
    action: z.literal('move_activity'),
    activity_id: z.string().uuid(),
    new_start_at: z.string().datetime({ offset: true }),
    new_end_at: z.string().datetime({ offset: true }),
    reason: z.string().min(1).max(400),
    changes_existing: z.literal(true),
    requires_fixed_override: z.boolean().default(false),
  }),
]);

export const UnscheduledItemSchema = z.object({
  task_id: z.string().uuid().nullable(),
  study_topic_id: z.string().uuid().nullable(),
  title: z.string(),
  reason_code: z.enum([
    'INSUFFICIENT_FREE_TIME',
    'DEADLINE_PASSED',
    'OUTSIDE_WINDOW',
    'EXCEEDS_DAILY_CAP',
    'MISSING_DURATION',
  ]),
  explanation: z.string().max(400),
  suggested_alternative: z.string().max(400).optional(),
});

export const ScheduleProposalSchema = z.object({
  status: z.enum(['proposal', 'clarification_needed']),
  summary: z.string().max(800),
  clarification_question: z.string().max(400).nullable(),
  items: z.array(ProposalActionSchema),
  unscheduled: z.array(UnscheduledItemSchema),
  assumptions: z.array(z.string().max(300)),
  conflicts_noted: z.array(z.string().max(300)),
});

export type ScheduleProposal = z.infer<typeof ScheduleProposalSchema>;
