import { z } from 'zod';
import { runAIPlanningProposal } from '@/lib/ai/orchestrate';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

const RescheduleSchema = z.object({
  conversation_id: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(1).max(1000),
  days_ahead: z.number().int().min(1).max(14).default(3),
  allow_fixed_moves: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = RescheduleSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid reschedule request.', {
        issues: parsed.error.flatten(),
      });
    }

    const start = Date.now();
    const end = start + parsed.data.days_ahead * 86_400_000;

    const outcome = await runAIPlanningProposal({
      supabase,
      userId: user.id,
      conversationId: parsed.data.conversation_id,
      proposalType: 'reschedule',
      requestText: `Reorganize my flexible schedule to recover from: ${parsed.data.reason}`,
      windowStartMs: start,
      windowEndMs: end,
      allowFixedMoves: parsed.data.allow_fixed_moves,
    });

    if (!outcome.ok) {
      return apiError(outcome.status, outcome.code, outcome.message);
    }

    return apiOk(outcome.result);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error proposing reschedule.');
  }
}
