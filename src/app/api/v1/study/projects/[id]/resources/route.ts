import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: projectId } = await context.params;

  const { data, error } = await supabase
    .from('learning_resources')
    .select('*')
    .eq('study_project_id', projectId)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list learning resources.');
  return apiOk({ resources: data ?? [] });
}
