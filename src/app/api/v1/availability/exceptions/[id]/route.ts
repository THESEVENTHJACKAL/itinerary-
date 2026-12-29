import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { error } = await supabase
    .from('availability_exceptions')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete exception.');
  return apiOk({ deleted: true });
}
