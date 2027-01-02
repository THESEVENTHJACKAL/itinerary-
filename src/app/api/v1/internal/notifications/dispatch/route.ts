import { timingSafeEqual } from 'crypto';
import { apiError, apiOk } from '@/lib/api/response';
import { createAdminClient } from '@/lib/supabase/admin';

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get('Authorization') ?? '';
  if (!secret || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7);
  const a = Buffer.from(secret);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * 1-minute reminder dispatch sweep (Technical PRD §10.2).
 * Cancels reminders for already-completed/skipped activities and marks due
 * in-app reminders as `sent` (triggering Supabase Realtime delivery).
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return apiError(401, 'UNAUTHORIZED', 'Invalid cron authorization.');
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return apiError(500, 'INTERNAL_ERROR', 'Service role key not configured.');
  }

  const admin = createAdminClient();
  const { data: due } = await admin
    .from('notifications')
    .select('id, user_id, activity_id, task_id, channel')
    .eq('status', 'pending')
    .lte('scheduled_for', new Date().toISOString())
    .order('scheduled_for', { ascending: true })
    .limit(200);

  let sent = 0;
  let cancelled = 0;

  for (const row of due ?? []) {
    if (row.activity_id) {
      const { data: act } = await admin
        .from('activities')
        .select('status')
        .eq('id', row.activity_id)
        .maybeSingle();

      if (!act || act.status === 'completed' || act.status === 'skipped' || act.status === 'rescheduled') {
        await admin.from('notifications').update({ status: 'cancelled' }).eq('id', row.id);
        cancelled++;
        continue;
      }
    }

    if (row.channel === 'in_app' || row.channel === 'browser') {
      await admin
        .from('notifications')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .eq('id', row.id);
      sent++;
    }
  }

  return apiOk({ checked: due?.length ?? 0, sent, cancelled });
}
