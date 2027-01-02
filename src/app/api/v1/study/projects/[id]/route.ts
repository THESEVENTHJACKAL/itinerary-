import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { UpdateStudyProjectSchema } from '@/lib/study/schemas';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const [projectRes, docsRes, topicsRes, sessionsRes, resourcesRes] = await Promise.all([
    supabase
      .from('study_projects')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('study_documents')
      .select('*')
      .eq('study_project_id', id)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('study_topics')
      .select('*')
      .eq('study_project_id', id)
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('study_sessions')
      .select('*')
      .eq('study_project_id', id)
      .eq('user_id', user.id)
      .order('start_at', { ascending: true }),
    supabase
      .from('learning_resources')
      .select('*')
      .eq('study_project_id', id)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  if (projectRes.error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load study project.');
  if (!projectRes.data) return apiError(404, 'NOT_FOUND', 'Study project not found.');

  return apiOk({
    project: projectRes.data,
    documents: docsRes.data ?? [],
    topics: topicsRes.data ?? [],
    sessions: sessionsRes.data ?? [],
    resources: resourcesRes.data ?? [],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  try {
    const body: unknown = await request.json();
    const parsed = UpdateStudyProjectSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid study project update.', {
        issues: parsed.error.flatten(),
      });
    }

    const { data, error } = await supabase
      .from('study_projects')
      .update(parsed.data)
      .eq('id', id)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle();

    if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to update study project.');
    if (!data) return apiError(404, 'NOT_FOUND', 'Study project not found.');
    return apiOk({ project: data });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error updating study project.');
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  // Clean up private Storage objects before cascading DB row deletion
  const { data: docs } = await supabase
    .from('study_documents')
    .select('storage_path')
    .eq('study_project_id', id)
    .eq('user_id', user.id);

  if (docs && docs.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    await admin.storage
      .from('study-documents')
      .remove(docs.map((d) => d.storage_path as string));
  }

  const { error } = await supabase
    .from('study_projects')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete study project.');
  return apiOk({ deleted: true });
}
