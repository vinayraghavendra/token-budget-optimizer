/**
 * examples/basic.ts
 *
 * Demonstrates the Token Budget Optimizer as a standalone library.
 * Run with: npx ts-node examples/basic.ts
 */

import { TokenBudgetOptimizer } from '../src/optimizer';
import type { Message } from '../src/types';

const messages: Message[] = [
  {
    role: 'system',
    content: `## Assistant Role
You are a helpful expert AI assistant. You are very knowledgeable and experienced.
Always make sure to be extremely polite in all your responses.
Please always ensure that you never produce harmful or offensive content of any kind.
Always make sure to be helpful to the user.
You should always be concise and clear.

## Content Rules  
- You should always respond only in English.
- Always make sure to be accurate and factual.
- It is important that you never hallucinate or make things up.
- Always make sure to cite your sources when possible.`,
  },
  {
    role: 'user',
    content: `   Hello!   Can you explain what microservices architecture is?   `,
  },
  {
    role: 'assistant',
    content:
      'Certainly! Of course! I would be absolutely happy to help with that! Great question! As an AI language model, I can explain microservices. Microservices architecture is a design pattern where an application is broken down into small, independent services that communicate over APIs.',
  },
  {
    role: 'user',
    content:
      'Can you explain what microservices architecture is? I want to understand it better.',
  },
  {
    role: 'assistant',
    content:
      'Microservices architecture breaks a monolithic app into small independent services. Each service owns its data, deploys independently, and communicates via REST or messaging queues like Kafka.',
  },
  {
    role: 'user',
    content: 'What are the trade-offs vs a monolith?',
  },
];

async function main() {
  const optimizer = new TokenBudgetOptimizer({
    model: 'gpt-4o-mini',
    targetBudget: 500,
    preserveRecentN: 2,
    summarizeThreshold: 0.5,
    verbose: true,
  });

  const report = await optimizer.optimize(messages);

  console.log('\n=== REPORT ===');
  console.log(`Original tokens  : ${report.originalTokens}`);
  console.log(`Optimized tokens : ${report.optimizedTokens}`);
  console.log(`Saved            : ${report.savedTokens} (${report.savingsPercent.toFixed(1)}%)`);
  console.log(`Cost before      : $${report.estimatedOriginalCost.toFixed(6)}`);
  console.log(`Cost after       : $${report.estimatedOptimizedCost.toFixed(6)}`);
  console.log(`Savings          : $${report.estimatedSavings.toFixed(6)}`);

  console.log('\n=== PASS BREAKDOWN ===');
  for (const pass of report.passes) {
    const saved = pass.tokensBefore - pass.tokensAfter;
    console.log(`${pass.passName}: -${saved} tokens`);
  }

  console.log('\n=== OPTIMIZED MESSAGES ===');
  for (const msg of report.optimizedMessages) {
    console.log(`\n[${msg.role.toUpperCase()}]`);
    console.log(msg.content);
  }
}

main().catch(console.error);
