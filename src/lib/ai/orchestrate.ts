import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { ScheduleProposalSchema, type ScheduleProposal } from '@/lib/validation/schemas';
import { buildPlanningContext } from './context';
import { buildPlanningUserPrompt, SYSTEM_PLANNING_PROMPT } from './prompts';
import { getAIProvider } from './provider';
import { AIUnavailableError } from './types';
import { checkAIRateLimit, logAIUsage } from './usage';
import { validateProposal, type ValidationReport } from './validator';

export interface RunProposalResult {
  conversation_id: string;
  proposal_id: string | null;
  proposal: ScheduleProposal;
  validation_report: ValidationReport;
  assistant_message: string;
}

export async function runAIPlanningProposal(input: {
  supabase: SupabaseClient;
  userId: string;
  conversationId?: string | null;
  proposalType: 'daily_plan' | 'weekly_plan' | 'reschedule' | 'slot_suggestion';
  requestText: string;
  windowStartMs: number;
  windowEndMs: number;
  allowFixedMoves?: boolean;
}): Promise<{ ok: true; result: RunProposalResult } | { ok: false; status: number; code: 'QUOTA_EXCEEDED' | 'AI_UNAVAILABLE' | 'INTERNAL_ERROR'; message: string }> {
  const rate = await checkAIRateLimit(input.userId);
  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: rate.message ?? 'AI planning limit reached.',
    };
  }

  let provider;
  try {
    provider = getAIProvider();
  } catch (err) {
    const msg = err instanceof AIUnavailableError ? err.message : 'AI service unavailable.';
    return { ok: false, status: 503, code: 'AI_UNAVAILABLE', message: msg };
  }

  const context = await buildPlanningContext(
    input.supabase,
    input.userId,
    input.windowStartMs,
    input.windowEndMs,
  );

  let conversationId = input.conversationId ?? null;
  if (!conversationId) {
    const { data: conv } = await input.supabase
      .from('ai_conversations')
      .insert({
        user_id: input.userId,
        title: input.requestText.slice(0, 80),
      })
      .select('id')
      .single();
    conversationId = (conv?.id as string | undefined) ?? null;
  }

  if (conversationId) {
    await input.supabase.from('ai_messages').insert({
      user_id: input.userId,
      conversation_id: conversationId,
      role: 'user',
      content: input.requestText,
    });
  }

  let proposal: ScheduleProposal;
  let report: ValidationReport;

  try {
    const firstCall = await provider.generateStructured({
      tier: input.proposalType === 'slot_suggestion' ? 'fast' : 'reasoning',
      systemPrompt: SYSTEM_PLANNING_PROMPT,
      userPrompt: buildPlanningUserPrompt({
        requestText: input.requestText,
        context,
        allowFixedMoves: input.allowFixedMoves,
      }),
      schema: ScheduleProposalSchema,
      schemaName: 'ScheduleProposal',
      maxOutputTokens: 2500,
    });

    await logAIUsage({
      userId: input.userId,
      operation:
        input.proposalType === 'slot_suggestion'
          ? 'slot_suggestion'
          : input.proposalType === 'reschedule'
            ? 'reschedule'
            : 'itinerary_plan',
      provider: firstCall.provider,
      model: firstCall.model,
      usage: firstCall.usage,
      latencyMs: firstCall.latencyMs,
      succeeded: true,
    });

    proposal = firstCall.data;
    report = validateProposal(proposal, context, {
      allowFixedMoves: input.allowFixedMoves,
      requireAllTasksAccounted:
        input.proposalType === 'daily_plan' || input.proposalType === 'weekly_plan',
    });

    // Single bounded repair pass when hard constraints fail (Technical PRD §7.4)
    if (!report.valid && proposal.status === 'proposal') {
      const hardViolations = report.violations.filter((v) => v.severity === 'hard');
      try {
        const repairCall = await provider.generateStructured({
          tier: 'reasoning',
          systemPrompt: SYSTEM_PLANNING_PROMPT,
          userPrompt: buildPlanningUserPrompt({
            requestText: input.requestText,
            context,
            allowFixedMoves: input.allowFixedMoves,
            repairViolations: hardViolations,
          }),
          schema: ScheduleProposalSchema,
          schemaName: 'ScheduleProposal',
          maxOutputTokens: 2500,
        });

        await logAIUsage({
          userId: input.userId,
          operation: 'itinerary_plan',
          provider: repairCall.provider,
          model: repairCall.model,
          usage: repairCall.usage,
          latencyMs: repairCall.latencyMs,
          succeeded: true,
        });

        proposal = repairCall.data;
        report = validateProposal(proposal, context, {
          allowFixedMoves: input.allowFixedMoves,
          requireAllTasksAccounted:
            input.proposalType === 'daily_plan' || input.proposalType === 'weekly_plan',
        });
      } catch {
        // Keep first proposal + its explicit validation report
      }
    }
  } catch (err) {
    const code = err instanceof AIUnavailableError ? err.code : 'UPSTREAM_ERROR';
    const message =
      err instanceof AIUnavailableError
        ? err.message
        : 'AI assistant is temporarily unavailable. Manual planning continues to work normally.';
    await logAIUsage({
      userId: input.userId,
      operation: 'itinerary_plan',
      provider: provider.name,
      model: 'unknown',
      usage: { inputTokens: 0, outputTokens: 0 },
      latencyMs: 0,
      succeeded: false,
      errorCode: code,
    });
    return { ok: false, status: 503, code: 'AI_UNAVAILABLE', message };
  }

  let proposalId: string | null = null;
  if (proposal.status === 'proposal' && proposal.items.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createAdminClient();
    const { data: savedProposal } = await admin
      .from('ai_plan_proposals')
      .insert({
        user_id: input.userId,
        conversation_id: conversationId,
        proposal_type: input.proposalType,
        proposal_data: proposal,
        validation_report: report,
        context_versions: context.contextVersions,
        status: 'pending',
      })
      .select('id')
      .single();
    proposalId = (savedProposal?.id as string | undefined) ?? null;
  }

  const assistantMessage =
    proposal.status === 'clarification_needed' && proposal.clarification_question
      ? `${proposal.summary}\n\n${proposal.clarification_question}`
      : proposal.summary;

  if (conversationId) {
    await input.supabase.from('ai_messages').insert({
      user_id: input.userId,
      conversation_id: conversationId,
      role: 'assistant',
      content: assistantMessage,
      proposal_id: proposalId,
    });
  }

  return {
    ok: true,
    result: {
      conversation_id: conversationId ?? '',
      proposal_id: proposalId,
      proposal,
      validation_report: report,
      assistant_message: assistantMessage,
    },
  };
}
