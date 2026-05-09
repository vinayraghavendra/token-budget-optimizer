import { get_encoding, Tiktoken } from '@dqbd/tiktoken';
import type { Message, ModelId } from '../types';

// Pricing per 1M tokens (input) as of early 2025
const MODEL_PRICING: Record<ModelId, { input: number; output: number }> = {
  'gpt-4o':                       { input: 5.0,   output: 15.0  },
  'gpt-4o-mini':                  { input: 0.15,  output: 0.6   },
  'gpt-4-turbo':                  { input: 10.0,  output: 30.0  },
  'gpt-3.5-turbo':                { input: 0.5,   output: 1.5   },
  'claude-3-5-sonnet-20241022':   { input: 3.0,   output: 15.0  },
  'claude-3-haiku-20240307':      { input: 0.25,  output: 1.25  },
};

export function countTokens(text: string): number {
  let enc: Tiktoken | null = null;
  try {
    enc = get_encoding('cl100k_base'); // works for GPT-4 and Claude approximation
    return enc.encode(text).length;
  } finally {
    enc?.free();
  }
}

export function countMessageTokens(messages: Message[]): number {
  // Each message has ~4 tokens of overhead (role + formatting)
  const overhead = messages.length * 4;
  const content = messages.reduce((sum, m) => sum + countTokens(m.content), 0);
  return overhead + content;
}

export function estimateCost(tokens: number, model: ModelId): number {
  const pricing = MODEL_PRICING[model] ?? { input: 1.0, output: 3.0 };
  return (tokens / 1_000_000) * pricing.input;
}

export function getModelPricing(model: ModelId) {
  return MODEL_PRICING[model] ?? { input: 1.0, output: 3.0 };
}
