import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { apiError } from './response';

export async function checkIdempotency(
  request: Request,
  userId: string,
  rawBody: unknown,
): Promise<{
  replayResponse?: Response;
  save?: (statusCode: number, body: unknown) => Promise<void>;
}> {
  const key = request.headers.get('Idempotency-Key')?.trim();
  if (!key || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {};
  }

  const requestHash = createHash('sha256')
    .update(JSON.stringify(rawBody ?? null))
    .digest('hex');
  const url = new URL(request.url);
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from('idempotency_keys')
    .select('request_hash, response_code, response_body, expires_at')
    .eq('user_id', userId)
    .eq('key', key)
    .maybeSingle();

  if (existing && new Date(existing.expires_at).getTime() > Date.now()) {
    if (existing.request_hash !== requestHash) {
      return {
        replayResponse: apiError(
          422 as unknown as number,
          'VALIDATION_ERROR',
          'Idempotency-Key was already used with a different request payload.',
        ),
      };
    }
    if (existing.response_code !== null && existing.response_body !== null) {
      return {
        replayResponse: NextResponse.json(existing.response_body, {
          status: existing.response_code,
          headers: { 'X-Idempotent-Replay': 'true' },
        }),
      };
    }
  }

  return {
    save: async (statusCode: number, body: unknown) => {
      await admin.from('idempotency_keys').upsert(
        {
          user_id: userId,
          key,
          method: request.method,
          path: url.pathname,
          request_hash: requestHash,
          response_code: statusCode,
          response_body: body,
          expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
        },
        { onConflict: 'user_id,key' },
      );
    },
  };
}
