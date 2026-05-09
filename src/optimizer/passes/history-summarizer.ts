import type { Message } from '../../types';
import { countMessageTokens } from '../counter';

/**
 * Pass 2 – History Summarizer
 *
 * When conversation history is long:
 * 1. Preserve the system prompt and last N messages verbatim.
 * 2. Replace the middle chunk with a condensed summary.
 *
 * Two modes:
 *  - extractive (default, no API call): keeps first sentence of each turn
 *  - abstractive (requires openaiApiKey): calls GPT-4o-mini to write a summary
 */

function extractiveSummary(messages: Message[]): string {
  const lines = messages.map((m) => {
    const firstSentence = m.content.split(/(?<=[.!?])\s+/)[0] ?? m.content;
    const snippet = firstSentence.length > 120
      ? firstSentence.slice(0, 117) + '...'
      : firstSentence;
    return `[${m.role}]: ${snippet}`;
  });
  return `[CONVERSATION SUMMARY]\n${lines.join('\n')}\n[END SUMMARY]`;
}

async function abstractiveSummary(
  messages: Message[],
  apiKey: string,
): Promise<string> {
  const { OpenAI } = await import('openai');
  const client = new OpenAI({ apiKey });

  const transcript = messages
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n\n');

  const res = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    max_tokens: 300,
    messages: [
      {
        role: 'system',
        content:
          'Summarize the following conversation in ≤150 words. Preserve key facts, decisions, and open questions. Use bullet points.',
      },
      { role: 'user', content: transcript },
    ],
  });

  const summary = res.choices[0]?.message?.content ?? extractiveSummary(messages);
  return `[CONVERSATION SUMMARY]\n${summary}\n[END SUMMARY]`;
}

export async function historySummarizerPass(
  messages: Message[],
  preserveRecentN: number,
  tokenBudget: number,
  summarizeThreshold: number,
  openaiApiKey?: string,
): Promise<Message[]> {
  const totalTokens = countMessageTokens(messages);
  const threshold = tokenBudget * summarizeThreshold;

  if (totalTokens <= threshold) {
    return messages; // nothing to do
  }

  const systemMessages = messages.filter((m) => m.role === 'system');
  const nonSystem = messages.filter((m) => m.role !== 'system');

  if (nonSystem.length <= preserveRecentN) {
    return messages; // not enough history to summarize
  }

  const toSummarize = nonSystem.slice(0, nonSystem.length - preserveRecentN);
  const toPreserve = nonSystem.slice(nonSystem.length - preserveRecentN);

  const summaryText = openaiApiKey
    ? await abstractiveSummary(toSummarize, openaiApiKey)
    : extractiveSummary(toSummarize);

  const summaryMessage: Message = {
    role: 'user',
    content: summaryText,
  };

  return [...systemMessages, summaryMessage, ...toPreserve];
}
