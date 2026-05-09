import type { Message } from '../../types';

/**
 * Pass 1 – Whitespace & Redundancy Stripper
 *
 * Removes:
 *  - Multiple blank lines (collapsed to one)
 *  - Leading/trailing whitespace per line
 *  - Repeated punctuation (e.g. "!!!" → "!")
 *  - Common filler phrases that add tokens but zero meaning
 *  - Markdown boilerplate (e.g. "As an AI language model...")
 */

const FILLER_PATTERNS: [RegExp, string][] = [
  [/as an ai (language model|assistant),?\s*/gi, ''],
  [/certainly[,!]?\s+/gi, ''],
  [/of course[,!]?\s+/gi, ''],
  [/great question[,!]?\s+/gi, ''],
  [/i (would be happy|am happy|am glad) to (help|assist)[.!]?\s*/gi, ''],
  [/please (note|be aware) that\s+/gi, ''],
  [/it('s| is) (important|worth noting) (to note |that )?/gi, ''],
  [/\binline\s+/gi, ''],
];

const WHITESPACE_PATTERNS: [RegExp, string][] = [
  [/[ \t]+$/gm, ''],           // trailing spaces
  [/^[ \t]+/gm, ''],           // leading spaces
  [/\n{3,}/g, '\n\n'],         // 3+ blank lines → 1
  [/[ \t]{2,}/g, ' '],         // multiple spaces → one
  [/([!?.;,])\1+/g, '$1'],     // repeated punctuation
];

export function whitespacePass(messages: Message[]): Message[] {
  return messages.map((msg) => {
    let content = msg.content;

    for (const [pattern, replacement] of FILLER_PATTERNS) {
      content = content.replace(pattern, replacement);
    }

    for (const [pattern, replacement] of WHITESPACE_PATTERNS) {
      content = content.replace(pattern, replacement);
    }

    return { ...msg, content: content.trim() };
  });
}
