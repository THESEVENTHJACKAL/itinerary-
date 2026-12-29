import { createAdminClient } from '@/lib/supabase/admin';
import type { AIUsage } from './types';

/**
 * Logs non-PII AI token/latency metrics (Technical PRD §8.5).
 * Never stores raw prompts, task contents, or uploaded document bodies.
 */
export async function logAIUsage(input: {
  userId: string;
  operation: 'itinerary_plan' | 'slot_suggestion' | 'reschedule' | 'topic_extract' | 'study_plan' | 'resource_gen';
  provider: string;
  model: string;
  usage: AIUsage;
  latencyMs: number;
  succeeded: boolean;
  errorCode?: string;
}): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const admin = createAdminClient();
    await admin.from('ai_usage_logs').insert({
      user_id: input.userId,
      operation: input.operation,
      provider: input.provider,
      model: input.model,
      input_tokens: input.usage.inputTokens,
      output_tokens: input.usage.outputTokens,
      latency_ms: input.latencyMs,
      succeeded: input.succeeded,
      error_code: input.errorCode ?? null,
    });
  } catch {
    // Telemetry must never break user planning flow
  }
}

/**
 * Simple DB-backed hourly/daily quota check using ai_usage_logs.
 */
export async function checkAIRateLimit(userId: string): Promise<{ allowed: boolean; message?: string }> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { allowed: true };

  const hourlyLimit = Number(process.env.AI_QUOTA_HOURLY ?? 20);
  const dailyLimit = Number(process.env.AI_QUOTA_DAILY ?? 60);
  const admin = createAdminClient();

  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const oneDayAgo = new Date(Date.now() - 86_400_000).toISOString();

  const [hourRes, dayRes] = await Promise.all([
    admin
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', oneHourAgo),
    admin
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', oneDayAgo),
  ]);

  if ((hourRes.count ?? 0) >= hourlyLimit) {
    return { allowed: false, message: 'Hourly AI planning limit reached. Please try again shortly.' };
  }
  if ((dayRes.count ?? 0) >= dailyLimit) {
    return { allowed: false, message: 'Daily AI planning limit reached. Manual planning remains available.' };
  }

  return { allowed: true };
}
