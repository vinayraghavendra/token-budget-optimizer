#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { TokenBudgetOptimizer } from '../optimizer';
import type { Message, ModelId } from '../types';

const program = new Command();

function printReport(report: Awaited<ReturnType<TokenBudgetOptimizer['optimize']>>) {
  console.log('\n' + chalk.bold('━━━ Token Budget Optimizer Report ━━━') + '\n');

  // Per-pass breakdown
  console.log(chalk.dim('Optimization passes:'));
  for (const pass of report.passes) {
    const saved = pass.tokensBefore - pass.tokensAfter;
    const pct = pass.tokensBefore > 0
      ? ((saved / pass.tokensBefore) * 100).toFixed(1)
      : '0.0';
    const indicator = saved > 0 ? chalk.green(`-${saved} tokens (${pct}%)`) : chalk.dim('no change');
    console.log(
      `  ${chalk.cyan('›')} ${pass.passName.padEnd(30)} ${indicator}`,
    );
  }

  console.log();

  // Summary table
  const rows = [
    ['Original tokens',    chalk.yellow(report.originalTokens.toLocaleString())],
    ['Optimized tokens',   chalk.green(report.optimizedTokens.toLocaleString())],
    ['Tokens saved',       chalk.greenBright(`${report.savedTokens.toLocaleString()} (${report.savingsPercent.toFixed(1)}%)`)],
    ['Original cost',      chalk.yellow(`$${report.estimatedOriginalCost.toFixed(6)}`)],
    ['Optimized cost',     chalk.green(`$${report.estimatedOptimizedCost.toFixed(6)}`)],
    ['Cost savings',       chalk.greenBright(`$${report.estimatedSavings.toFixed(6)}`)],
    ['Model',              chalk.dim(report.model)],
  ];

  for (const [label, value] of rows) {
    console.log(`  ${label.padEnd(20)} ${value}`);
  }

  console.log('\n' + chalk.bold('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━') + '\n');
}

program
  .name('tbo')
  .description('Token Budget Optimizer – optimize LLM prompts and report savings')
  .version('1.0.0');

program
  .command('optimize <input-file>')
  .description('Optimize a JSON messages file and report savings')
  .option('-m, --model <model>', 'Model ID', 'gpt-4o-mini')
  .option('-b, --budget <tokens>', 'Target token budget', '4000')
  .option('-n, --preserve-n <n>', 'Recent messages to preserve verbatim', '4')
  .option('-o, --output <file>', 'Write optimized messages to file')
  .option('-k, --api-key <key>', 'OpenAI key for abstractive summarization')
  .option('-v, --verbose', 'Verbose output')
  .action(async (inputFile, opts) => {
    const filePath = path.resolve(inputFile);

    if (!fs.existsSync(filePath)) {
      console.error(chalk.red(`File not found: ${filePath}`));
      process.exit(1);
    }

    let messages: Message[];
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      messages = Array.isArray(parsed) ? parsed : parsed.messages;
    } catch {
      console.error(chalk.red('Could not parse input file. Expected JSON array of messages.'));
      process.exit(1);
    }

    const optimizer = new TokenBudgetOptimizer({
      model: opts.model as ModelId,
      targetBudget: parseInt(opts.budget, 10),
      preserveRecentN: parseInt(opts.preserveN, 10),
      openaiApiKey: opts.apiKey,
      verbose: opts.verbose,
    });

    console.log(chalk.dim(`Optimizing ${messages.length} messages for ${chalk.white(opts.model)}...`));

    const report = await optimizer.optimize(messages);
    printReport(report);

    if (opts.output) {
      const outPath = path.resolve(opts.output);
      fs.writeFileSync(outPath, JSON.stringify(report.optimizedMessages, null, 2));
      console.log(chalk.green(`✓ Optimized messages written to ${outPath}`));
    }
  });

program
  .command('demo')
  .description('Run optimizer on a built-in demo conversation')
  .action(async () => {
    const demoMessages: Message[] = [
      {
        role: 'system',
        content: `## Role
You are a helpful expert AI assistant. You are knowledgeable and experienced.
Always make sure to be polite. Please be sure to respond clearly.
Always ensure that you never produce harmful content.
Always make sure to be helpful. You should always be concise.

## Rules
- You should always respond in English.
- Always make sure to be accurate.
- It is important to never hallucinate.
- Be sure to cite sources when possible.
- Always ensure that you respond helpfully.`,
      },
      {
        role: 'user',
        content: '   Hi! Can you help me understand how transformers work?   ',
      },
      {
        role: 'assistant',
        content: 'Certainly! Of course! I would be happy to help! Great question! Transformers are a neural network architecture introduced in the paper "Attention is All You Need" (2017). They use self-attention mechanisms to process sequences in parallel rather than sequentially.',
      },
      {
        role: 'user',
        content: 'Can you help me understand how transformers work? I want to know about the attention mechanism specifically.',
      },
      {
        role: 'assistant',
        content: 'As an AI language model, I can certainly explain the attention mechanism! The self-attention mechanism allows each token to attend to all other tokens in the sequence. It computes Query, Key, and Value matrices from the input embeddings.',
      },
      {
        role: 'user',
        content: 'What about multi-head attention?',
      },
    ];

    const optimizer = new TokenBudgetOptimizer({
      model: 'gpt-4o-mini',
      targetBudget: 800,
      summarizeThreshold: 0.5,
    });

    const report = await optimizer.optimize(demoMessages);
    printReport(report);

    console.log(chalk.bold('Optimized messages:'));
    for (const msg of report.optimizedMessages) {
      console.log(chalk.dim(`\n[${msg.role}]`));
      console.log(msg.content);
    }
  });

program.parse();
