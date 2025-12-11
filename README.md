# Accounting-Based Coding

> **"Trust, but verify" becomes "Never trust, always verify deterministically."**

A **framework-agnostic** zero-trust system for AI-assisted development where code changes are treated like financial transactions: every import is a ledger entry, every dependency must reconcile, and AI agents work in audited sandboxes.

**Works with any TypeScript/JavaScript project:**
- ✅ Node.js/Express APIs
- ✅ React (Vite, CRA)
- ✅ Next.js
- ✅ Any TypeScript codebase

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

### Zero-Config Setup (Recommended)

```bash
# 1. Copy deca-init.ts to your project
cp deca-init.ts your-project/

# 2. Run auto-initialization
npx ts-node deca-init.ts

# That's it! DECA will:
# ✓ Detect your architecture (frontend/backend/fullstack)
# ✓ Detect your pattern (layered/feature-based)
# ✓ Generate accurate CONTEXT.yaml manifests
# ✓ Create DECA_BASELINE.json (existing issues)
# ✓ Generate DECA_SESSION_PROMPT.md (for AI sessions)
```

### What Gets Created

```
your-project/
├── DECA_BASELINE.json       # Known issues (commit this!)
├── DECA_SESSION_PROMPT.md   # Paste at start of AI sessions
└── src/
    ├── pages/CONTEXT.yaml       # Auto-generated manifest
    ├── components/CONTEXT.yaml  # Auto-generated manifest
    ├── lib/CONTEXT.yaml         # Auto-generated manifest
    └── ...
```

### Using with AI Agents

1. **Start every AI session by pasting `DECA_SESSION_PROMPT.md`**
2. **AI must acknowledge** with session ID before making changes
3. **AI commits** with session ID: `[DECA-ABC123] Added feature X`
4. **Verify** after each task: `npm run deca:verify`

---

## 🚨 DECA Enforcement System

The **Double-Entry Coding Architecture (DECA)** ensures AI agents can't skip steps or lie about their work.

### The Enforcement Problem

> "Who watches the watchers?"

If we ask the AI to verify itself, it can simply... not do it. The key insight is that enforcement must happen **outside the agent's control**.

### Three Layers of Enforcement

```
┌─────────────────────────────────────────────────────────────────────┐
│                    ENFORCEMENT LAYERS                               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  LAYER 1: GIT HOOKS (Automatic)                                    │
│  ─────────────────────────────────                                 │
│  pre-commit:  Blocks commit if reconciliation fails                │
│  commit-msg:  Blocks commit if no session ID                       │
│  Agent CANNOT bypass - enforced by git itself                      │
│                                                                     │
│  LAYER 2: CI/CD (Automatic)                                        │
│  ──────────────────────────                                        │
│  GitHub Action runs on every PR                                    │
│  Blocks merge if DECA verification fails                           │
│  Agent CANNOT bypass - enforced by GitHub                          │
│                                                                     │
│  LAYER 3: HUMAN VERIFICATION (Manual)                              │
│  ─────────────────────────────────────                             │
│  Human runs: npm run deca:post-session                             │
│  Reviews commits, checks session IDs                               │
│  Final approval before trusting agent's work                       │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### How Double-Entry Works

```
BEFORE ANY COMMIT:

┌─────────────────────┐       ┌─────────────────────┐
│   CONTEXT.yaml      │       │   Actual Code       │
│   (The Ledger)      │       │   (The Cash)        │
│                     │       │                     │
│   dependencies:     │       │   import {...}      │
│     - lib/api       │       │     from 'lib/api'  │
└─────────────────────┘       └─────────────────────┘
            │                           │
            └───── RECONCILIATION ──────┘
                        │
                 ┌──────┴──────┐
                 │             │
              BALANCED     UNBALANCED
                 │             │
          COMMIT ALLOWED   COMMIT BLOCKED
```

Every import in code must be recorded in the manifest.
Every entry in the manifest must exist in code.
If they don't match, **the commit is blocked**.

### Complete Workflow

```bash
# 1. HUMAN: Initialize DECA (one-time)
npx ts-node deca-init.ts
# → Creates manifests, baseline, session prompt
# → Installs git hooks automatically

# 2. HUMAN: Start AI session
# Paste DECA_SESSION_PROMPT.md into your AI conversation

# 3. AI: Works on code
# AI must acknowledge session ID before making changes

