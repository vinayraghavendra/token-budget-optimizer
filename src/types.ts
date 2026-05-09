export type ModelId =
  | 'gpt-4o'
  | 'gpt-4o-mini'
  | 'gpt-4-turbo'
  | 'gpt-3.5-turbo'
  | 'claude-3-5-sonnet-20241022'
  | 'claude-3-haiku-20240307';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OptimizerConfig {
  model: ModelId;
  /** Max tokens to target after optimization (default: 4000) */
  targetBudget?: number;
  /** How many recent messages to always preserve verbatim (default: 4) */
  preserveRecentN?: number;
  /** Summarize history when token count exceeds this ratio of targetBudget (default: 0.7) */
  summarizeThreshold?: number;
  /** OpenAI API key for summarization calls (optional – falls back to extractive) */
  openaiApiKey?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

export interface PassResult {
  passName: string;
  tokensBefore: number;
  tokensAfter: number;
  messages: Message[];
}

export interface OptimizationReport {
  originalTokens: number;
  optimizedTokens: number;
  savedTokens: number;
  savingsPercent: number;
  estimatedOriginalCost: number;
  estimatedOptimizedCost: number;
  estimatedSavings: number;
  model: ModelId;
  passes: PassResult[];
  optimizedMessages: Message[];
}
