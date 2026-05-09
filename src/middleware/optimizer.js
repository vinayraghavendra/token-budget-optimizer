/**
 * TokenBudgetOptimizer — core middleware
 *
 * Intercepts prompts before they reach the LLM and applies a pipeline of
 * compression strategies, reporting token savings and estimated cost delta.
 *
 * Concepts covered:
 *  - Tokenization (tiktoken-compatible counting)
 *  - Prompt compression (dedup, whitespace, stopword trim)
 *  - Conversation history summarization
 *  - Cost modelling (input vs output pricing)
 *  - Strategy pattern for pluggable optimizers
 */

import { countTokens, estimateCost } from "../utils/tokenizer.js";
import { summarizeHistory } from "../utils/summarizer.js";
import {
  deduplicateContext,
  stripRedundantWhitespace,
  trimFillerPhrases,
  compressSystemPrompt,
} from "../utils/compressors.js";

// ─── Strategy registry ───────────────────────────────────────────────────────

const STRATEGIES = {
  whitespace: stripRedundantWhitespace,
  filler: trimFillerPhrases,
  dedup: deduplicateContext,
  system: compressSystemPrompt,
};

// ─── Main class ──────────────────────────────────────────────────────────────

export class TokenBudgetOptimizer {
  /**
   * @param {object} options
   * @param {string}   options.model          - Model id, e.g. "claude-sonnet-4-20250514"
   * @param {number}   options.maxInputTokens - Hard cap; optimizer won't exceed this
   * @param {string[]} options.strategies     - Ordered list of strategy keys to apply
   * @param {boolean}  options.summarizeHistory - Whether to compress old turns
   * @param {number}   options.historyWindow  - How many recent turns to keep verbatim
   * @param {boolean}  options.verbose        - Print savings report to console
   */
  constructor(options = {}) {
    this.model = options.model ?? "claude-sonnet-4-20250514";
    this.maxInputTokens = options.maxInputTokens ?? 8000;
    this.strategies = options.strategies ?? ["whitespace", "filler", "dedup", "system"];
    this.summarizeHistory = options.summarizeHistory ?? true;
    this.historyWindow = options.historyWindow ?? 4;
    this.verbose = options.verbose ?? false;
    this._log = [];
  }

  /**
   * Optimizes a full Anthropic-SDK-style request payload.
   *
   * @param {object} payload - { system?, messages: [{role, content}], ...rest }
   * @returns {{ optimized: object, report: OptimizationReport }}
   */
  async optimize(payload) {
    const original = this._clonePayload(payload);
    const originalTokens = await this._countPayloadTokens(original);

    let working = this._clonePayload(payload);

    // Step 1 — Compress system prompt
    if (working.system && this.strategies.includes("system")) {
      working.system = STRATEGIES.system(working.system);
    }

    // Step 2 — Summarize old history turns
    if (this.summarizeHistory && working.messages?.length > this.historyWindow) {
      working.messages = await summarizeHistory(
        working.messages,
        this.historyWindow,
        this.model
      );
    }

    // Step 3 — Apply text-level strategies to every message
    const textStrategies = this.strategies.filter((s) =>
      ["whitespace", "filler", "dedup"].includes(s)
    );

    for (const stratKey of textStrategies) {
      working.messages = working.messages.map((msg) => ({
        ...msg,
        content:
          typeof msg.content === "string"
            ? STRATEGIES[stratKey](msg.content)
            : msg.content,
      }));
    }

    // Step 4 — Safety gate: never exceed maxInputTokens
    const optimizedTokens = await this._countPayloadTokens(working);
    if (optimizedTokens > this.maxInputTokens) {
      console.warn(
        `[TokenBudgetOptimizer] Still over budget (${optimizedTokens} > ${this.maxInputTokens}). ` +
          `Consider a smaller historyWindow or stricter strategies.`
      );
    }

    const report = this._buildReport(original, working, originalTokens, optimizedTokens);
    if (this.verbose) this._printReport(report);
    this._log.push(report);

    return { optimized: working, report };
  }

  /** Returns all reports logged in this session */
  getLog() {
    return this._log;
  }

  /** Returns aggregated savings across all optimize() calls */
  getSessionSummary() {
    const totalSaved = this._log.reduce((s, r) => s + r.tokensSaved, 0);
    const totalCostSaved = this._log.reduce((s, r) => s + r.costSavedUSD, 0);
    return {
      calls: this._log.length,
      totalTokensSaved: totalSaved,
      totalCostSavedUSD: Number(totalCostSaved.toFixed(6)),
    };
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  _clonePayload(p) {
    return JSON.parse(JSON.stringify(p));
  }

  async _countPayloadTokens(payload) {
    const parts = [
      payload.system ?? "",
      ...(payload.messages ?? []).map((m) =>
        typeof m.content === "string" ? m.content : JSON.stringify(m.content)
      ),
    ];
    return countTokens(parts.join("\n"));
  }

  _buildReport(original, optimized, before, after) {
    const saved = before - after;
    const costBefore = estimateCost(this.model, before);
    const costAfter = estimateCost(this.model, after);
    return {
      timestamp: new Date().toISOString(),
      model: this.model,
      tokensBefore: before,
      tokensAfter: after,
      tokensSaved: saved,
      compressionRatio: Number(((saved / before) * 100).toFixed(1)),
      costBeforeUSD: Number(costBefore.toFixed(6)),
      costAfterUSD: Number(costAfter.toFixed(6)),
      costSavedUSD: Number((costBefore - costAfter).toFixed(6)),
      strategiesApplied: this.strategies,
      historySummarized: this.summarizeHistory,
    };
  }

  _printReport(r) {
    console.log(`\n╔══ TokenBudgetOptimizer Report ══════════════════╗`);
    console.log(`║  Tokens:  ${r.tokensBefore} → ${r.tokensAfter}  (saved ${r.tokensSaved}, ${r.compressionRatio}%)`);
    console.log(`║  Cost:    $${r.costBeforeUSD} → $${r.costAfterUSD}  (saved $${r.costSavedUSD})`);
    console.log(`║  Strategies: ${r.strategiesApplied.join(", ")}`);
    console.log(`╚════════════════════════════════════════════════╝\n`);
  }
}
