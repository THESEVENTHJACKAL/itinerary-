import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { UpdatePreferencesSchema } from '@/lib/validation/schemas';

export async function PATCH(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = UpdatePreferencesSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid preferences payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { complete_onboarding, ...prefsFields } = parsed.data;
    const { data, error } = await supabase
      .from('user_preferences')
      .update(prefsFields)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to update preferences.');
    }

    if (complete_onboarding) {
      await supabase
        .from('profiles')
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq('id', user.id);
    }

    return apiOk({ preferences: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating preferences.');
  }
}
