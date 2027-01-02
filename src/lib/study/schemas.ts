import { z } from 'zod';
import { PrioritySchema } from '@/lib/validation/schemas';

export const ALLOWED_STUDY_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

export const LearningResourceTypeSchema = z.enum([
  'summary',
  'key_terms',
  'flashcards',
  'quiz',
  'practice_questions',
  'checklist',
]);

export type LearningResourceType = z.infer<typeof LearningResourceTypeSchema>;

export const CreateStudyProjectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  goal_description: z.string().trim().max(2000).nullable().optional(),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  preferred_session_minutes: z.number().int().min(15).max(240).default(60),
  available_days: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([1, 2, 3, 4, 5]),
  rest_days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  daily_study_cap_minutes: z.number().int().min(15).max(720).default(180),
});

export const UpdateStudyProjectSchema = CreateStudyProjectSchema.partial().extend({
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

export const InitDocumentUploadSchema = z.object({
  file_name: z.string().trim().min(1).max(255),
  mime_type: z.string().trim(),
  file_size_bytes: z.number().int().positive(),
});

export const CreateStudyTopicSchema = z.object({
  subject: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  estimated_duration_minutes: z.number().int().min(10).max(600).default(45),
  priority: PrioritySchema.default('medium'),
  confidence_level: z.number().int().min(1).max(5).nullable().optional(),
});

export const ConfirmTopicsSchema = z.object({
  topics: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string().trim().min(1).max(200),
        subject: z.string().trim().max(120).nullable().optional(),
        estimated_duration_minutes: z.number().int().min(10).max(600),
        priority: PrioritySchema,
        confidence_level: z.number().int().min(1).max(5).nullable().optional(),
        is_user_confirmed: z.boolean().default(true),
        sort_order: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .max(200),
  delete_ids: z.array(z.string().uuid()).max(100).optional(),
});

export const GenerateResourceSchema = z.object({
  resource_type: LearningResourceTypeSchema,
  study_topic_id: z.string().uuid().nullable().optional(),
});

export const UpdateStudySessionStatusSchema = z.object({
  status: z.enum(['planned', 'completed', 'missed', 'rescheduled']),
  actual_duration_minutes: z.number().int().min(0).max(1440).nullable().optional(),
});

export const ExtractedTopicsOutputSchema = z.object({
  topics: z.array(
    z.object({
      subject: z.string().max(120).nullable().default(null),
      title: z.string().min(1).max(200),
      description: z.string().max(1000).nullable().default(null),
      estimated_duration_minutes: z.number().int().min(15).max(360).default(45),
      priority: PrioritySchema.default('medium'),
      chunk_indices: z.array(z.number().int().min(0)).default([]),
    }),
  ),
});

export const GeneratedResourceOutputSchema = z.object({
  title: z.string().min(1).max(200),
  grounding_status: z.enum(['document_grounded', 'insufficient_source']),
  items: z.array(
    z.object({
      prompt: z.string().min(1).max(1000),
      answer: z.string().max(2000).optional(),
      options: z.array(z.string().max(400)).optional(),
      correct_index: z.number().int().min(0).optional(),
      chunk_index: z.number().int().min(0).nullable().default(null),
    }),
  ),
  notes: z.string().max(2000).optional(),
});
