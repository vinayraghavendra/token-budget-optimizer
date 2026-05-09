/**
 * compressors.js
 *
 * Pure-function compression strategies.
 * Each function takes a string and returns a compressed string.
 * They are intentionally lossless or near-lossless — no semantic meaning
 * should be dropped, only redundant tokens.
 *
 * Plugged into the Strategy registry in optimizer.js.
 */

// ─── 1. Whitespace normalisation ──────────────────────────────────────────────

/**
 * Collapses runs of whitespace, trims lines, removes blank-line clusters.
 * Typically saves 2–8% on real prompts.
 */
export function stripRedundantWhitespace(text) {
  return text
    .replace(/\r\n/g, "\n")           // CRLF → LF
    .replace(/[ \t]+/g, " ")           // collapse inline whitespace
    .replace(/\n{3,}/g, "\n\n")        // max 2 consecutive blank lines
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .trim();
}

// ─── 2. Filler phrase removal ─────────────────────────────────────────────────

const FILLER_PATTERNS = [
  // Preamble hedges
  /^(please\s+)?(can\s+you\s+|could\s+you\s+|would\s+you\s+mind\s+)?/i,
  // Certainty hedges in body text
  /\b(it is worth noting that|it should be noted that|needless to say,?|as (previously|already) mentioned,?)\s*/gi,
  // Redundant affirmations
  /\b(basically|essentially|obviously|clearly|certainly|absolutely|definitely)\s+/gi,
  // Trailing politeness
  /\s*(thank you|thanks|please and thank you|cheers)[.!]?\s*$/i,
];

/**
 * Strips common filler phrases that add tokens without adding meaning.
 * Saves 1–5% depending on conversational verbosity.
 */
export function trimFillerPhrases(text) {
  let out = text;
  for (const pattern of FILLER_PATTERNS) {
    out = out.replace(pattern, " ");
  }
  return out.replace(/\s{2,}/g, " ").trim();
}

// ─── 3. Context deduplication ─────────────────────────────────────────────────

/**
 * Removes duplicate sentences within a single message.
 * Useful when users paste the same instructions multiple times or
 * context windows are assembled programmatically.
 *
 * Uses normalised fingerprint comparison (lowercase + stripped punctuation).
 */
export function deduplicateContext(text) {
  const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) ?? [text];
  const seen = new Set();
  const unique = [];

  for (const sentence of sentences) {
    const fingerprint = sentence
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (fingerprint.length < 10) {
      // Keep very short fragments (punctuation, single words) unconditionally
      unique.push(sentence);
      continue;
    }

    if (!seen.has(fingerprint)) {
      seen.add(fingerprint);
      unique.push(sentence);
    }
  }

  return unique.join("").trim();
}

// ─── 4. System prompt compression ────────────────────────────────────────────

/**
 * Applies aggressive compression rules specifically for system prompts,
 * which tend to be template-heavy and full of XML/markdown boilerplate.
 *
 * Strategies:
 *  - Strips XML comments (<!-- ... -->)
 *  - Collapses repeated instruction patterns
 *  - Removes verbose connector phrases between bullet points
 *  - Applies whitespace normalisation
 */
export function compressSystemPrompt(text) {
  let out = text;

  // Remove XML / HTML comments
  out = out.replace(/<!--[\s\S]*?-->/g, "");

  // Collapse "You are a ... You should ... You must ..." repetition clusters
  out = out.replace(
    /(You (are|should|must|will|can|cannot)[^.]+\.\s*){3,}/gi,
    (match) => {
      // Keep first occurrence, drop duplicates
      const sentences = match.match(/[^.]+\./g) ?? [];
      const unique = [...new Set(sentences.map((s) => s.trim()))];
      return unique.join(" ") + " ";
    }
  );

  // Strip verbose connector phrases common in templated system prompts
  out = out.replace(
    /\b(With that in mind,?|Having said that,?|In light of the above,?|As a result,?)\s*/gi,
    ""
  );

  // Apply base whitespace compression
  return stripRedundantWhitespace(out);
}

// ─── 5. Utility: diff two strings for reporting ───────────────────────────────

/**
 * Returns a simple character-level diff summary.
 * Used in the CLI dashboard to show what was removed.
 *
 * @param {string} before
 * @param {string} after
 * @returns {{ removedChars: number, removedPercent: number }}
 */
export function diffSummary(before, after) {
  const removedChars = before.length - after.length;
  return {
    removedChars,
    removedPercent: Number(((removedChars / before.length) * 100).toFixed(1)),
  };
}
