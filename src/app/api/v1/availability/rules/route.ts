import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { PutAvailabilityRulesSchema } from '@/lib/validation/schemas';

export async function PUT(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = PutAvailabilityRulesSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid availability rules payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { error: delErr } = await supabase
      .from('availability_rules')
      .delete()
      .eq('user_id', user.id);

    if (delErr) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to replace availability rules.');
    }

    if (parsed.data.rules.length === 0) {
      return apiOk({ rules: [] });
    }

    const { data, error } = await supabase
      .from('availability_rules')
      .insert(parsed.data.rules.map((r) => ({ ...r, user_id: user.id })))
      .select('*');

    if (error) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to save availability rules.');
    }

    return apiOk({ rules: data ?? [] });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error saving availability rules.');
  }
}
