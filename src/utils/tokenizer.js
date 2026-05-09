/**
 * tokenizer.js
 *
 * Lightweight token counting + cost estimation.
 *
 * Uses the "words × 1.33" heuristic when the real tiktoken WASM isn't
 * available (e.g. browser / CI). Swap `countTokens` with the real
 * @dqbd/tiktoken or tiktoken-node for production accuracy.
 *
 * Cost table is sourced from Anthropic pricing (May 2025).
 * Extend PRICING_TABLE with any model you need.
 */

// ─── Pricing table (USD per 1M input tokens) ─────────────────────────────────

const PRICING_TABLE = {
  // Claude 4.x
  "claude-opus-4-20250514":    { input: 15.0,  output: 75.0  },
  "claude-sonnet-4-20250514":  { input: 3.0,   output: 15.0  },
  // Claude 3.x (fallback)
  "claude-3-5-sonnet-20241022":{ input: 3.0,   output: 15.0  },
  "claude-3-haiku-20240307":   { input: 0.25,  output: 1.25  },
  // GPT (for cross-model comparison experiments)
  "gpt-4o":                    { input: 5.0,   output: 15.0  },
  "gpt-4o-mini":               { input: 0.15,  output: 0.60  },
};

const DEFAULT_MODEL = "claude-sonnet-4-20250514";

// ─── Token counting ───────────────────────────────────────────────────────────

/**
 * Count tokens in a string.
 * In prod: replace with tiktoken for exact counts.
 *
 * @param {string} text
 * @returns {number}
 */
export function countTokens(text) {
  if (!text || typeof text !== "string") return 0;
  // Heuristic: ~0.75 words per token  →  tokens ≈ words / 0.75 ≈ words × 1.33
  const wordCount = text.trim().split(/\s+/).length;
  return Math.ceil(wordCount * 1.33);
}

/**
 * Count tokens across an array of message objects.
 * Includes a 4-token overhead per message (Anthropic spec).
 *
 * @param {Array<{role: string, content: string}>} messages
 * @returns {number}
 */
export function countMessageTokens(messages) {
  return messages.reduce((total, msg) => {
    const contentStr =
      typeof msg.content === "string"
        ? msg.content
        : JSON.stringify(msg.content);
    return total + countTokens(contentStr) + 4; // role overhead
  }, 0);
}

// ─── Cost estimation ──────────────────────────────────────────────────────────

/**
 * Estimate USD cost for a given number of input tokens.
 *
 * @param {string} model
 * @param {number} inputTokens
 * @param {number} [outputTokens=0]
 * @returns {number} USD
 */
export function estimateCost(model, inputTokens, outputTokens = 0) {
  const pricing = PRICING_TABLE[model] ?? PRICING_TABLE[DEFAULT_MODEL];
  const inputCost  = (inputTokens  / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return inputCost + outputCost;
}

/**
 * Return a breakdown object useful for dashboards.
 *
 * @param {string} model
 * @param {number} inputTokens
 * @param {number} [outputTokens=0]
 * @returns {object}
 */
export function getCostBreakdown(model, inputTokens, outputTokens = 0) {
  const pricing = PRICING_TABLE[model] ?? PRICING_TABLE[DEFAULT_MODEL];
  return {
    model,
    inputTokens,
    outputTokens,
    inputCostUSD:  Number(((inputTokens  / 1_000_000) * pricing.input ).toFixed(6)),
    outputCostUSD: Number(((outputTokens / 1_000_000) * pricing.output).toFixed(6)),
    totalCostUSD:  Number(estimateCost(model, inputTokens, outputTokens).toFixed(6)),
    pricePerMInputTokens: pricing.input,
  };
}

/**
 * List all models in the pricing table.
 * @returns {string[]}
 */
export function listSupportedModels() {
  return Object.keys(PRICING_TABLE);
}
