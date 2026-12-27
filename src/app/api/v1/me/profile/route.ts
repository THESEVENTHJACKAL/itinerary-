import { apiError, apiOk } from '@/lib/api/response';
import { createClient } from '@/lib/supabase/server';
import { UpdateProfileSchema } from '@/lib/validation/schemas';

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return apiError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const body: unknown = await request.json();
    const parsed = UpdateProfileSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid profile update payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(parsed.data)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to update profile.');
    }

    return apiOk({ profile: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating profile.');
  }
}
