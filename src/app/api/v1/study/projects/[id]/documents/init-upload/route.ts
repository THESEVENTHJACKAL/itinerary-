import { randomUUID } from 'crypto';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { InitDocumentUploadSchema } from '@/lib/study/schemas';
import {
  extensionForMime,
  getStudyLimits,
  isAllowedMimeType,
  sanitizeFileName,
} from '@/lib/study/validate-file';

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
    const parsed = InitDocumentUploadSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid upload request.', {
        issues: parsed.error.flatten(),
      });
    }

    const { mime_type, file_size_bytes } = parsed.data;
    const ext = extensionForMime(mime_type);
    if (!isAllowedMimeType(mime_type) || !ext) {
      return apiError(400, 'UNSUPPORTED_FILE', 'Only PDF, DOCX, and TXT files are supported.');
    }

    const limits = getStudyLimits();
    if (file_size_bytes > limits.maxDocSizeBytes) {
      return apiError(
        400,
        'QUOTA_EXCEEDED',
        `File exceeds maximum allowed size (${Math.round(limits.maxDocSizeBytes / (1024 * 1024))} MB).`,
      );
    }

    const { data: project } = await supabase
      .from('study_projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!project) return apiError(404, 'NOT_FOUND', 'Study project not found.');

    const { data: existingDocs } = await supabase
      .from('study_documents')
      .select('file_size_bytes')
      .eq('study_project_id', projectId)
      .eq('user_id', user.id);

    const docCount = existingDocs?.length ?? 0;
    const usedBytes = (existingDocs ?? []).reduce(
      (sum, d) => sum + Number(d.file_size_bytes ?? 0),
      0,
    );

    if (docCount >= limits.maxDocsPerProject) {
      return apiError(
        400,
        'QUOTA_EXCEEDED',
        `Project document limit reached (${limits.maxDocsPerProject} files).`,
      );
    }
    if (usedBytes + file_size_bytes > limits.maxProjectStorageBytes) {
      return apiError(400, 'QUOTA_EXCEEDED', 'Project storage quota exceeded.');
    }

    const docId = randomUUID();
    const storagePath = `${user.id}/${projectId}/${docId}.${ext}`;
    const safeName = sanitizeFileName(parsed.data.file_name);

    const { data: signed, error: signErr } = await supabase.storage
      .from('study-documents')
      .createSignedUploadUrl(storagePath);

    if (signErr || !signed) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to issue upload URL.');
    }

    const { data: doc, error: insertErr } = await supabase
      .from('study_documents')
      .insert({
        id: docId,
        user_id: user.id,
        study_project_id: projectId,
        file_name: safeName,
        storage_path: storagePath,
        mime_type,
        file_size_bytes,
        processing_status: 'pending_upload',
      })
      .select('*')
      .single();

    if (insertErr) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to register study document.');
    }

    return apiOk(
      {
        document: doc,
        upload_url: signed.signedUrl,
        token: signed.token,
        path: storagePath,
      },
      201,
    );
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error initializing upload.');
  }
}
