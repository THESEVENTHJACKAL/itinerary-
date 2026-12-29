import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { CreateAvailabilityExceptionSchema } from '@/lib/validation/schemas';

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = CreateAvailabilityExceptionSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid availability exception payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('availability_exceptions')
      .insert({ ...parsed.data, user_id: user.id })
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to create exception.');
    return apiOk({ exception: data }, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating exception.');
  }
}
