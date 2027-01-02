import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { CreateStudyTopicSchema } from '@/lib/study/schemas';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: projectId } = await context.params;

  const { data, error } = await supabase
    .from('study_topics')
    .select('*')
    .eq('study_project_id', projectId)
    .eq('user_id', user.id)
    .order('sort_order', { ascending: true });

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list study topics.');
  return apiOk({ topics: data ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id: projectId } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = CreateStudyTopicSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid study topic payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('study_topics')
      .insert({
        ...parsed.data,
        user_id: user.id,
        study_project_id: projectId,
        is_user_confirmed: true,
        status: 'not_started',
      })
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to create study topic.');
    return apiOk({ topic: data }, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating study topic.');
  }
}
