import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data, error } = await supabase
    .from('ai_messages')
    .select('*, ai_plan_proposals(*)')
    .eq('conversation_id', id)
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load messages.');
  return apiOk({ messages: data ?? [] });
}
