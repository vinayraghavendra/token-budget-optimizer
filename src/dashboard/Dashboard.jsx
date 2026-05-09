/**
 * Dashboard.jsx — Token Budget Optimizer live dashboard
 *
 * Renders a real-time optimizer playground:
 *  - Paste any prompt/conversation → see token counts + cost
 *  - Toggle strategies on/off → live diff
 *  - Session savings accumulator
 *  - Model selector with cost comparison
 *
 * Uses the Anthropic API directly (claude-in-claude pattern).
 */

import { useState, useCallback, useMemo } from "react";

// ─── Token + cost helpers (inlined for standalone JSX) ───────────────────────

const PRICING = {
  "claude-opus-4-20250514":     { input: 15.0,  label: "Opus 4"      },
  "claude-sonnet-4-20250514":   { input: 3.0,   label: "Sonnet 4"    },
  "claude-haiku-4-5-20251001":  { input: 0.8,   label: "Haiku 4.5"   },
  "gpt-4o":                     { input: 5.0,   label: "GPT-4o"      },
  "gpt-4o-mini":                { input: 0.15,  label: "GPT-4o mini" },
};

function countTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.trim().split(/\s+/).length * 1.33);
}

function estimateCost(model, tokens) {
  const rate = PRICING[model]?.input ?? 3.0;
  return (tokens / 1_000_000) * rate;
}

// ─── Compressors ──────────────────────────────────────────────────────────────

const COMPRESSORS = {
  whitespace: (t) =>
    t.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
      .split("\n").map((l) => l.trim()).join("\n").trim(),

  filler: (t) =>
    t.replace(/\b(needless to say,?|it is worth noting that|basically|essentially|obviously)\s*/gi, "")
      .replace(/\s+(thank you|thanks)[.!]?\s*$/i, "")
      .replace(/\s{2,}/g, " ").trim(),

  dedup: (t) => {
    const sentences = t.match(/[^.!?\n]+[.!?\n]*/g) ?? [t];
    const seen = new Set();
    return sentences.filter((s) => {
      const fp = s.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
      if (fp.length < 10) return true;
      if (seen.has(fp)) return false;
      seen.add(fp); return true;
    }).join("").trim();
  },

  system: (t) =>
    t.replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\b(With that in mind,?|Having said that,?)\s*/gi, "")
      .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim(),
};

const STRATEGY_META = [
  { key: "whitespace", label: "Whitespace",   desc: "Collapse redundant spaces, tabs, blank lines" },
  { key: "filler",     label: "Filler words",  desc: "Remove hedge phrases and politeness padding" },
  { key: "dedup",      label: "Dedup",         desc: "Remove duplicate sentences in a message"     },
  { key: "system",     label: "System prompt", desc: "Strip XML comments and template boilerplate"  },
];

// ─── Component ────────────────────────────────────────────────────────────────

const DEMO = `You are a helpful assistant. You are a helpful assistant.
You should always respond politely. You should always be accurate.
<!-- This XML comment wastes tokens and adds no value -->
With that in mind, please help the user.

---
[User]: Can you please help me understand token optimisation? Needless to say it is worth noting that this is very important. Needless to say it is worth noting that this is very important.
[Assistant]: Of course! Token optimisation basically involves reducing the number of tokens sent to the model.
[User]: Can you please explain more? Needless to say, this is very important.   Thank you.`;

