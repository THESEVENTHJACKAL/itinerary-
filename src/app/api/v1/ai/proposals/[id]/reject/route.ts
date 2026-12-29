import { requireUser } from '@/lib/api/auth';
import { apiError, apiOk } from '@/lib/api/response';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { id } = await context.params;

  // Verify ownership first via RLS-scoped client
  const { data: existing, error: fetchErr } = await supabase
    .from('ai_plan_proposals')
    .select('id, status')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (fetchErr) return apiError(500, 'INTERNAL_ERROR', 'Failed to load proposal.');
  if (!existing) return apiError(404, 'NOT_FOUND', 'Proposal not found.');
  if (existing.status !== 'pending') {
    return apiError(409, 'VALIDATION_ERROR', 'Proposal has already been decided.');
  }

  // ai_plan_proposals updates are restricted from direct client RLS; use server role safely scoped by id+user_id
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return apiError(500, 'INTERNAL_ERROR', 'Server configuration incomplete for proposal rejection.');
  }

  const admin = createAdminClient();
  const { error: updErr } = await admin
    .from('ai_plan_proposals')
    .update({ status: 'rejected', decided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
    .eq('status', 'pending');

  if (updErr) return apiError(500, 'INTERNAL_ERROR', 'Failed to reject proposal.');

  await admin.from('audit_events').insert({
    user_id: user.id,
    event_type: 'proposal_rejected',
    entity_type: 'ai_plan_proposal',
    entity_id: id,
  });

  return apiOk({ proposal_id: id, status: 'rejected' });
}
