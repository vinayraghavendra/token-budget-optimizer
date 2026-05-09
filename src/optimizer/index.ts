import type { Message, ModelId, OptimizerConfig, OptimizationReport, PassResult } from '../types';
import { countMessageTokens, estimateCost } from './counter';
import { whitespacePass } from './passes/whitespace';
import { historySummarizerPass } from './passes/history-summarizer';
import { dedupPass } from './passes/dedup';
import { instructionTrimPass } from './passes/instruction-trim';

export class TokenBudgetOptimizer {
  private config: Required<Omit<OptimizerConfig, 'openaiApiKey'>> & {
    openaiApiKey?: string;
  };

  constructor(config: OptimizerConfig) {
    this.config = {
      model: config.model,
      targetBudget: config.targetBudget ?? 4000,
      preserveRecentN: config.preserveRecentN ?? 4,
      summarizeThreshold: config.summarizeThreshold ?? 0.7,
      openaiApiKey: config.openaiApiKey,
      verbose: config.verbose ?? false,
    };
  }

  async optimize(messages: Message[]): Promise<OptimizationReport> {
    const originalTokens = countMessageTokens(messages);
    const passes: PassResult[] = [];
    let current = messages;

    // ── Pass 1: Whitespace & filler ───────────────────────────────────
    const afterWhitespace = whitespacePass(current);
    passes.push({
      passName: 'Whitespace & Filler Removal',
      tokensBefore: countMessageTokens(current),
      tokensAfter: countMessageTokens(afterWhitespace),
      messages: afterWhitespace,
    });
    current = afterWhitespace;

    // ── Pass 2: History summarization ─────────────────────────────────
    const afterSummarize = await historySummarizerPass(
      current,
      this.config.preserveRecentN,
      this.config.targetBudget,
      this.config.summarizeThreshold,
      this.config.openaiApiKey,
    );
    passes.push({
      passName: 'History Summarization',
      tokensBefore: countMessageTokens(current),
      tokensAfter: countMessageTokens(afterSummarize),
      messages: afterSummarize,
    });
    current = afterSummarize;

    // ── Pass 3: Semantic deduplication ────────────────────────────────
    const afterDedup = dedupPass(current);
    passes.push({
      passName: 'Semantic Deduplication',
      tokensBefore: countMessageTokens(current),
      tokensAfter: countMessageTokens(afterDedup),
      messages: afterDedup,
    });
    current = afterDedup;

    // ── Pass 4: Instruction trimming ──────────────────────────────────
    const afterTrim = instructionTrimPass(current);
    passes.push({
      passName: 'Instruction Trim',
      tokensBefore: countMessageTokens(current),
      tokensAfter: countMessageTokens(afterTrim),
      messages: afterTrim,
    });
    current = afterTrim;

    // ── Build report ──────────────────────────────────────────────────
    const optimizedTokens = countMessageTokens(current);
    const savedTokens = originalTokens - optimizedTokens;
    const savingsPercent = originalTokens > 0
      ? (savedTokens / originalTokens) * 100
      : 0;

    return {
      originalTokens,
      optimizedTokens,
      savedTokens,
      savingsPercent,
      estimatedOriginalCost: estimateCost(originalTokens, this.config.model),
      estimatedOptimizedCost: estimateCost(optimizedTokens, this.config.model),
      estimatedSavings: estimateCost(savedTokens, this.config.model),
      model: this.config.model,
      passes,
      optimizedMessages: current,
    };
  }
}

export { type Message, type ModelId, type OptimizerConfig, type OptimizationReport };
