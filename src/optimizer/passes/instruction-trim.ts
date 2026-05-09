import type { Message } from '../../types';

/**
 * Pass 4 – System Prompt / Instruction Trimmer
 *
 * Many system prompts are written verbosely for human readability.
 * This pass:
 *  1. Collapses multi-line instructions into single lines
 *  2. Removes redundant constraint restatements
 *  3. Strips markdown headers inside system prompts (## Section headers add tokens)
 *  4. Deduplicates repeated rules
 *  5. Abbreviates common lengthy phrases
 */

const INSTRUCTION_ABBREVIATIONS: [RegExp, string][] = [
  [/you are an? (helpful|expert|knowledgeable|experienced|skilled)\s+/gi, 'you are a '],
  [/always (make sure to|ensure that|remember to)\s+/gi, 'always '],
  [/when (the user asks|asked|you receive a request),?\s*/gi, 'when asked, '],
  [/please (make sure|ensure|always)\s+/gi, ''],
  [/it is (important|essential|critical|crucial) (that |to )/gi, ''],
  [/under no circumstances (should you|must you|are you to)\s+/gi, 'never '],
  [/you should (always |never |not |)/gi, '$1'],
  [/in (your|all) (responses?|outputs?|answers?),?\s*/gi, ''],
  [/be (sure to |careful to |mindful to )/gi, ''],
];

function deduplicateLines(text: string): string {
  const lines = text.split('\n');
  const seen = new Set<string>();
  const result: string[] = [];

  for (const line of lines) {
    const normalized = line.trim().toLowerCase();
    if (normalized.length < 10 || !seen.has(normalized)) {
      result.push(line);
      if (normalized.length >= 10) seen.add(normalized);
    }
  }

  return result.join('\n');
}

export function instructionTrimPass(messages: Message[]): Message[] {
  return messages.map((msg) => {
    if (msg.role !== 'system') return msg;

    let content = msg.content;

    // Remove markdown section headers inside system prompts
    content = content.replace(/^#{1,3} .+$/gm, '');

    // Apply abbreviations
    for (const [pattern, replacement] of INSTRUCTION_ABBREVIATIONS) {
      content = content.replace(pattern, replacement);
    }

    // Deduplicate repeated lines/rules
    content = deduplicateLines(content);

    // Collapse multiple blank lines
    content = content.replace(/\n{3,}/g, '\n\n').trim();

    return { ...msg, content };
  });
}
