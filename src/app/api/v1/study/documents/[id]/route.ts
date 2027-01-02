import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { createAdminClient } from '@/lib/supabase/admin';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data: doc } = await supabase
    .from('study_documents')
    .select('id, storage_path')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!doc) return apiError(404, 'NOT_FOUND', 'Study document not found.');

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    await admin.storage.from('study-documents').remove([doc.storage_path as string]);
  }

  const { error } = await supabase
    .from('study_documents')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to delete document.');
  return apiOk({ deleted: true });
}
