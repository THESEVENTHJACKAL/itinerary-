import { AIUnavailableError, type AIGenerateInput, type AIGenerateResult, type AIProvider, type ModelTier } from './types';

function resolveModel(tier: ModelTier, providerName: string): string {
  if (tier === 'fast' && process.env.AI_MODEL_FAST) return process.env.AI_MODEL_FAST;
  if (tier === 'reasoning' && process.env.AI_MODEL_REASONING) return process.env.AI_MODEL_REASONING;

  if (providerName === 'openai') return tier === 'fast' ? 'gpt-4o-mini' : 'gpt-4o';
  if (providerName === 'anthropic') {
    return tier === 'fast' ? 'claude-3-5-haiku-latest' : 'claude-3-7-sonnet-latest';
  }
  return tier === 'fast' ? 'gemini-2.5-flash' : 'gemini-2.5-pro';
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AIUnavailableError('AI request timed out.', 'TIMEOUT');
    }
    throw new AIUnavailableError('Unable to reach AI provider.', 'UPSTREAM_ERROR');
  } finally {
    clearTimeout(timer);
  }
}

class GeminiProvider implements AIProvider {
  readonly name = 'gemini';

  constructor(private readonly apiKey: string) {}

  async generateStructured<T>(input: AIGenerateInput<T>): Promise<AIGenerateResult<T>> {
    const model = resolveModel(input.tier, this.name);
    const start = Date.now();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: input.userPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: input.temperature ?? 0.2,
            maxOutputTokens: input.maxOutputTokens ?? 2048,
          },
        }),
      },
      input.timeoutMs ?? 25_000,
    );

    if (!res.ok) {
      throw new AIUnavailableError(`Gemini returned HTTP ${res.status}.`, 'UPSTREAM_ERROR');
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new AIUnavailableError('Gemini returned an empty response.', 'INVALID_OUTPUT');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonText(rawText));
    } catch {
      throw new AIUnavailableError('AI output was not valid JSON.', 'INVALID_OUTPUT');
    }

    const validated = input.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AIUnavailableError('AI output did not match expected schema.', 'INVALID_OUTPUT');
    }

    return {
      data: validated.data,
      provider: this.name,
      model,
      usage: {
        inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      },
      latencyMs: Date.now() - start,
    };
  }
}

class OpenAIProvider implements AIProvider {
  readonly name = 'openai';

  constructor(private readonly apiKey: string) {}

  async generateStructured<T>(input: AIGenerateInput<T>): Promise<AIGenerateResult<T>> {
    const model = resolveModel(input.tier, this.name);
    const start = Date.now();

    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: input.temperature ?? 0.2,
          max_tokens: input.maxOutputTokens ?? 2048,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: input.userPrompt },
          ],
        }),
      },
      input.timeoutMs ?? 25_000,
    );

    if (!res.ok) {
      throw new AIUnavailableError(`OpenAI returned HTTP ${res.status}.`, 'UPSTREAM_ERROR');
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const rawText = json.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new AIUnavailableError('OpenAI returned an empty response.', 'INVALID_OUTPUT');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonText(rawText));
    } catch {
      throw new AIUnavailableError('AI output was not valid JSON.', 'INVALID_OUTPUT');
    }

    const validated = input.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AIUnavailableError('AI output did not match expected schema.', 'INVALID_OUTPUT');
    }

    return {
      data: validated.data,
      provider: this.name,
      model,
      usage: {
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
      },
      latencyMs: Date.now() - start,
    };
  }
}

class AnthropicProvider implements AIProvider {
  readonly name = 'anthropic';

  constructor(private readonly apiKey: string) {}

  async generateStructured<T>(input: AIGenerateInput<T>): Promise<AIGenerateResult<T>> {
    const model = resolveModel(input.tier, this.name);
    const start = Date.now();

    const res = await fetchWithTimeout(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: input.maxOutputTokens ?? 2048,
          temperature: input.temperature ?? 0.2,
          system: input.systemPrompt,
          messages: [{ role: 'user', content: input.userPrompt }],
        }),
      },
      input.timeoutMs ?? 25_000,
    );

    if (!res.ok) {
      throw new AIUnavailableError(`Anthropic returned HTTP ${res.status}.`, 'UPSTREAM_ERROR');
    }

    const json = (await res.json()) as {
      content?: { type?: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const rawText = json.content?.find((c) => c.type === 'text')?.text;
    if (!rawText) {
      throw new AIUnavailableError('Anthropic returned an empty response.', 'INVALID_OUTPUT');
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonText(rawText));
    } catch {
      throw new AIUnavailableError('AI output was not valid JSON.', 'INVALID_OUTPUT');
    }

    const validated = input.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AIUnavailableError('AI output did not match expected schema.', 'INVALID_OUTPUT');
    }

    return {
      data: validated.data,
      provider: this.name,
      model,
      usage: {
        inputTokens: json.usage?.input_tokens ?? 0,
        outputTokens: json.usage?.output_tokens ?? 0,
      },
      latencyMs: Date.now() - start,
    };
  }
}

export function getAIProvider(): AIProvider {
  const apiKey = process.env.AI_API_KEY?.trim();
  const providerName = (process.env.AI_PROVIDER ?? 'gemini').trim().toLowerCase();

  if (!apiKey) {
    throw new AIUnavailableError(
      'AI assistant is not configured yet. Add AI_API_KEY to your environment to enable planning suggestions.',
      'NOT_CONFIGURED',
    );
  }

  switch (providerName) {
    case 'openai':
      return new OpenAIProvider(apiKey);
    case 'anthropic':
      return new AnthropicProvider(apiKey);
    case 'gemini':
    default:
      return new GeminiProvider(apiKey);
  }
}