export default function Dashboard() {
  const [text, setText] = useState(DEMO);
  const [model, setModel] = useState("claude-sonnet-4-20250514");
  const [strategies, setStrategies] = useState(new Set(["whitespace", "filler", "dedup", "system"]));
  const [sessionSaved, setSessionSaved] = useState(0);
  const [sessionCostSaved, setSessionCostSaved] = useState(0);
  const [sessionCalls, setSessionCalls] = useState(0);
  const [lastApplied, setLastApplied] = useState(false);

  const toggle = (key) => {
    setStrategies((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const compressed = useMemo(() => {
    let out = text;
    for (const key of ["whitespace", "filler", "dedup", "system"]) {
      if (strategies.has(key)) out = COMPRESSORS[key](out);
    }
    return out;
  }, [text, strategies]);

  const tokensBefore  = useMemo(() => countTokens(text),       [text]);
  const tokensAfter   = useMemo(() => countTokens(compressed), [compressed]);
  const saved         = tokensBefore - tokensAfter;
  const pct           = tokensBefore > 0 ? Math.round((saved / tokensBefore) * 100) : 0;
  const costBefore    = estimateCost(model, tokensBefore);
  const costAfter     = estimateCost(model, tokensAfter);
  const costSaved     = costBefore - costAfter;

  const applyAndAccumulate = useCallback(() => {
    setText(compressed);
    setSessionSaved((s) => s + saved);
    setSessionCostSaved((s) => s + costSaved);
    setSessionCalls((s) => s + 1);
    setLastApplied(true);
    setTimeout(() => setLastApplied(false), 1200);
  }, [compressed, saved, costSaved]);

  const barWidth = Math.min(pct, 100);

  return (
    <div style={{ fontFamily: "'IBM Plex Mono', monospace", padding: "1.5rem 0", color: "var(--color-text-primary)" }}>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "18px", fontWeight: 500, margin: "0 0 4px" }}>Token Budget Optimizer</h1>
        <p style={{ fontSize: "13px", color: "var(--color-text-secondary)", margin: 0 }}>
          Paste a prompt or conversation below — see live token + cost savings
        </p>
      </div>

      {/* Controls row */}
      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "1rem", alignItems: "center" }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {STRATEGY_META.map(({ key, label, desc }) => (
            <button
              key={key}
              title={desc}
              onClick={() => toggle(key)}
              style={{
                padding: "4px 12px", fontSize: "12px", fontFamily: "inherit",
                border: strategies.has(key) ? "1.5px solid var(--color-border-info)" : "0.5px solid var(--color-border-tertiary)",
                borderRadius: "20px", cursor: "pointer",
                background: strategies.has(key) ? "var(--color-background-info)" : "transparent",
                color: strategies.has(key) ? "var(--color-text-info)" : "var(--color-text-secondary)",
                transition: "all 0.15s",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          style={{ fontSize: "12px", fontFamily: "inherit", marginLeft: "auto" }}
        >
          {Object.entries(PRICING).map(([id, { label }]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
      </div>

      {/* Editor + output */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "1rem" }}>
        <div>
          <div style={{ fontSize: "11px", color: "var(--color-text-tertiary)", marginBottom: "4px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Input — {tokensBefore} tokens
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{
              width: "100%", height: "260px", fontSize: "12px", fontFamily: "inherit",
              background: "var(--color-background-secondary)",
              border: "0.5px solid var(--color-border-tertiary)",
              borderRadius: "var(--border-radius-md)", padding: "10px",
              resize: "vertical", color: "var(--color-text-primary)",
            }}
          />
        </div>
        <div>
          <div style={{ fontSize: "11px", color: "var(--color-text-tertiary)", marginBottom: "4px", textTransform: "uppercase", letterSpacing: "0.06em" }}>
            Optimized — {tokensAfter} tokens
          </div>
          <textarea
            readOnly
            value={compressed}
            style={{
              width: "100%", height: "260px", fontSize: "12px", fontFamily: "inherit",
              background: "var(--color-background-primary)",
              border: "0.5px solid var(--color-border-tertiary)",
              borderRadius: "var(--border-radius-md)", padding: "10px",
              resize: "vertical", color: "var(--color-text-primary)",
            }}
          />
        </div>
      </div>

      {/* Savings bar */}
      <div style={{
        background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)",
        padding: "1rem 1.25rem", marginBottom: "1rem",
        border: "0.5px solid var(--color-border-tertiary)"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "13px" }}>
          <span style={{ color: "var(--color-text-secondary)" }}>Tokens saved</span>
          <span style={{ fontWeight: 500 }}>{saved} <span style={{ color: "var(--color-text-secondary)" }}>({pct}%)</span></span>
        </div>
        <div style={{ height: "6px", background: "var(--color-border-tertiary)", borderRadius: "3px", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${barWidth}%`, background: "var(--color-text-success)", borderRadius: "3px", transition: "width 0.3s" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px", fontSize: "12px", color: "var(--color-text-secondary)" }}>
          <span>Cost before: <strong style={{ color: "var(--color-text-primary)" }}>${costBefore.toFixed(5)}</strong></span>
          <span>After: <strong style={{ color: "var(--color-text-primary)" }}>${costAfter.toFixed(5)}</strong></span>
          <span>Saved: <strong style={{ color: "var(--color-text-success)" }}>${costSaved.toFixed(5)}</strong></span>
        </div>
      </div>

      {/* Apply + session */}
      <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
        <button
          onClick={applyAndAccumulate}
          style={{
            padding: "8px 20px", fontSize: "13px", fontFamily: "inherit",
            background: lastApplied ? "var(--color-background-success)" : "var(--color-background-primary)",
            border: "0.5px solid var(--color-border-secondary)", borderRadius: "var(--border-radius-md)",
            cursor: "pointer", color: lastApplied ? "var(--color-text-success)" : "var(--color-text-primary)",
            transition: "all 0.2s",
          }}
        >
          {lastApplied ? "✓ Applied" : "Apply & accumulate →"}
        </button>

        <div style={{
          flex: 1, display: "flex", gap: "16px", padding: "8px 16px",
          background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)",
          border: "0.5px solid var(--color-border-tertiary)", fontSize: "12px", color: "var(--color-text-secondary)"
        }}>
          <span>Session calls: <strong style={{ color: "var(--color-text-primary)" }}>{sessionCalls}</strong></span>
          <span>Total tokens saved: <strong style={{ color: "var(--color-text-primary)" }}>{sessionSaved}</strong></span>
          <span>Total cost saved: <strong style={{ color: "var(--color-text-success)" }}>${sessionCostSaved.toFixed(5)}</strong></span>
        </div>
      </div>
    </div>
  );
}
