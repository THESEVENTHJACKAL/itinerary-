import { timingSafeEqual } from 'crypto';
import { apiError, apiOk } from '@/lib/api/response';
import { processExtractDocumentJob } from '@/lib/study/processor';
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

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return apiError(401, 'UNAUTHORIZED', 'Invalid worker authorization.');
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return apiError(500, 'INTERNAL_ERROR', 'Service role key not configured.');
  }

  const admin = createAdminClient();
  const { data: queuedJobs } = await admin
    .from('background_jobs')
    .select('*')
    .eq('status', 'queued')
    .lte('run_after', new Date().toISOString())
    .order('run_after', { ascending: true })
    .limit(5);

  let processed = 0;
  let failed = 0;

  for (const job of queuedJobs ?? []) {
    await admin
      .from('background_jobs')
      .update({
        status: 'running',
        locked_at: new Date().toISOString(),
        locked_by: 'next-worker',
        attempts: (job.attempts as number) + 1,
      })
      .eq('id', job.id)
      .eq('status', 'queued');

    try {
      if (job.job_type === 'extract_document') {
        const payload = job.payload as { document_id: string; user_id: string };
        await processExtractDocumentJob(payload.document_id, payload.user_id);
      }

      await admin
        .from('background_jobs')
        .update({ status: 'succeeded', completed_at: new Date().toISOString() })
        .eq('id', job.id);
      processed++;
    } catch (err) {
      const nextAttempts = (job.attempts as number) + 1;
      const exhausted = nextAttempts >= ((job.max_attempts as number) || 3);
      await admin
        .from('background_jobs')
        .update({
          status: exhausted ? 'dead_letter' : 'queued',
          run_after: new Date(Date.now() + nextAttempts * 60_000).toISOString(),
          last_error: err instanceof Error ? err.message : 'Job failed',
        })
        .eq('id', job.id);
      failed++;
    }
  }

  return apiOk({ processed, failed });
}
