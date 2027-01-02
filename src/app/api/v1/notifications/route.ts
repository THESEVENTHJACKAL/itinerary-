import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get('unreadOnly') === 'true';

  let query = supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .in('status', ['sent', 'read'])
    .order('scheduled_for', { ascending: false })
    .limit(50);

  if (unreadOnly) {
    query = query.is('read_at', null);
  }

  const { data, error } = await query;
  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list notifications.');

  const rows = data ?? [];
  const unreadCount = rows.filter((n) => !n.read_at).length;

  return apiOk({ notifications: rows, unread_count: unreadCount });
}