# 4. AI: Tries to commit
git commit -m "[DECA-ABC123] Added feature"
# → pre-commit hook runs automatically
# → Reconciliation check (manifest vs code)
# → Violation check (no new issues)
# → Session ID check (audit trail)
# → If any fail, commit is BLOCKED

# 5. HUMAN: Verify after session
npm run deca:post-session
# → Independent verification
# → Reviews what agent actually did
# → Final approval

# 6. CI: Verify on PR
# → GitHub Action runs automatically
# → Blocks merge if verification fails
```

### What Gets Checked

| Check | When | Enforced By |
|-------|------|-------------|
| Reconciliation | Every commit | Git pre-commit hook |
| Session ID | Every commit | Git commit-msg hook |
| No new violations | Every commit | Git pre-commit hook |
| All of the above | Every PR | GitHub Action |
| Final review | After session | Human |

### Session ID Audit Trail

Every commit must include a session ID:

```
[DECA-MJ0E84TJ] Added user authentication
[DECA-MJ0E84TJ] Fixed login bug
[DECA-XK9F2PLQ] Refactored database layer
[HUMAN] Merged PR #42
```

This creates a traceable audit trail:
- Which AI session made each change
- When changes were made
- What the agent claimed to do vs what it actually did

### Key Files

| File | Purpose | When to Use |
|------|---------|-------------|
| `AGENT.md` | First thing AI reads | Always - tells AI to follow protocol |
| `DECA_PROTOCOL.md` | Full step-by-step protocol | AI must follow this for every task |
| `DECA_CHECKLIST.md` | Quick reference checklist | AI completes this for each task |

### The Protocol Forces AI To:

1. **Acknowledge** the protocol before starting
2. **Load the manifest** and state boundaries
3. **Plan changes** with boundary checks
4. **Execute** only within boundaries
5. **Self-verify** before claiming completion
6. **Output completion report** in standard format

### Verification Commands

```bash
# Verify DECA compliance (checks last changes)
npm run deca:verify

# Verify specific commit
npm run deca:verify:last-commit

# Full architectural analysis
npm run analyze

# Check circular dependencies
npx madge --circular src/
```

### What Gets Caught

- ❌ Modifying files outside `allowed_to_modify`
- ❌ Adding imports from `forbidden_imports`
- ❌ Touching files in `forbidden` list
- ❌ Introducing circular dependencies
- ❌ Breaking architectural rules
- ❌ Type errors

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
├── AGENT.md                          # ⚠️ AI reads this FIRST
├── DECA_PROTOCOL.md                  # Full enforcement protocol
├── DECA_CHECKLIST.md                 # Quick checklist for AI
├── README.md
├── package.json
├── tsconfig.json
├── docs/
│   ├── ARCHITECTURE.md               # System design
│   ├── TOOL_STACK.md                 # Tool configs
│   └── AI_INTEGRATION.md             # AI agent setup
├── src/
│   ├── analyzer.ts                   # AST dependency analysis
│   ├── manifest-generator.ts         # Creates CONTEXT.yaml
│   ├── validator.ts                  # CI enforcement
│   ├── ai-context.ts                 # Context extraction
│   └── verify-ai-work.ts             # Post-task verification
├── scripts/
│   ├── analyze-codebase.ts           # Combined analysis
│   └── verify-deca-compliance.ts     # DECA verification script
├── templates/
│   ├── CONTEXT.yaml.example
│   ├── github-workflow.yml
│   ├── dependency-cruiser.js
│   ├── knip.json
│   └── ai-system-prompt.md
└── examples/
    ├── express-api/                  # Node.js/Express backend
    │   ├── README.md
    │   ├── CONTEXT.yaml
    │   └── CODEBASE_INDEX.yaml
    ├── react-vite/                   # React frontend (Vite)
    │   ├── README.md
    │   ├── CONTEXT.yaml
    │   └── CODEBASE_INDEX.yaml
    └── next-supabase/                # Next.js + Supabase
        ├── README.md
        ├── CONTEXT.yaml
        └── CODEBASE_INDEX.yaml
```

## Examples by Framework

| Framework | Example | Manifest Scope |
|-----------|---------|----------------|
| **Node.js/Express** | `examples/express-api/` | Per API module |
| **React (Vite)** | `examples/react-vite/` | Per page/feature |
| **Next.js + Supabase** | `examples/next-supabase/` | Per page with backend |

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
