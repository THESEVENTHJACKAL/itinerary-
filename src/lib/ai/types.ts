import type { z } from 'zod';

export type ModelTier = 'fast' | 'reasoning';

export interface AIUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface AIGenerateInput<T> {
  tier: ModelTier;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  schemaName: string;
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface AIGenerateResult<T> {
  data: T;
  provider: string;
  model: string;
  usage: AIUsage;
  latencyMs: number;
}

export interface AIProvider {
  readonly name: string;
  generateStructured<T>(input: AIGenerateInput<T>): Promise<AIGenerateResult<T>>;
}

export class AIUnavailableError extends Error {
  constructor(message: string, public readonly code: 'NOT_CONFIGURED' | 'TIMEOUT' | 'UPSTREAM_ERROR' | 'INVALID_OUTPUT' = 'UPSTREAM_ERROR') {
    super(message);
    this.name = 'AIUnavailableError';
  }
}
