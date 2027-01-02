import { z } from 'zod';
import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { createAdminClient } from '@/lib/supabase/admin';

const DeleteAccountSchema = z.object({
  confirmation: z.literal('DELETE MY ACCOUNT'),
});

/**
 * Storage-first cascading account deletion (Technical PRD §5.5).
 * Deletes private Storage objects BEFORE calling auth.admin.deleteUser()
 * because Postgres ON DELETE CASCADE does not remove Storage blobs.
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  try {
    const body: unknown = await request.json();
    const parsed = DeleteAccountSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        400,
        'VALIDATION_ERROR',
        'Type "DELETE MY ACCOUNT" exactly to confirm account deletion.',
      );
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return apiError(500, 'INTERNAL_ERROR', 'Server configuration incomplete for account deletion.');
    }

    const admin = createAdminClient();

    // 1. Delete all study documents & avatar objects belonging to this user
    const [{ data: docs }, { data: profile }] = await Promise.all([
      admin.from('study_documents').select('storage_path').eq('user_id', user.id),
      admin.from('profiles').select('avatar_storage_path').eq('id', user.id).maybeSingle(),
    ]);

    if (docs && docs.length > 0) {
      await admin.storage
        .from('study-documents')
        .remove(docs.map((d) => d.storage_path as string));
    }
    if (profile?.avatar_storage_path) {
      await admin.storage.from('profile-images').remove([profile.avatar_storage_path as string]);
    }

    // 2. Delete auth user (cascades all public.* rows)
    const { error: deleteErr } = await admin.auth.admin.deleteUser(user.id);
    if (deleteErr) {
      return apiError(500, 'INTERNAL_ERROR', 'Failed to delete user account.');
    }

    // 3. Record anonymized audit event (no PII / user_id)
    await admin.from('audit_events').insert({
      user_id: null,
      event_type: 'account_deleted',
      entity_type: 'profile',
    });

    await supabase.auth.signOut().catch(() => {});
    return apiOk({ deleted: true });
  } catch {
    return apiError(500, 'INTERNAL_ERROR', 'Unexpected error deleting account.');
  }
}
