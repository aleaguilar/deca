# DECA - Double-Entry Coding Architecture

> **"AI writes. DECA audits. They never talk to each other."**

**Version 0.8.0** — Verified AI Development Framework

DECA applies accounting principles to AI-assisted software development. Every code change is a transaction that must be audited and reconciled against a ledger of declared dependencies. The verification is **deterministic** — not AI judgment.

---

## Why DECA?

AI coding assistants (Claude, Cursor, Copilot) are powerful but have a fundamental problem:

| Problem | What Happens |
|---------|--------------|
| **Hallucinated imports** | AI claims `utils/helper.ts` exists, but it doesn't |
| **Context drift** | AI forgets what was discussed 3 messages ago |
| **Self-verification fails** | "I verified my work" — but the executor can't be the reviewer |
| **Orphaned code** | AI adds files nobody imports |
| **Breaking changes** | AI modifies a file used by 15 other files |

**DECA solves this with deterministic verification.** The AI doesn't verify itself — TypeScript AST parsers do.

---

## The Double-Entry Principle

```
CODE (The Cash)              MANIFEST (The Ledger)
════════════════             ══════════════════════

import { Button }    ←→     dependencies.internal:
  from './ui'                  - "./ui"

.from('orders')      ←→     database.tables:
                               - "orders"

export function      ←→     exports.functions:
  getUser()                    - name: "getUser"
```

**If the ledger doesn't match the cash, the transaction is rejected.**

---

## Quick Start

### Installation

```bash
# Via npm (recommended)
npm install -g @deca-dev/cli

# Or run directly
npx @deca-dev/cli init
```

### Initialize Your Project

```bash
cd your-project
deca init
```

**What happens:**
1. ✅ Scans source directories (auto-detects `src/`, `app/`, `lib/`, etc.)
2. ✅ Generates `CONTEXT.yaml` manifests with actual imports/exports
3. ✅ Creates `DECA_BASELINE.json` (signed snapshot)
4. ✅ Installs git hooks (pre-commit verification)
5. ✅ Creates AI instruction files (`.cursorrules`, `AGENTS.md`)

### Daily Workflow

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│   deca start    →    work    →    git commit    →   deca end │
│       │                │              │                │     │
│   creates          reconcile     pre-commit         logs     │
│   session ID       on save       verifies           session  │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

```bash
# 1. Start session
deca start --description "Adding user authentication"

# 2. Work (AI or human) - DECA reconciles on save
# ...make code changes...

# 3. Verify (automatic on commit, or manual)
deca reconcile

# 4. End session
deca end
```

---

## Core Features

### 📋 Deterministic Context (`CONTEXT.yaml`)

Every directory has a manifest declaring what each file imports, exports, and uses:

```yaml
# src/api/CONTEXT.yaml
modules:
  - path: "src/api/users.ts"
    type: api
    exports:
      functions:
        - { name: "getUsers", async: true }
    dependencies:
      internal: ["./db"]
      external: ["express"]
    database:
      tables: ["users"]
    endpoints:
      - { method: "GET", path: "/api/users" }
```

### 🔍 Bidirectional Reconciliation

DECA checks **both directions**:
- **Code → Manifest**: Every import in code must be declared
- **Manifest → Code**: Every declaration must exist in code

```bash
deca reconcile           # Standard mode (warnings)
deca reconcile --strict  # Strict mode (errors)
```

### 📓 Development Journal (`DEV_LOG.yaml`)

Session continuity for AI agents:

```yaml
sessions:
  - id: "20251230_1430_A7B2"
    category: feature
    description: "Add Google OAuth"
    reasoning: "Chose NextAuth for token refresh"
    handoff_notes: "Need Apple OAuth next"

decisions:
  - decision: "Use JWT for sessions"
    rationale: "Stateless scaling"

known_issues:
  - id: DEBT-001
    severity: medium
    description: "Callback URL hardcoded"
```

### 🔄 Workflow Discovery

Auto-trace database queries to their entry points:

```bash
deca workflow discover   # Find all DB-backed workflows
deca workflow tables     # List table usage
deca impact users.email  # Impact analysis before schema changes
```

### 🛡️ Security Audit

Built-in OWASP-pattern scanning:

```bash
deca audit                       # Full audit
deca audit --category security   # Security only
deca audit rules                 # List all rules
```

### 🏖️ Sandbox Mode

Isolated development environment (default):

```bash
deca start              # Creates git worktree sandbox
deca review             # Review sandbox changes
deca merge              # Apply to main branch
deca discard            # Throw away changes
```

---

## CLI Command Reference

### Project Setup

| Command | Description |
|---------|-------------|
| `deca init` | Initialize DECA in existing project |
| `deca init --taskmaster` | Enable Taskmaster integration |
| `deca new <name>` | Create new project with DECA |
| `deca install` | Regenerate all manifests and baseline |
| `deca uninstall` | Remove DECA from project |

### Verification

| Command | Description |
|---------|-------------|
| `deca reconcile` | Verify manifests match code |
| `deca reconcile --strict` | Warnings become errors |
| `deca status` | Show current DECA status |
| `deca audit` | Security & quality scan |

### Sessions

