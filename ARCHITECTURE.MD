┌─────────────────────────────────────────────────────────────────────────────┐
│                        TOKEN BUDGET OPTIMIZER                               │
│                   Node.js LLM Prompt Optimization Library                   │
└─────────────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────────────┐
│                              ENTRY POINTS                                    │
│                                                                              │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌──────────────────────┐ │
│  │   CLI (TypeScript)  │  │  CLI (JavaScript)   │  │  Express Middleware  │ │
│  │  src/cli/index.ts   │  │    src/cli.js        │  │ src/middleware/      │ │
│  │                     │  │                     │  │   express.ts         │ │
│  │  Commands:          │  │  Flags:             │  │                      │ │
│  │  • optimize <file>  │  │  --input <path>     │  │  tokenBudgetMiddle-  │ │
│  │  • demo             │  │  --model <id>       │  │  ware(config)        │ │
│  │                     │  │  --verbose          │  │                      │ │
│  │  Uses: commander    │  │  --no-summarize     │  │  Intercepts POST     │ │
│  │        chalk        │  │  --session          │  │  bodies with         │ │
│  └──────────┬──────────┘  └──────────┬──────────┘  │  messages[]          │ │
│             │                        │             └──────────┬───────────┘ │
│             │                        │                        │             │
│  ┌──────────┴────────────────────────┴────────────────────────┴───────────┐ │
│  │                    Direct Library Usage (examples/basic.ts)            │ │
│  └──────────────────────────────────────────────────────────────────────┬─┘ │
└─────────────────────────────────────────────────────────────────────────┼───┘
                                                                          │
                                                                          ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CORE OPTIMIZER ENGINE                               │
