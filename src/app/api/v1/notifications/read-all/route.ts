import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function POST() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { error } = await supabase
    .from('notifications')
    .update({ status: 'read', read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('status', 'sent')
    .is('read_at', null);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to mark notifications read.');
  return apiOk({ updated: true });
}
