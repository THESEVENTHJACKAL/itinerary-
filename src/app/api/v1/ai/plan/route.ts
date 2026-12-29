import { z } from 'zod';
import { runAIPlanningProposal } from '@/lib/ai/orchestrate';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

const PlanRequestSchema = z.object({
  conversation_id: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(2000),
  horizon: z.enum(['day', 'week']).default('day'),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  allow_fixed_moves: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = PlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid AI planning request.', {
        issues: parsed.error.flatten(),
      });
    }

    const baseDate = parsed.data.target_date
      ? new Date(`${parsed.data.target_date}T00:00:00.000Z`)
      : new Date();
    const start = new Date(
      Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()),
    );
    const days = parsed.data.horizon === 'week' ? 7 : 1;
    const end = new Date(start.getTime() + days * 86_400_000);

    const outcome = await runAIPlanningProposal({
      supabase,
      userId: user.id,
      conversationId: parsed.data.conversation_id,
      proposalType: parsed.data.horizon === 'week' ? 'weekly_plan' : 'daily_plan',
      requestText: parsed.data.message,
      windowStartMs: start.getTime(),
      windowEndMs: end.getTime(),
      allowFixedMoves: parsed.data.allow_fixed_moves,
    });

    if (!outcome.ok) {
      return apiError(outcome.status, outcome.code, outcome.message);
    }

    return apiOk(outcome.result);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error running AI planner.');
  }
}