│                        src/optimizer/index.ts                               │
│                                                                             │
│   TokenBudgetOptimizer                                                      │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │  config: { model, targetBudget, preserveRecentN,                    │  │
│   │            summarizeThreshold, openaiApiKey, verbose }              │  │
│   │                                                                     │  │
│   │  optimize(messages[]) → OptimizationReport                          │  │
│   └─────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│   ┌──────────────────────────── PASS PIPELINE ─────────────────────────┐   │
│   │                                                                     │   │
│   │  messages[]                                                         │   │
│   │      │                                                              │   │
│   │      ▼                                                              │   │
│   │  ┌─────────────────────────────────────────────────────────────┐   │   │
│   │  │  Pass 1 — Whitespace & Filler Removal                       │   │   │
│   │  │  src/optimizer/passes/whitespace.ts                         │   │   │
│   │  │  • Strips filler phrases ("certainly!", "of course", etc.)  │   │   │
│   │  │  • Collapses whitespace, trailing spaces, blank lines       │   │   │
│   │  │  • Removes repeated punctuation                             │   │   │
│   │  │  Typical savings: 5–15%                                     │   │   │
│   │  └─────────────────────────────┬───────────────────────────────┘   │   │
│   │                                │                                    │   │
│   │                                ▼                                    │   │
│   │  ┌─────────────────────────────────────────────────────────────┐   │   │
│   │  │  Pass 2 — History Summarization                             │   │   │
│   │  │  src/optimizer/passes/history-summarizer.ts                 │   │   │
│   │  │  • Preserves system messages + last N turns verbatim        │   │   │
│   │  │  • Compresses older turns into a summary block              │   │   │
│   │  │  • Extractive (default): first sentence per turn            │   │   │
│   │  │  • Abstractive (with API key): calls GPT-4o-mini            │   │   │
│   │  │  Typical savings: 20–60%                                    │   │   │
│   │  └─────────────────────────────┬───────────────────────────────┘   │   │
│   │                                │                                    │   │
│   │                                ▼                                    │   │
│   │  ┌─────────────────────────────────────────────────────────────┐   │   │
│   │  │  Pass 3 — Semantic Deduplication                            │   │   │
│   │  │  src/optimizer/passes/dedup.ts                              │   │   │
│   │  │  • Jaccard similarity on word bigrams (threshold: 0.85)     │   │   │
│   │  │  • Exact substring containment check                        │   │   │
│   │  │  • Preserves most recent version, drops older duplicates    │   │   │
│   │  │  • Never removes system messages                            │   │   │
│   │  │  Typical savings: 5–20%                                     │   │   │
│   │  └─────────────────────────────┬───────────────────────────────┘   │   │
│   │                                │                                    │   │
│   │                                ▼                                    │   │
│   │  ┌─────────────────────────────────────────────────────────────┐   │   │
│   │  │  Pass 4 — Instruction Trim                                  │   │   │
│   │  │  src/optimizer/passes/instruction-trim.ts                   │   │   │
│   │  │  • Targets system messages only                             │   │   │
│   │  │  • Strips markdown headers (## Section)                     │   │   │
│   │  │  • Abbreviates verbose instruction patterns                 │   │   │
│   │  │  • Deduplicates repeated rules/lines                        │   │   │
│   │  │  Typical savings: 10–30%                                    │   │   │
│   │  └─────────────────────────────┬───────────────────────────────┘   │   │
│   │                                │                                    │   │
│   │                                ▼                                    │   │
│   │                    OptimizationReport { originalTokens,             │   │
│   │                      optimizedTokens, savedTokens,                  │   │
│   │                      savingsPercent, costs, passes[],               │   │
│   │                      optimizedMessages[] }                          │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                    │                              │
                    ▼                              ▼
┌───────────────────────────────┐  ┌──────────────────────────────────────────┐
│       TOKEN COUNTER           │  │           UTILITY LAYER                  │
│   src/optimizer/counter.ts    │  │                                          │
│                               │  │  src/utils/tokenizer.js                  │
│  • countTokens(text)          │  │  • countTokens() — word×1.33 heuristic   │
│    uses @dqbd/tiktoken         │  │  • estimateCost(model, tokens)           │
│    (cl100k_base encoding)     │  │  • getCostBreakdown()                    │
│  • countMessageTokens(msgs[]) │  │  • listSupportedModels()                 │
│    +4 token overhead/msg      │  │                                          │
│  • estimateCost(tokens, model)│  │  src/utils/compressors.js                │
│  • MODEL_PRICING table        │  │  • stripRedundantWhitespace()            │
│    (6 models, input+output)   │  │  • trimFillerPhrases()                   │
│                               │  │  • deduplicateContext()                  │
│                               │  │  • compressSystemPrompt()                │
│                               │  │  • diffSummary()                         │
│                               │  │                                          │
│                               │  │  src/utils/summarizer.js                 │
│                               │  │  • summarizeHistory() — calls Anthropic  │
│                               │  │    claude-haiku for cheap summarization  │
│                               │  │  • estimateSummarizationSavings()        │
└───────────────────────────────┘  └──────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                         PARALLEL IMPLEMENTATION                             │
│                                                                             │
│  src/middleware/optimizer.js  (JavaScript version of the optimizer)         │
│  • Same pipeline concept but uses src/utils/* instead of optimizer/passes   │
│  • Accepts full payload { system, messages[] } vs messages[] only           │
│  • Adds session logging (getLog(), getSessionSummary())                     │
│  • Used by src/cli.js                                                       │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                           REACT DASHBOARD                                   │
│                        src/dashboard/Dashboard.jsx                          │
│                                                                             │
│  • Live playground: paste prompt → see token/cost diff in real time         │
│  • Toggle strategies on/off with instant preview                            │
│  • Model selector with cost comparison across 5 models                      │
│  • Session savings accumulator (calls, tokens saved, cost saved)            │
│  • Inlines compressor logic (no import from utils)                          │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                           SHARED TYPES                                      │
│                           src/types.ts                                      │
│                                                                             │
│  ModelId | Message | OptimizerConfig | PassResult | OptimizationReport      │
└─────────────────────────────────────────────────────────────────────────────┘

EXTERNAL DEPENDENCIES
  @dqbd/tiktoken  — exact token counting (cl100k_base)
  openai          — abstractive summarization via GPT-4o-mini
  @anthropic-ai/sdk — history summarization via claude-haiku (summarizer.js)
  express         — middleware integration
  commander       — CLI argument parsing
  chalk           — CLI output formatting
