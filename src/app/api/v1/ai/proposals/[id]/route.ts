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
    .from('ai_plan_proposals')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load proposal.');
  if (!data) return apiError(404, 'NOT_FOUND', 'Proposal not found.');
  return apiOk({ proposal: data });
}
