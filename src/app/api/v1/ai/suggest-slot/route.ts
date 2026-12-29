import { z } from 'zod';
import { runAIPlanningProposal } from '@/lib/ai/orchestrate';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

const SuggestSlotSchema = z.object({
  title: z.string().trim().min(1).max(200),
  duration_minutes: z.number().int().min(5).max(720),
  task_id: z.string().uuid().nullable().optional(),
  days_ahead: z.number().int().min(1).max(14).default(3),
  notes: z.string().max(400).optional(),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = SuggestSlotSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid slot suggestion request.', {
        issues: parsed.error.flatten(),
      });
    }

    const start = Date.now();
    const end = start + parsed.data.days_ahead * 86_400_000;
    const message = `Find the best available ${parsed.data.duration_minutes}-minute slot for "${parsed.data.title}"${parsed.data.task_id ? ` (task_id: ${parsed.data.task_id})` : ''}.${parsed.data.notes ? ` Preferences: ${parsed.data.notes}` : ''}`;

    const outcome = await runAIPlanningProposal({
      supabase,
      userId: user.id,
      proposalType: 'slot_suggestion',
      requestText: message,
      windowStartMs: start,
      windowEndMs: end,
      allowFixedMoves: false,
    });

    if (!outcome.ok) {
      return apiError(outcome.status, outcome.code, outcome.message);
    }

    return apiOk(outcome.result);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error suggesting time slot.');
  }
}
