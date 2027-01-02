import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data, error } = await supabase
    .from('notifications')
    .update({ status: 'read', read_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .select('*')
    .maybeSingle();

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to mark notification read.');
  if (!data) return apiError(404, 'NOT_FOUND', 'Notification not found.');
  return apiOk({ notification: data });
}
