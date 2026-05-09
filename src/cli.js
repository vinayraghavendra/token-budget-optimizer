#!/usr/bin/env node
/**
 * cli.js — Token Budget Optimizer CLI
 *
 * Usage:
 *   node src/cli.js --input examples/sample_payload.json [--verbose] [--model claude-haiku-4-5-20251001]
 *   echo '{"messages":[...]}' | node src/cli.js
 *
 * Flags:
 *   --input  <path>   Path to JSON payload file
 *   --model  <id>     Override model for cost estimation
 *   --no-summarize    Skip history summarization
 *   --verbose         Print full before/after diff
 *   --session         Run a mock multi-turn session to show session savings
 */

import { readFileSync } from "fs";
import { TokenBudgetOptimizer } from "./middleware/optimizer.js";
import { countTokens, listSupportedModels } from "./utils/tokenizer.js";

// ─── Parse CLI args ───────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const get  = (flag) => { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : null; };
const has  = (flag) => args.includes(flag);

const inputPath     = get("--input");
const modelOverride = get("--model");
const verbose       = has("--verbose");
const noSummarize   = has("--no-summarize");
const runSession    = has("--session");

// ─── Load payload ─────────────────────────────────────────────────────────────

let payload;

if (inputPath) {
  try {
    payload = JSON.parse(readFileSync(inputPath, "utf8"));
  } catch (e) {
    console.error(`❌  Could not read ${inputPath}: ${e.message}`);
    process.exit(1);
  }
} else if (!process.stdin.isTTY) {
  const stdin = readFileSync("/dev/stdin", "utf8");
  payload = JSON.parse(stdin);
} else {
  // Demo payload if nothing is piped / passed
  payload = buildDemoPayload();
}

// ─── Run optimizer ────────────────────────────────────────────────────────────

const optimizer = new TokenBudgetOptimizer({
  model:            modelOverride ?? payload.model ?? "claude-sonnet-4-20250514",
  maxInputTokens:   8000,
  strategies:       ["whitespace", "filler", "dedup", "system"],
  summarizeHistory: !noSummarize,
  historyWindow:    4,
  verbose:          false, // we handle output ourselves below
});

console.log(banner());

console.log("⏳  Optimizing payload...\n");

try {
  const { optimized, report } = await optimizer.optimize(payload);
  printReport(report);

  if (verbose) {
    printDiff(payload, optimized);
  }

  if (runSession) {
    await runMockSession(optimizer);
  }
} catch (err) {
  console.error("❌  Optimization failed:", err.message);
  process.exit(1);
}

// ─── Output helpers ───────────────────────────────────────────────────────────

function banner() {
  return `
╔═══════════════════════════════════════════════════════╗
║          TOKEN BUDGET OPTIMIZER  v1.0.0               ║
║          github.com/<you>/token-budget-optimizer      ║
╚═══════════════════════════════════════════════════════╝`;
}

function printReport(r) {
  const bar = (pct) => "█".repeat(Math.round(pct / 5)) + "░".repeat(20 - Math.round(pct / 5));

  console.log(`┌─── Optimization Report ───────────────────────────────┐`);
  console.log(`│  Model     : ${r.model.padEnd(40)} │`);
  console.log(`│  Tokens    : ${String(r.tokensBefore).padEnd(6)} → ${String(r.tokensAfter).padEnd(6)} (saved ${r.tokensSaved})`.padEnd(57) + " │");
  console.log(`│  Saved     : ${bar(r.compressionRatio)}  ${r.compressionRatio}% │`);
  console.log(`│  Cost      : $${r.costBeforeUSD.toFixed(5)} → $${r.costAfterUSD.toFixed(5)}  (saved $${r.costSavedUSD.toFixed(5)}) │`);
  console.log(`│  Strategies: ${r.strategiesApplied.join(", ").padEnd(42)} │`);
  console.log(`│  History   : ${r.historySummarized ? "summarized ✓" : "kept verbatim ✗".padEnd(42)} │`);
  console.log(`└───────────────────────────────────────────────────────┘\n`);
}

function printDiff(original, optimized) {
  console.log("─── Before / After diff ──────────────────────────────────");
  original.messages?.forEach((msg, i) => {
    const after = optimized.messages?.[i];
    const orig = typeof msg.content === "string" ? msg.content : "";
    const opt  = after ? (typeof after.content === "string" ? after.content : "") : "";
    if (orig !== opt) {
      console.log(`\n[turn ${i} — ${msg.role}]`);
      console.log(`  BEFORE: ${orig.slice(0, 200)}${orig.length > 200 ? "…" : ""}`);
      console.log(`  AFTER : ${opt.slice(0, 200)}${opt.length > 200 ? "…" : ""}`);
    }
  });
  console.log("");
}

async function runMockSession(optimizer) {
  console.log("─── Mock session (5 calls) ───────────────────────────────\n");
  const turns = [
    "Can you please help me debug this Node.js function? It basically fails silently.",
    "Essentially I think the issue is in the async error handling. Please can you help?",
    "Needless to say it is worth noting that the same error appears in production clearly.",
    "Obviously would you mind looking at the retry logic as well? Thanks.",
    "Can you please write a test for this? Thank you.",
  ];
  for (const turn of turns) {
    const p = { model: optimizer.model, messages: [{ role: "user", content: turn }] };
    const { report } = await optimizer.optimize(p);
    console.log(`  Turn: "${turn.slice(0, 50)}…"`);
    console.log(`    Saved ${report.tokensSaved} tokens  ($${report.costSavedUSD.toFixed(6)})\n`);
  }
  const summary = optimizer.getSessionSummary();
  console.log(`╔═ Session Summary ══════════════════════════════════╗`);
  console.log(`║  Total calls       : ${summary.calls}`);
  console.log(`║  Total tokens saved: ${summary.totalTokensSaved}`);
  console.log(`║  Total cost saved  : $${summary.totalCostSavedUSD}`);
  console.log(`╚════════════════════════════════════════════════════╝`);
}

// ─── Demo payload ─────────────────────────────────────────────────────────────

function buildDemoPayload() {
  return {
    model: "claude-sonnet-4-20250514",
    system: `You are a helpful assistant.  You are a helpful assistant.
You should always respond politely. You should always be concise.
You must never make things up. You must always be accurate.
<!-- This comment adds no value and wastes tokens -->
With that in mind, respond to the user below.`,
    messages: [
      { role: "user",      content: "Can you please help me understand token optimisation? Needless to say it is worth noting that this is very important." },
      { role: "assistant", content: "Of course! Token optimisation basically involves reducing the number of tokens sent to the model." },
      { role: "user",      content: "Can you please explain more about token optimisation? Needless to say it is worth noting that this is very important." },
      { role: "assistant", content: "Sure. As previously mentioned, token optimisation basically involves reducing the number of tokens." },
      { role: "user",      content: "Would you mind giving me a practical   example?   Thank you." },
    ],
  };
}
