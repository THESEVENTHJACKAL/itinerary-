import { z } from 'zod';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

const ApproveSchema = z.object({
  approved_indices: z.array(z.number().int().min(0)).optional(),
  allow_fixed_moves: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  try {
    const body: unknown = await request.json().catch(() => ({}));
    const parsed = ApproveSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid approval payload.');
    }

    const { data, error } = await supabase.rpc('apply_ai_proposal', {
      p_proposal_id: id,
      p_user_id: user.id,
      p_approved_indices: parsed.data.approved_indices ?? null,
      p_allow_fixed_moves: parsed.data.allow_fixed_moves,
    });

    if (error) {
      const msg = error.message || '';
      if (msg.includes('NOT_FOUND')) {
        return apiError(404, 'NOT_FOUND', 'Proposal not found.');
      }
      if (msg.includes('VERSION_CONFLICT')) {
        return apiError(
          409,
          'VERSION_CONFLICT',
          'Your schedule changed after this proposal was generated. Please ask for a fresh proposal.',
        );
      }
      if (msg.includes('FIXED_ACTIVITY_PROTECTED')) {
        return apiError(
          409,
          'SCHEDULE_CONFLICT',
          'This proposal tries to move a fixed commitment without confirmation.',
        );
      }
      if (msg.includes('PROPOSAL_NOT_PENDING') || msg.includes('PROPOSAL_EXPIRED')) {
        return apiError(409, 'VALIDATION_ERROR', 'This proposal is no longer pending.');
      }
      return apiError(500, 'INTERNAL_ERROR', 'Failed to apply proposal.');
    }

    return apiOk({ result: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error approving proposal.');
  }
}
