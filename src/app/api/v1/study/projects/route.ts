import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { CreateStudyProjectSchema } from '@/lib/study/schemas';

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from('study_projects')
    .select('*, study_documents(id, processing_status), study_topics(id, status)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to list study projects.');
  return apiOk({ projects: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = CreateStudyProjectSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid study project payload.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('study_projects')
      .insert({ ...parsed.data, user_id: user.id, status: 'active' })
      .select('*')
      .single();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to create study project.');
    return apiOk({ project: data }, 201);
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error creating study project.');
  }
}
