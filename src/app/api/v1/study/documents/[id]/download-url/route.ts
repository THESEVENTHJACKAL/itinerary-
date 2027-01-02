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

  const { data: doc } = await supabase
    .from('study_documents')
    .select('storage_path, file_name')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!doc) return apiError(404, 'NOT_FOUND', 'Study document not found.');

  // Short-lived 5-minute signed URL with attachment disposition (Technical PRD §5.2)
  const { data: signed, error } = await supabase.storage
    .from('study-documents')
    .createSignedUrl(doc.storage_path as string, 300, {
      download: doc.file_name as string,
    });

  if (error || !signed) {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to generate download URL.');
  }

  return apiOk({ download_url: signed.signedUrl, expires_in_seconds: 300 });
}
