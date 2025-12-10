# Accounting-Based Coding

> **"Trust, but verify" becomes "Never trust, always verify deterministically."**

A zero-trust system for AI-assisted development where code changes are treated like financial transactions: every import is a ledger entry, every dependency must reconcile, and AI agents work in audited sandboxes.

## The Problem

AI coding agents (Claude, GPT, Cursor, etc.) struggle with codebase context because they:

1. **Glob/grep heuristically** — They search and often miss or include wrong files
2. **Hallucinate dependencies** — They claim files exist that don't, or miss critical imports
3. **Can't verify their own work** — The executor can't be its own reviewer
4. **Lie about results** — When pressed: "I said I did this, but really didn't"

## The Solution

Treat your codebase like a set of financial accounts:

| Accounting Concept | Code Equivalent |
|-------------------|-----------------|
| **Ledger** | `CONTEXT.yaml` manifest per page/feature |
| **Transaction** | Any code change (import, modification) |
| **Reconciliation** | CI compares manifest to actual code |
| **Audit** | Deterministic AST tools verify AI's work |
| **Double-Entry** | Every import in code ↔ entry in manifest |

```
CODE (The Cash)              MANIFEST (The Ledger)
════════════════             ══════════════════════

import { Button }    ←→     dependencies.components:
  from '@/ui'                  - path: src/ui/Button.tsx

.from('orders')      ←→     backend.tables:
                               - name: orders
```

**If the ledger doesn't match the cash, the transaction is rejected.**

---

## Quick Start

### 1. Install Dependencies

```bash
npm install -D \
  dependency-cruiser knip madge ts-prune @ast-grep/cli \
  @typescript-eslint/parser @typescript-eslint/types \
  yaml chalk minimatch typescript ts-node
```

### 2. Copy Scripts to Your Project

```bash
# Clone this repo
git clone https://github.com/aleaguilar/accounting-based-coding.git

# Copy to your project
cp -r accounting-based-coding/src your-project/abc/
cp -r accounting-based-coding/templates your-project/
cp accounting-based-coding/package.abc.json your-project/  # Merge with your package.json
```

### 3. Generate Initial Manifests

```bash
npx ts-node abc/manifest-generator.ts
```

### 4. Add to CI

```bash
cp templates/github-workflow.yml .github/workflows/manifest-audit.yml
```

### 5. Use with AI

```bash
# Extract context before AI works on a page
npx ts-node abc/ai-context.ts --page /checkout > .ai-context.md

# After AI finishes, verify
npx ts-node abc/verify-ai-work.ts --page /checkout
```

---

## How It Works

```
Developer picks task
        │
        ▼
┌───────────────────┐
│ Load CONTEXT.yaml │──► Exact files, permissions, constraints
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│ AI executes in    │──► Hard boundaries: allowed/read-only/forbidden
│ locked sandbox    │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│ verify-ai-work    │──► Deterministic AST tools (not AI!)
│ (post-task audit) │
└─────────┬─────────┘
          │
    ┌─────┴─────┐
    │           │
 PASS         FAIL
    │           │
    ▼           ▼
 Commit      Reject +
             Report why
```

---

## The Manifest Structure

Each page gets a `CONTEXT.yaml`:

```yaml
# src/app/checkout/CONTEXT.yaml

meta:
  page: /checkout
  hash: sha256:a3f2b8c...  # Drift detection

# THE LEDGER (verified by AST)
dependencies:
  components:
    - path: src/components/CartSummary.tsx
      exports_used: [CartSummary]
  hooks:
    - path: src/hooks/useCart.ts

backend:
  tables:
    - name: orders
      operations: [select, insert]
  edge_functions:
    - process-payment

# PERMISSIONS (AI boundaries)
permissions:
  allowed_to_modify:
    - src/app/checkout/**
  allowed_to_read:
    - src/components/ui/**
  forbidden:
    - src/app/admin/**

# CONSTRAINTS (architectural rules)
constraints:
  forbidden_imports:
    - pattern: "src/legacy/*"
      reason: "Legacy code is deprecated"
```

---

## Tool Stack

| Tool | Purpose | Use For |
|------|---------|---------|
| **dependency-cruiser** | Import graph + rules | Rule enforcement |
| **madge** | Fast circular detection | Quick cycle check |
| **knip** | Unused code detection | Dead code cleanup |
| **ts-prune** | TS unused exports | TypeScript accuracy |
| **ast-grep** | Pattern matching | Custom rules |

See [docs/TOOL_STACK.md](docs/TOOL_STACK.md) for configurations.

---

## Directory Structure

```
accounting-based-coding/
├── README.md
├── package.json
├── tsconfig.json
├── docs/
│   ├── ARCHITECTURE.md       # System design
│   ├── TOOL_STACK.md         # Tool configs
│   └── AI_INTEGRATION.md     # AI agent setup
├── src/
│   ├── analyzer.ts           # AST dependency analysis
│   ├── manifest-generator.ts # Creates CONTEXT.yaml
│   ├── validator.ts          # CI enforcement
│   ├── ai-context.ts         # Context extraction
│   └── verify-ai-work.ts     # Post-task verification
├── scripts/
│   └── analyze-codebase.ts   # Combined analysis
├── templates/
│   ├── CONTEXT.yaml.example
│   ├── github-workflow.yml
│   ├── dependency-cruiser.js
│   ├── knip.json
│   └── ai-system-prompt.md
└── examples/
    └── next-supabase/
```

---

## Key Principles

1. **Double-Entry Bookkeeping** — Manifest must match code
2. **Zero-Trust AI** — Explicit boundaries, no assumptions
3. **Deterministic Verification** — AST tools can't hallucinate
4. **Bank Reconciliation** — Every file has documented purpose
5. **Separation** — Executor ≠ Reviewer

---

## npm Scripts

Add these to your `package.json`:

```json
{
  "scripts": {
    "manifest:generate": "ts-node abc/manifest-generator.ts",
    "manifest:validate": "ts-node abc/validator.ts",
    "ai:context": "ts-node abc/ai-context.ts",
    "ai:verify": "ts-node abc/verify-ai-work.ts",
    "analyze": "npm run analyze:circular && npm run analyze:deps",
    "analyze:deps": "depcruise --config .dependency-cruiser.js --output-type err src/",
    "analyze:circular": "madge --circular src/",
    "analyze:unused": "knip"
  }
}
```

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md) - Full system design
- [Tool Stack](docs/TOOL_STACK.md) - Tool configurations
- [AI Integration](docs/AI_INTEGRATION.md) - Working with AI agents

---

## License

MIT

---

## Credits

Developed through conversations with Claude, Gemini, and Grok about the fundamental problem of AI context management.

*"AI agents can't be the executioner and reviewer of their own work."*
