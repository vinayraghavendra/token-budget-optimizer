# Token Budget Optimizer

A Node.js middleware + CLI that intercepts LLM requests, applies 4 optimization passes, and reports token savings and cost reduction.

## Concepts Demonstrated
- Token counting with `tiktoken`
- Prompt compression (filler removal, whitespace, abbreviation)
- Conversation history summarization (extractive + abstractive)
- Semantic deduplication using Jaccard similarity on bigrams
- Cost modelling across multiple LLM providers
- Express middleware pattern
- CLI tooling with `commander`

## Installation

```bash
npm install
```

## Usage

### As a library

```typescript
import { TokenBudgetOptimizer } from './src/optimizer';

const optimizer = new TokenBudgetOptimizer({
  model: 'gpt-4o-mini',
  targetBudget: 4000,
  preserveRecentN: 4,
});

const report = await optimizer.optimize(messages);
console.log(`Saved ${report.savedTokens} tokens (${report.savingsPercent.toFixed(1)}%)`);

// Pass optimizedMessages to your LLM API
const response = await openai.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: report.optimizedMessages,
});
```

### As Express middleware

```typescript
import express from 'express';
import { tokenBudgetMiddleware } from './src/middleware/express';

const app = express();
app.use(express.json());
app.use(tokenBudgetMiddleware({ model: 'gpt-4o', targetBudget: 4000 }));

app.post('/chat', (req, res) => {
  // req.body.messages is now optimized
  // req.tokenOptimization has the full report
  console.log(req.tokenOptimization?.savingsPercent);
});
```

### CLI

```bash
# Run demo with built-in conversation
npx ts-node src/cli/index.ts demo

# Optimize a messages JSON file
npx ts-node src/cli/index.ts optimize examples/sample-messages.json --model gpt-4o-mini

# Save optimized output
npx ts-node src/cli/index.ts optimize examples/sample-messages.json -o optimized.json

# Use abstractive summarization (requires OpenAI key)
npx ts-node src/cli/index.ts optimize examples/sample-messages.json -k sk-...
```

## Optimization Passes

| Pass | What it does | Typical savings |
|------|-------------|-----------------|
| 1. Whitespace & Filler | Removes filler phrases, trailing spaces, repeated punctuation | 5–15% |
| 2. History Summarization | Compresses old conversation turns into a summary block | 20–60% |
| 3. Semantic Deduplication | Removes near-duplicate messages (Jaccard ≥ 0.85) | 5–20% |
| 4. Instruction Trim | Strips verbose system prompt patterns | 10–30% |

## Config Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `model` | `ModelId` | required | Target model (affects cost calculation) |
| `targetBudget` | `number` | `4000` | Max tokens to target after optimization |
| `preserveRecentN` | `number` | `4` | Recent messages always kept verbatim |
| `summarizeThreshold` | `number` | `0.7` | Trigger summarization at this % of budget |
| `openaiApiKey` | `string` | — | Enables abstractive (GPT) summarization |
| `verbose` | `boolean` | `false` | Enable verbose logging |

## Supported Models

| Model | Input $/1M tokens |
|-------|------------------|
| gpt-4o | $5.00 |
| gpt-4o-mini | $0.15 |
| gpt-4-turbo | $10.00 |
| gpt-3.5-turbo | $0.50 |
| claude-3-5-sonnet | $3.00 |
| claude-3-haiku | $0.25 |

## Extension Ideas
- [ ] Add streaming support (optimize chunk-by-chunk)
- [ ] Redis cache for dedup fingerprints across sessions
- [ ] Grafana dashboard for token savings over time
- [ ] LLM-specific tokenizers (Anthropic uses different encoding)
- [ ] Budget alerts (webhook when spend threshold hit)
- [ ] A/B test pass combinations to find optimal order
