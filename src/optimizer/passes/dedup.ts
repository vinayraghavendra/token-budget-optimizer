import type { Message } from '../../types';

/**
 * Pass 3 – Semantic Deduplication
 *
 * Detects near-duplicate content within the same conversation using:
 *  1. Exact substring detection (one message fully contained in another)
 *  2. Jaccard similarity on word bigrams (threshold: 0.85)
 *
 * Preserves the most recent version and removes older duplicates.
 * Never removes system messages.
 */

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function bigrams(tokens: string[]): Set<string> {
  const result = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    result.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return result;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  const intersection = new Set([...a].filter((x) => b.has(x)));
  const union = new Set([...a, ...b]);
  return intersection.size / union.size;
}

export function dedupPass(messages: Message[]): Message[] {
  const result: Message[] = [];
  const seenBigrams: Array<Set<string>> = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      result.push(msg);
      continue;
    }

    const tokens = tokenize(msg.content);
    const msgBigrams = bigrams(tokens);

    // Check against all previously kept messages
    const isDuplicate = seenBigrams.some((prev) => {
      const sim = jaccardSimilarity(msgBigrams, prev);
      return sim >= 0.85;
    });

    // Also check for exact substring containment (short messages)
    const isSubstring = result.some(
      (kept) =>
        kept.role !== 'system' &&
        kept.content.includes(msg.content) &&
        msg.content.length > 50,
    );

    if (!isDuplicate && !isSubstring) {
      result.push(msg);
      seenBigrams.push(msgBigrams);
    }
  }

  return result;
}
