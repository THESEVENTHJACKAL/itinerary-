import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { processExtractDocumentJob } from '@/lib/study/processor';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  const { data: doc, error } = await supabase
    .from('study_documents')
    .select('id, processing_status')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) return apiError(500, 'INTERNAL_ERROR', 'Failed to load document.');
  if (!doc) return apiError(404, 'NOT_FOUND', 'Study document not found.');

  await supabase
    .from('study_documents')
    .update({ processing_status: 'uploaded' })
    .eq('id', id)
    .eq('user_id', user.id);

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    await admin.from('background_jobs').insert({
      user_id: user.id,
      job_type: 'extract_document',
      payload: { document_id: id, user_id: user.id },
      status: 'queued',
    });

    // Fire-and-forget best-effort inline processing for snappy local UX
    void processExtractDocumentJob(id, user.id).catch(() => {
      // Worker retry endpoint handles failures recorded on the document row
    });
  }

  return apiOk({ document_id: id, status: 'uploaded' }, 202);
}