| Command | Description |
|---------|-------------|
| `deca start` | Start session (sandbox mode) |
| `deca start --direct` | Skip sandbox (trusted changes) |
| `deca end` | End current session |
| `deca review` | Review sandbox changes |
| `deca merge` | Apply sandbox to main |
| `deca discard` | Discard sandbox |

### Analysis

| Command | Description |
|---------|-------------|
| `deca tools` | Check installed analysis tools |
| `deca tools --install` | Install missing tools |
| `deca analyze` | Run full analysis |
| `deca impact <table.field>` | Database field impact analysis |

### DEV_LOG

| Command | Description |
|---------|-------------|
| `deca log show <path>` | Show development log |
| `deca log init <path>` | Initialize DEV_LOG |
| `deca log decision "<text>"` | Add architecture decision |
| `deca log debt "<text>"` | Add tech debt item |

---

## How Verification Works

| Check | Mechanism | AI Involved? |
|-------|-----------|--------------|
| Import claims | TypeScript AST parser | ❌ No |
| Export claims | TypeScript AST parser | ❌ No |
| File existence | File system | ❌ No |
| Tamper detection | HMAC-SHA256 | ❌ No |
| Orphan detection | Reverse dependency graph | ❌ No |
| Hot file detection | Import count analysis | ❌ No |

**The AI writes. DECA audits. They never talk to each other.**

---

## Detection Capabilities

| What DECA Detects | Example |
|-------------------|---------|
| **Undeclared import** | Code uses `./utils` but manifest doesn't list it |
| **Unused declaration** | Manifest lists `./helper` but code doesn't import it |
| **Orphaned file** | `utils.ts` exists but nothing imports it |
| **Hot file** | `shared.ts` has 15 dependents (high coupling) |
| **Stale manifest** | Manifest references file that was deleted |
| **Broken import** | Code imports `./missing` which doesn't exist |
| **Baseline tampering** | Someone edited DECA_BASELINE.json directly |
| **Dangerous patterns** | `eval()`, dynamic `require()`, etc. |

---

## Project Structure

```
your-project/
├── DECA_BASELINE.json       # Signed codebase snapshot
├── .deca_baseline.sha256    # Integrity hash
├── .deca_audit.log          # Forensic trail
├── AGENTS.md                 # AI instructions
├── .cursorrules             # Cursor AI rules
├── deca.config.json         # Configuration (optional)
└── src/
    ├── CONTEXT.yaml         # Module manifest
    ├── DEV_LOG.yaml         # Development journal
    └── ...
```

---

## Configuration

Optional `deca.config.json`:

```json
{
  "sourceRoots": ["src", "app", "lib"],
  "exclude": ["**/*.test.ts", "**/__tests__/**"],
  "hotFileThreshold": 5,
  "maxManifestAge": 24,
  "orphanDetection": {
    "enabled": true,
    "entryPoints": ["src/index.ts"]
  },
  "databaseTracking": {
    "enabled": true
  }
}
```

---

## CI/CD Integration

DECA generates a GitHub Actions workflow:

```bash
deca ci  # Creates .github/workflows/deca.yml
```

```yaml
name: DECA Verification
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: deca reconcile --strict
```

---

## VS Code Extension

Install the extension for real-time feedback:

| Feature | Description |
|---------|-------------|
| **Status Bar** | ✅ Green (clean), ⚠️ Yellow (warnings), ❌ Red (errors) |
| **CodeLens** | Inline indicators above imports |
| **Quick Actions** | Click to add missing imports to manifest |
| **Diagnostics** | Underlines issues in editor |

---

## Teaching AI Agents

Copy this to your AI at session start:

```
We're using DECA (Double-Entry Coding Architecture).

REQUIRED ACTIONS:
1. Before changes: Read CONTEXT.yaml in the directory
2. New imports: Add to dependencies.internal in CONTEXT.yaml
3. New exports: Add to exports in CONTEXT.yaml
4. Database changes: Run `deca impact <table.field>` first

Session ID: [paste from deca start]
Goal: [describe your task]
```

---

## Testing Results

| Metric | Result |
|--------|--------|
| **Test Suites** | 17 passed |
| **Total Tests** | 307 passed |
| **Import Detection** | 99% |
| **Tamper Detection** | 99% |
| **File Coverage** | 100% |

---

## Language Support

| Language | Support | Notes |
|----------|---------|-------|
| TypeScript | ✅ Full | AST via TypeScript Compiler API |
| JavaScript | ✅ Full | Same as TypeScript |
| TSX/JSX | ✅ Full | React component support |
| Python | ❌ Planned | Via tree-sitter |
| Go | ❌ Planned | — |

---

## Documentation

- [User Guide](deca-extension/docs/USER_GUIDE.md)
- [Project Scope](PROJECT_SCOPE.md) — Full feature documentation
- [Architecture](docs/ARCHITECTURE.md) — System design
- [Tool Stack](docs/TOOL_STACK.md) — Analysis tool configurations
- [AI Integration](docs/AI_INTEGRATION.md) — Working with AI agents
- [DECA Adoption SOP](docs/DECA_ADOPTION_SOP.md) — Adoption process

---

## License

MIT

---

## Author

Alejandro Aguilar

---

*DECA — Because AI-written code still needs verification.*
