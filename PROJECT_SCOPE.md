# DECA Project Scope

> **Double-Entry Coding Architecture** — Verified AI Development Framework
>
> **"AI writes. DECA audits. They never talk to each other."**

**Version:** 0.8.0  
**Last Updated:** 2026-01-16  
**Author:** Alejandro Aguilar

---

## Executive Summary

DECA applies accounting principles to AI-assisted software development. Every code change is a transaction that must be audited and reconciled against a ledger of declared dependencies, with session continuity for context across development sessions.

**Target Users:**
- Non-technical founders using AI to build software
- Development teams using AI coding assistants (Cursor, Claude, Copilot)
- Anyone who wants deterministic verification of AI-generated code

---

## Taskmaster Integration (Optional)

DECA can integrate with Taskmaster for task management. This is **opt-in** and requires API keys.

### Enable During Init
```bash
deca init --taskmaster
```

**What gets created:**
- `.taskmaster/config.json` — Taskmaster model configuration
- `.mcp.json` — MCP server configuration (uses env vars, no exposed keys)
- `deca.config.json` — Updated with `taskmaster.enabled: true`

### Environment Variables Required
```bash
# Add to ~/.zshrc or ~/.bashrc
export ANTHROPIC_API_KEY="your-anthropic-key"
export OPENAI_API_KEY="your-openai-key"
```

### What It Does

When Taskmaster is enabled, `deca start` shows pending tasks:

```
Starting DECA session...
✓ Session started: 20251230_2215_G67T

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Session ID: 20251230_2215_G67T
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 Pending Tasks:
  #22 [HIGH  ] Refactor large files (MOD-001)
  #23 [MEDIUM] Fix deep nesting issues
  #24 [LOW   ] Add missing tests

  → task-master next          (recommended task)
  → task-master get-task <id> (task details)
```

### Security Note
- API keys are stored in environment variables, not in repo
- `.mcp.json` uses `${ENV_VAR}` syntax
- Add `.mcp.json` to `.gitignore` for extra safety

---

## Installation Scenarios

DECA supports three installation scenarios depending on your project's state:

### Scenario 1: New Project (DECA from Day One)

**Best for:** Starting fresh with DECA protocol from the first line of code.

```bash
# Create new project with DECA built-in
deca new my-app --template react

# Or manually:
mkdir my-app && cd my-app
git init
mkdir src
deca init
```

**What happens:**
1. Creates project structure with source directories
2. Generates empty `CONTEXT.yaml` manifests
3. Creates `DECA_BASELINE.json` (initial state)
4. Sets up `AGENT.md`, `.cursorrules`
5. Installs git hooks
6. Generates `DEV_LOG.yaml` for session tracking

**Result:**
```
my-app/
├── DECA_BASELINE.json       # Empty baseline
├── .deca_baseline.sha256    # Integrity hash
├── AGENT.md                 # AI instructions
├── .cursorrules             # Cursor AI rules
└── src/
    ├── CONTEXT.yaml         # Empty manifest
    └── DEV_LOG.yaml         # Fresh development log
```

**Pros:**
- AI follows DECA protocol from first commit
- No retroactive manifest updates needed
- Clean baseline from start

---

### Scenario 2: Ongoing Project (Adding DECA to Existing Code)

**Best for:** Projects with existing code that need DECA verification.

```bash
cd existing-project
deca init
```

**What happens:**
1. Scans existing source directories
2. Generates `CONTEXT.yaml` manifests from actual imports/exports
3. Creates `DECA_BASELINE.json` reflecting current state
4. Detects existing issues (orphans, hot files, etc.)
5. Sets up hooks and AI instructions
6. Initializes `DEV_LOG.yaml` with current state

**Result:**
```
existing-project/
├── DECA_BASELINE.json       # Reflects actual code state
├── .deca_baseline.sha256    # Integrity hash
├── AGENT.md                 # AI instructions
├── .cursorrules             # Cursor AI rules
└── src/
    ├── CONTEXT.yaml         # Generated from real imports
    └── DEV_LOG.yaml         # Initialized with current state
```

**Important:** Run `deca reconcile` immediately after init to see any pre-existing issues.

**Pros:**
- Meaningful baseline from real code
- Manifests reflect actual dependencies
- Identifies existing architectural issues

---

### Scenario 3: Previously DECA'd Project (Updating/Regenerating)

**Best for:** Projects with outdated DECA files or upgrading DECA version.

```bash
cd deca-project

# Option A: Full regeneration (recreates everything)
deca install

# Option B: Incremental update (faster, preserves history)
deca update
```

**What happens with `deca install`:**
1. Regenerates all `CONTEXT.yaml` manifests
2. Creates new `DECA_BASELINE.json`
3. Preserves `DEV_LOG.yaml` session history
4. Updates hooks to latest version
5. Refreshes AI instructions

**What happens with `deca update`:**
1. Updates manifests incrementally (only changed files)
2. Refreshes baseline with new module hashes
3. Preserves all history and configuration
4. Faster than full install

**When to use each:**

| Situation | Use |
|-----------|-----|
| Upgrading DECA version | `deca install` |
| Baseline is stale (>24h warning) | `deca update` |
| Manifests drifted significantly | `deca install` |
| Adding new source directories | `deca install` |
| Quick refresh after many changes | `deca update` |

---

### Installation Comparison

| Aspect | New Project | Ongoing Project | Previously DECA'd |
|--------|-------------|-----------------|-------------------|
| **Command** | `deca new` or `deca init` | `deca init` | `deca install` or `deca update` |
| **Baseline** | Empty/minimal | From real code | Regenerated |
| **Manifests** | Empty | Generated | Regenerated |
| **DEV_LOG** | Fresh | Initialized | Preserved |
| **History** | None | None | Preserved |
| **Pre-existing issues** | None | Detected | Re-detected |

---

### Best Practice: When to Install DECA

**Recommended timeline:**
1. **Initialize project** → Create basic structure + first commit
2. **Install DECA** → Generates manifests from real code
3. **Commit DECA files** → Baseline + manifests in version control
4. **Start AI development** → AI follows DECA protocol

```bash
# Recommended workflow for existing project
cd my-project
git status                    # Ensure clean state
deca init                     # Initialize DECA
deca reconcile                # Check for issues
git add .
git commit -m "chore: Add DECA verification infrastructure"
deca start                    # Begin first DECA session
```

**Key principle:** Install DECA when you have at least one source file, so the baseline and manifests reflect actual code.

### What `deca init` Does Automatically

1. **Installs analysis tools** — dependency-cruiser, madge, knip, ts-prune (if not present)
2. **Scans source directories** — Auto-detects src, app, lib, pages, components, features, modules, packages
3. **Generates manifests** — Creates `CONTEXT.yaml` in each source directory
4. **Creates baseline** — `DECA_BASELINE.json` with module hashes and signatures
5. **Sets up CI** — Creates `.github/workflows/deca.yml` (unless `--no-ci`)
6. **Installs hooks** — Pre-commit and commit-msg hooks (unless `--no-hooks`)
7. **Creates audit log** — `.deca_audit.log` for forensic trail
8. **Detects frameworks** — Auto-excludes framework entry points from orphan detection

---

## Core Features

### 1. 📋 Deterministic Context via `CONTEXT.yaml`

**What it does:**  
Manifests declare what each file imports, exports, uses (databases, APIs, env vars).

**How it works:**
- AST-based import/export extraction using TypeScript compiler API
- Bidirectional reconciliation: Code ↔ Manifest
- Tamper detection via HMAC-SHA256 signatures

**Key Capabilities:**
| Check | Detection Rate |
|-------|---------------|
| Undeclared imports | 99% |
| Missing exports | 99% |
| Baseline tampering | 99% |
| Uncovered files | 100% |

**Example:**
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

---

### 2. 🔄 Workflow Generator from Tables Upstream

**What it does:**  
Auto-discovers workflows by tracing database queries back to their entry points.

**How it works:**
- Scans code for DB query patterns (`.from()`, `.rpc()`, etc.)
- Builds reverse dependency graph
- Generates **Mermaid** diagrams (`.mmd` files)
- Creates interactive HTML explorer

**CLI Commands:**
```bash
deca workflow discover   # Auto-discover all workflows
deca workflow trace src/api/users.ts   # Trace upstream to entry
deca workflow tables     # List all detected tables
```

> **Note:** Field impact analysis has been extracted to its own command: `deca impact` (see Section 6).

**Generated Files:**
- `deca-workflows/DISCOVERY_INDEX.yaml` — All discovered workflows
- `deca-workflows/TABLE_USAGE.yaml` — Database table usage map
- `deca-workflows/[workflow]/diagram.mmd` — **Mermaid flowchart** diagram
- `deca-workflows/[workflow]/AGENT.yaml` — AI context for workflow
- `deca-workflows/[workflow]/USER.md` — Human-readable documentation with embedded Mermaid
- `deca-workflows/workflow-explorer.html` — Interactive HTML viewer (uses Mermaid.js)

**Mermaid Diagram Example:**
```mermaid
flowchart TD
    subgraph WORKFLOW["📦 Calculate All-In Pricing"]
        trigger["🖱️ User Action"]
        step1["Step 1: Validate Product"]
        step2["Step 2: Lookup HS Code"]
        step3["Step 3: Get Carrier Rates"]
        step4["Step 4: Calculate Duties"]
        step5["Step 5: Compute Price"]
        result["✅ Display Total"]
        
        trigger --> step1 --> step2 --> step3 --> step4 --> step5 --> result
    end
    
    style step5 fill:#ff6b6b,stroke:#c92a2a
```

**Two Views:**
| View | Audience | Contents | Output |
|------|----------|----------|--------|
| **User View** | Business users | Named steps, business terms, ordered flow | Mermaid flowchart |
| **Agent View** | AI/Developers | Full paths, table details, import graph | YAML + Mermaid |

**Interactive Explorer:**
- `workflow-explorer.html` loads Mermaid.js from CDN
- Toggle between User and Agent views
- Click nodes for detailed context
- Export to SVG/PNG

---

### 3. 📓 Coding Sessions with `DEV_LOG.yaml`

**What it does:**  
Development journal alongside manifests for **session continuity and context preservation**. Helps AI agents understand what was worked on previously, why decisions were made, and what to work on next.

**Note:** DEV_LOG is for tracking and documentation, not for automated task execution. It provides context to the next AI session, not instructions.

**Key Components:**
```yaml
# DEV_LOG.yaml
module:
  path: src/features/auth
  name: Authentication Module

current_state:
  status: stable  # stable | in-progress | needs-review | deprecated
  last_updated: "2025-12-29T10:30:00Z"
  description: "Handles user auth with OAuth"

sessions:
  - id: "20251229_103052_A7B2"
    date: "2025-12-29"
    category: feature  # feature | upgrade | debug | refactor | fix | plan | docs
    description: "Add Google OAuth"
    reasoning: "Chose NextAuth pattern for token refresh"
    handoff_notes: "Need Apple OAuth next"
    outcome:
      reconcile_passed: true
      files_added: 1
      files_modified: 2

decisions:
  - date: "2025-12-29"
    decision: "Use JWT for sessions"
    rationale: "Stateless scaling, reduced DB load"
    alternatives_considered:
      - "Database sessions (rejected: scaling)"

known_issues:
  - id: DEBT-001
    severity: medium  # low | medium | high | critical
    description: "OAuth callback URL hardcoded"
    suggested_fix: "Move to env var"

roadmap:
  - priority: high
    feature: "Add Apple OAuth"
```

**Session Categories:**
| Category | Use Case |
|----------|----------|
| `feature` | Adding new functionality |
| `upgrade` | Improving existing code |
| `debug` | Fixing bugs |
| `refactor` | Restructuring code |
| `fix` | Quick patches |
| `plan` | Architecture planning |
| `docs` | Documentation |

**CLI Commands:**
```bash
deca log show src           # View module log
deca log show --all         # View all logs
deca log init src --name "Core Module"
deca log decision "Use JWT" --rationale "Stateless scaling"
deca log debt "Hardcoded URL" --severity medium --fix "Use env var"
```

---

### 4. 🔍 Best Practices Audit

**What it does:**  
Scans codebase for security vulnerabilities and quality issues.

**Audit Categories:**
| Category | Examples |
|----------|----------|
| **Security** | SQL injection, XSS, OWASP patterns |
| **Quality** | Code complexity, duplication |
| **Performance** | N+1 queries, memory leaks |
| **Maintainability** | File size, circular deps, hot files |

**Built-in Rules:**
- `sql-injection.ts` — SQL injection patterns
- `owasp-patterns.ts` — OWASP Top 10 vulnerabilities  
- `modularization.ts` — Code organization checks
- `security-enhanced.ts` — Regression prevention for fixed vulnerabilities
- `security-headers.ts` — Missing security headers, CORS misconfig
- `database-security.ts` — Hardcoded credentials, connection security

**CLI Commands:**
```bash
deca audit                       # Run full audit (auto-saves to .deca/audits/)
deca audit rules                 # List all available audit rules
deca audit cleanup               # Remove old reports (keeps last 5)
deca audit --category security   # Security rules only
deca audit --json                # JSON output format
deca audit --no-save             # Run without saving report
deca audit --output custom.md    # Custom output path
```

**Report Management:**
- Reports automatically saved to `.deca/audits/` directory
- Filename format: `audit_YYYY-MM-DD_HHMM.md`
- Auto-cleanup keeps last 5 reports
- Directory is gitignored by default

**Output:**
```
╔════════════════════════════════════════╗
║          DECA AUDIT REPORT             ║
╠════════════════════════════════════════╣
║  Critical: 0  Warning: 118  Info: 73   ║
║  Files Scanned: 66  Rules Applied: 45  ║
╚════════════════════════════════════════╝

WARNING:
  MOD-001 | src/engine.ts:1
    File has 4514 lines (recommended max: 500)
    FIX: Split into smaller, focused modules
    
📄 Report saved: .deca/audits/audit_2025-12-30_2150.md
🧹 Cleaned up 2 old report(s)
```

---

### 5. 🛡️ Sandbox Mode

**What it does:**  
Isolated development environment for safe AI-assisted changes.

**How it works:**
1. Creates git worktree for isolation
2. AI works in sandbox without affecting main branch
3. Human reviews diff before merging
4. Discard or merge based on review

**Workflow:**
```
┌────────────────────────────────────────────────────────┐
│                   SANDBOX WORKFLOW                      │
├────────────────────────────────────────────────────────┤
│                                                         │
│  deca start                                             │
│     └─► Creates sandbox worktree                        │
│     └─► Generates session ID                            │
│                                                         │
│  [AI works in sandbox]                                  │
│     └─► Changes isolated from main branch               │
│                                                         │
│  deca review                                            │
│     └─► Shows diff of all changes                       │
│                                                         │
│  deca merge  OR  deca discard                           │
│     └─► Apply changes  OR  Throw away                   │
│                                                         │
│  deca end                                               │
│     └─► Session recorded in DEV_LOG                     │
│                                                         │
└────────────────────────────────────────────────────────┘
```

**CLI Commands:**
```bash
deca start                 # Start in sandbox (default)
deca start --direct        # Skip sandbox (trusted changes)
deca review                # Review sandbox changes
deca merge                 # Apply to main branch
deca discard               # Throw away changes
deca end                   # End session
```

---

### 6. 🗄️ Database Impact Analysis

**What it does:**  
Analyzes the impact of database field changes **before** migrations. Answers: *"If I change this field, what breaks?"*

**Why it matters:**
- Schema migrations are high-risk operations
- AI agents often propose field renames without understanding impact
- Manual grep doesn't catch all patterns (Supabase, Prisma, raw SQL)

**How it works:**
1. Scans all source files for database query patterns
2. Detects which functions read/write specific fields
3. Calculates risk level based on usage count
4. Provides migration advice

**CLI Commands:**
```bash
deca impact users.email          # Analyze single field
deca impact products.*           # Analyze all fields in table  
deca impact --report             # Full database impact report
```

**Example Output:**
```
╔════════════════════════════════════════════════════════════════╗
║           DATABASE FIELD IMPACT ANALYSIS                       ║
╚════════════════════════════════════════════════════════════════╝

🔍 Analyzing impact of: users.email

📖 READ BY (4 locations):
   ├── getUser() in src/api/users.ts:42
   ├── validateSession() in src/auth/session.ts:18
   ├── sendNotification() in src/services/notify.ts:55
   ├── formatUserProfile() in src/components/Profile.tsx:23

✏️  WRITTEN BY (2 locations):
   ├── createUser() in src/api/users.ts:78
   ├── updateProfile() in src/api/profile.ts:34

📁 AFFECTED FILES (4):
   ├── src/api/users.ts
   ├── src/auth/session.ts
   ├── src/services/notify.ts
   ├── src/components/Profile.tsx

🚨 RISK LEVEL: HIGH

────────────────────────────────────────────────────────────────
💡 MIGRATION ADVICE:
   If renaming/removing this field:
   1. Update all READ locations first
   2. Update all WRITE locations
   3. Run migration
   4. Deploy
```

**Risk Level Calculation:**
| Usage Count | Risk Level |
|-------------|------------|
| 1 location | 🟢 LOW |
| 2-4 locations | 🟡 MEDIUM |
| 5-9 locations | 🟠 HIGH |
| 10+ locations | 🔴 CRITICAL |

**Real-World Use Cases:**

| Use Case | Command | Benefit |
|----------|---------|---------|
| **Schema Migration** | `deca impact users.email` | Know what to update before renaming |
| **GDPR Compliance** | `deca impact customers.phone` | Audit where PII is used |
| **Debugging Data Issues** | `deca impact orders.total` | Find rogue writes |
| **Refactoring Assessment** | `deca impact products.*` | Assess table coupling |
| **API Deprecation** | `deca impact legacy_field` | Plan breaking changes |

**Detection Patterns:**
| ORM/Pattern | Example | Detected? |
|-------------|---------|-----------|
| Supabase | `.from('users').select('email')` | ✅ |
| Prisma | `prisma.users.findMany({ select: { email: true } })` | ✅ |
| Raw SQL | `SELECT email FROM users` | ✅ |
| Drizzle | Similar patterns | ✅ |

**Safe Migration Pattern (Recommended):**
```
1. Add new field (e.g., users.primary_email)
2. Dual-write to both fields
3. Update all reads to use new field (use impact analysis)
4. Remove old field
```

---

## Implementation

### CLI Commands (Not Public Yet)

**Status:** ✅ Implemented  
**Location:** `deca-extension/src/cli.ts`

#### Project Setup Commands

| Command | Description |
|---------|-------------|
| `deca new <name>` | Create a new project with DECA pre-configured. Scaffolds directory structure, initializes git, creates baseline and manifests. Options: `--template react\|next\|express\|node` |
| `deca init` | Initialize DECA in an existing project. Installs analysis tools, scans source directories, generates CONTEXT.yaml manifests, creates baseline, sets up CI and git hooks. Options: `--no-ci`, `--no-hooks` |
| `deca install` | Full regeneration of all DECA files. Recreates baseline from scratch, regenerates all manifests, updates hooks. Use when upgrading DECA or manifests have drifted significantly. |
| `deca update` | Incremental update of baseline. Faster than install—only updates changed modules. Use for refreshing stale baseline (>24h warning). |
| `deca uninstall` | **Remove DECA from project.** Deletes: `DECA_BASELINE.json`, `.deca_baseline.sha256`, `.deca_audit.log`, `.deca_session.json`, `.dependency-cruiser.js`, `deca.config.json`, all `CONTEXT.yaml` files, all `DEV_LOG.yaml` files, `AGENT.md`, git hooks. **Preserves user rules:** Only removes DECA-appended section from `.cursorrules` (between markers), keeping any user-defined rules. |

#### Verification Commands

| Command | Description |
|---------|-------------|
| `deca reconcile` | **Core verification command.** Compares code against manifest claims. Checks: imports match declarations, exports match claims, no undeclared dependencies, file coverage, baseline integrity. Options: `--strict` (warnings become errors) |
| `deca status` | Show current DECA status: installed?, baseline exists?, active session?, module count, issue count, manifest count. |

#### Session Commands (Sandbox by Default)

| Command | Description |
|---------|-------------|
| `deca start` | Start a coding session in sandbox mode (git worktree). Creates isolated environment, generates session ID, captures file hashes. Options: `--direct` (skip sandbox), `--description "..."`, `--category feature\|debug\|...` |
| `deca end` | End current session. Runs final reconcile, generates session report, records outcome in DEV_LOG (if exists), cleans up session state. |
| `deca review` | Review changes made in sandbox. Shows diff of all modified files compared to main branch. |
| `deca merge` | Apply sandbox changes to main branch. Merges worktree back, preserves commit history. |
| `deca discard` | Discard all sandbox changes. Removes worktree, returns to clean state. |

#### Automation Commands

| Command | Description |
|---------|-------------|
| `deca hooks` | Install git hooks. Creates `pre-commit` (runs reconcile before commit) and `commit-msg` (validates session ID format). |
| `deca ci` | Generate GitHub Actions workflow. Creates `.github/workflows/deca.yml` that runs reconcile on every PR. |

#### Analysis Commands

| Command | Description |
|---------|-------------|
| `deca tools` | Check which analysis tools are installed. Shows: dependency-cruiser, madge, knip, ts-prune. Options: `--install` (install missing tools) |
| `deca analyze` | Run full analysis with all available tools. Executes: dep-cruiser for import violations, madge for circular deps, knip for unused code. |
| `deca audit` | Run security & quality audit. Auto-saves to `.deca/audits/`, auto-cleans old reports (keeps last 5). Options: `--category`, `--json`, `--no-save`, `--output <file>` |
| `deca audit rules` | List all available audit rules grouped by category. |
| `deca audit cleanup` | Manually remove old audit reports (keeps last 5 in `.deca/audits/`). |

#### Workflow & Data Lineage Commands

| Command | Description |
|---------|-------------|
| `deca workflow discover` | Auto-discover workflows by scanning code for database queries (`.from()`, `.rpc()`). Traces queries back to entry points (pages, API routes). Generates Mermaid diagrams. |
| `deca workflow trace <file>` | Trace a specific file upstream to its entry point. Shows the dependency chain from file → callers → entry point. |
| `deca workflow tables` | List all detected database tables and which files access them. Shows read/write operations per table. |
| `deca impact <table.field>` | **Database Field Impact Analysis.** Analyze impact of changing a field before migrations. Shows: files that read/write the field, risk level (LOW/MEDIUM/HIGH/CRITICAL), migration advice. |
| `deca impact <table>.*` | Analyze all fields in a table. |
| `deca impact --report` | Generate full database impact report showing all tables and high-risk fields. |
| `deca field-impact <table.column>` | (Legacy) Same as `deca impact`. |

#### DEV_LOG Commands

| Command | Description |
|---------|-------------|
| `deca log show <path>` | Show development log for a module. Displays: current state, session history, decisions, known issues, roadmap. |
| `deca log show --all` | Show all DEV_LOG files across the project. |
| `deca log init <path>` | Initialize DEV_LOG.yaml for a module. Creates fresh log with module info and empty session history. Options: `--name "Module Name"` |
| `deca log decision "<decision>"` | Add an architecture decision record. Options: `--rationale "Why this was chosen"` |
| `deca log debt "<issue>"` | Add a tech debt / known issue entry. Options: `--severity low\|medium\|high\|critical`, `--fix "Suggested fix"` |

#### Recipe Commands (v0.8.0+)

| Command | Description |
|---------|-------------|
| `deca recipe` | List all available recipes with descriptions. |
| `deca recipe morning` | **Morning routine:** status → reconcile → pending tasks |
| `deca recipe evening` | **End of day:** reconcile strict → audit → status |
| `deca recipe full` | **Full verification:** reconcile → audit → tools check → status |
| `deca recipe quick` | **Quick check:** status → reconcile (fast feedback) |

#### Update Commands (v0.8.0+)

| Command | Description |
|---------|-------------|
| `deca update` | Update DECA CLI to latest version |
| `deca update check` | Check for available updates without installing |
| `deca --version` | Show current DECA version |

---

### VS Code Extension Commands (Not Public Yet)

**Status:** ✅ Implemented  
**Location:** `deca-extension/src/extension.ts`

| Command (Cmd+Shift+P) | Description |
|----------------------|-------------|
| `DECA: Install` | Initialize or regenerate DECA in workspace. Same as `deca init` but with UI feedback. |
| `DECA: Reconcile` | Run verification. Shows results in output panel with clickable file links. |
| `DECA: Start Session` | Start a coding session. Prompts for description, creates sandbox. |
| `DECA: End Session` | End current session. Shows summary of changes and violations. |
| `DECA: Status` | Show DECA status in sidebar panel. |
| `DECA: Uninstall from Project` | **Remove all DECA files.** Prompts for confirmation before deleting. |

#### Extension Features

| Feature | Description |
|---------|-------------|
| **Status Bar** | Shows DECA status: ✅ (reconciled), ⚠️ (warnings), ❌ (errors), 🔄 (session active) |
| **Sidebar Panel** | DECA dashboard with quick actions, session info, recent logs |
| **CodeLens** | Shows inline indicators above imports: declared ✓, undeclared ⚠️ |
| **Quick Actions** | Click to add missing import to manifest |
| **Diagnostics** | Underlines issues in editor (undeclared imports, orphaned files) |
| **Webview Workflow Viewer** | Interactive Mermaid diagram viewer for discovered workflows |

---

### Auto-Generation of AI Rules

**Status:** ✅ Implemented  
**Location:** `scripts/generate-ai-rules.ts`, `deca-extension/src/DecaEngine.ts`

DECA automatically generates and updates AI assistant rules files during `deca init` and `deca install`. Rules are **prepended** (not overwritten), preserving any existing user-defined rules.

| File | AI Assistant | How Updated |
|------|--------------|-------------|
| `.cursorrules` | Cursor | Prepends DECA block with markers; uninstall removes only DECA section |
| `CLAUDE.md` | Claude Code | Prepends DECA block with markers; uninstall removes only DECA section |
| `.aider` | Aider | Prepends DECA block with markers; uninstall removes only DECA section |
| `.github/copilot-instructions.md` | GitHub Copilot | Prepends DECA block with separator; uninstall removes only DECA section |

**DECA Block Markers (`.cursorrules`):**
```markdown
# ═══════════════════════════════════════════════════════════════════════════
# DECA PROTOCOL RULES (Auto-generated - Do not edit this section)
# Regenerate with: npm run deca:rules
# ═══════════════════════════════════════════════════════════════════════════

... DECA rules ...

# ═══════════════════════════════════════════════════════════════════════════
# END DECA PROTOCOL RULES
# ═══════════════════════════════════════════════════════════════════════════
```

**What Gets Generated:**
- Architecture type detection (layered, feature-based, etc.)
- Module list with types
- Cross-module rules (what can import what)
- Mandatory workflow instructions for AI
- Quick command reference

**CLI Command:**
```bash
npm run deca:rules   # Regenerate all AI rules files
```

---

### Migration Protocol (Auto-Injected)

DECA automatically injects **migration safety instructions** into all AI rules files. This ensures agents always run impact analysis before proposing database schema changes.

**What Gets Injected:**

```markdown
## 🗄️ MIGRATION PROTOCOL (MANDATORY)

Before proposing ANY database schema change:

1. Run impact analysis:
   deca impact <table>.<field>

2. Include results in your response:
   - Files affected
   - Risk level
   - Suggested update order

3. If risk is HIGH or CRITICAL:
   - Propose migration in phases
   - List breaking changes explicitly

4. NEVER propose migration without impact analysis
```

**How It Works:**

```
┌─────────────────────────────────────────────────────────────────┐
│  User: "Rename users.email to users.primary_email"              │
│                                                                 │
│  Agent: (sees MIGRATION PROTOCOL in .cursorrules)               │
│     └─► Runs: deca impact users.email                           │
│     └─► Gets: 8 reads, 2 writes, HIGH risk                      │
│                                                                 │
│  Agent Response:                                                │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │ ⚠️ HIGH RISK MIGRATION                                    │  │
│  │                                                           │  │
│  │ Impact Analysis:                                          │  │
│  │   users.email — 8 reads, 2 writes (6 files)               │  │
│  │                                                           │  │
│  │ Affected Files:                                           │  │
│  │   • src/auth/login.ts (read)                              │  │
│  │   • src/api/users.ts (read, write)                        │  │
│  │   • ...                                                   │  │
│  │                                                           │  │
│  │ RECOMMENDED: Phased migration                             │  │
│  │   Phase 1: Add users.primary_email, dual-write            │  │
│  │   Phase 2: Update all reads                               │  │
│  │   Phase 3: Remove users.email                             │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

### Migration Detection System (Listening Agent)

**Status:** ✅ Implemented  
**Version:** 0.7.0

DECA implements a multi-layer "listening" system that automatically detects when migrations are being proposed and suggests running impact analysis. This prevents AI agents from making schema changes without understanding their impact.

#### Layer 1: Enhanced AI Rules (Passive Detection)

**Files:** `.cursorrules`, `CLAUDE.md`, `.aider`, `.github/copilot-instructions.md`

Injected keywords that trigger AI self-awareness:

```markdown
## 🚨 MIGRATION AUTO-DETECTION (CRITICAL)

### Keywords That REQUIRE Impact Analysis BEFORE Proceeding

If you are about to write ANY of these, STOP and run deca impact FIRST:

#### SQL Keywords:
- ALTER TABLE, ADD COLUMN, DROP COLUMN, RENAME COLUMN
- CREATE TABLE, DROP TABLE
- ADD INDEX, DROP INDEX

#### ORM/Framework Keywords:
- schema.prisma changes
- createTable, dropTable, addColumn, removeColumn

#### Trigger Words:
- rename, change field, update column
- add field, new column, extend schema
- remove, delete field, drop column
- migrate, migration, schema change
```

**How it works:** AI agents see these rules and self-check before proposing migrations.

---

#### Layer 2: Git Pre-Commit Hook (Active Blocking)

**File:** `hooks/pre-commit`

Detects migrations in staged files and prompts for impact analysis:

```
═══════════════════════════════════════════════════════════════
 DECA PRE-COMMIT VERIFICATION
═══════════════════════════════════════════════════════════════

🗄️  Checking for database migrations...

═══════════════════════════════════════════════════════════════
 🗄️  DATABASE MIGRATION DETECTED
═══════════════════════════════════════════════════════════════

Migration files staged:
   ├── migrations/001_add_email.sql

╔════════════════════════════════════════════════════════════╗
║         ⚠️  IMPACT ANALYSIS RECOMMENDED                    ║
╠════════════════════════════════════════════════════════════╣
║  Before committing migrations, run:                        ║
║    deca impact <table>.<field>                             ║
╚════════════════════════════════════════════════════════════╝

Options:
  1. Run impact analysis and review results
  2. Continue anyway: DECA_IMPACT_ANALYZED=true git commit ...
  3. Bypass hook: git commit --no-verify

Continue without impact analysis? (y/N)
```

**Detection patterns:**
- `migrations/`, `db/migrate/`, `supabase/migrations/`
- `schema.prisma`, `*.migration.ts`, `*.sql`
- SQL keywords in file diffs: `ALTER TABLE`, `ADD COLUMN`, etc.

---

#### Layer 3: VS Code Extension (Real-Time Diagnostics)

**File:** `deca-extension/src/extension.ts`

Features:
- **Diagnostics Collection**: Underlines migration keywords with warnings
- **File Open Warning**: Shows notification when migration file is opened
- **Impact Analysis Button**: Added to sidebar for quick access
- **Inline Hints**: CodeLens shows affected tables

**Diagnostic Example:**
```
🗄️ Schema change detected: "ALTER TABLE". Run: deca impact users.*
```

**Sidebar Button:**
```
🗄️ Impact Analysis
```

---

#### Layer 4: MCP Server (AI Agent Integration)

**Directory:** `mcp-servers/deca-watcher/`

A Model Context Protocol server that AI agents can query directly:

**Tools:**
| Tool | Description |
|------|-------------|
| `check_pending_migrations` | Check if there are pending migrations needing analysis |
| `analyze_field_impact` | Run impact analysis for a field (e.g., `users.email`) |
| `list_tables` | List all detected tables with usage stats |
| `migration_check` | Check if text contains migration keywords |
| `mark_migration_analyzed` | Mark a migration as having been reviewed |

**Resources:**
| URI | Description |
|-----|-------------|
| `deca://migrations/pending` | JSON list of pending migration files |
| `deca://tables/usage` | JSON table usage statistics |

**Configuration (Cursor `~/.cursor/mcp.json`):**
```json
{
  "mcpServers": {
    "deca-watcher": {
      "command": "node",
      "args": ["/path/to/mcp-servers/deca-watcher/dist/index.js"],
      "env": {
        "DECA_WORKSPACE": "/path/to/project"
      }
    }
  }
}
```

**Example Interaction:**
```
Agent: Let me check for pending migrations first...

→ check_pending_migrations

⚠️ 1 pending migration(s):

- migrations/001_add_email.sql (created)
  Tables: users
  Impact analyzed: No

🚨 1 migration(s) need impact analysis!

Agent: I'll analyze the impact before proceeding...

→ analyze_field_impact { "fieldSpec": "users.email" }

🗄️ Impact Analysis: users.email

🟠 Risk Level: HIGH

📖 READ BY (6 locations):
   ├── getUser() in src/api/users.ts:42
   ...

Agent: This is a high-risk change. I recommend a phased migration...
```

---

#### Migration Detection Summary

| Layer | Type | When | Reliability |
|-------|------|------|-------------|
| **AI Rules** | Passive | AI reads rules on load | Medium (AI discretion) |
| **Git Hook** | Active | On commit | High (blocks commit) |
| **VS Code** | Real-time | On file edit/open | High (visual feedback) |
| **MCP Server** | Interactive | AI queries proactively | Highest (AI integration) |

**Recommended Setup:**
1. Enable all 4 layers for maximum coverage
2. Git hook ensures nothing slips through
3. MCP server gives AI direct access to impact analysis
4. VS Code provides immediate developer feedback

---

### NPM Scripts Reference

**Location:** Root `package.json`

| Script | Description |
|--------|-------------|
| `deca:init` | Initialize DECA in project |
| `deca:reconcile` | Run reconciliation check |
| `deca:reconcile:fix` | Reconcile with auto-fix |
| `deca:reconcile:full` | Full reconciliation with all checks |
| `deca:verify` | Verify DECA compliance (reconcile + compliance check) |
| `deca:verify:strict` | Strict mode (any violation = error) |
| `deca:verify:last-commit` | Verify changes from last commit |
| `deca:bootstrap` | Bootstrap DECA for existing codebase with violations |
| `deca:ledger` | Generate master ledger (`codebase_context.yaml`) |
| `deca:rules` | Generate AI rules files |
| `deca:routes` | Analyze API routes |
| `deca:workflows` | Discover and generate workflows |
| `deca:taskmaster` | Run taskmaster session |
| `deca:install-hooks` | Install git hooks |
| `deca:post-session` | Post-session cleanup |
| `deca:uninstall` | Remove DECA from project |

**Analysis Scripts:**
| Script | Description |
|--------|-------------|
| `analyze` | Run all analysis tools |
| `analyze:deps` | dependency-cruiser rules check |
| `analyze:deps:json` | deps output as JSON |
| `analyze:deps:graph` | deps output as SVG graph |
| `analyze:circular` | madge circular dependency check |
| `analyze:circular:json` | circular deps as JSON |
| `analyze:circular:graph` | circular deps as SVG |
| `analyze:orphans` | madge orphan file detection |
| `analyze:unused` | knip unused code detection |
| `analyze:unused:json` | unused code as JSON |
| `analyze:ts-prune` | TypeScript unused exports |
| `analyze:patterns` | ast-grep pattern violations |

---

### Standalone Scripts (`scripts/` folder)

| Script | Description |
|--------|-------------|
| `deca-bootstrap.ts` | First-time setup for existing codebases. Runs all analysis tools, captures existing violations as baseline, generates `DECA_FINDINGS.md` for triage. |
| `deca-reconcile.ts` | Standalone reconciliation script |
| `deca-reconcile-full.ts` | Full reconciliation with all modules |
| `generate-ai-rules.ts` | Generates `.cursorrules`, `CLAUDE.md`, `.aider`, `.github/copilot-instructions.md` |
| `generate-ledger.ts` | Creates `codebase_context.yaml` (master ledger) aggregating all manifests |
| `deca-workflow.ts` | Workflow discovery and data lineage tracing |
| `analyze-codebase.ts` | Combined analysis runner (madge, dep-cruiser, knip, ts-prune) |
| `analyze-routes.ts` | API route analyzer (consumers, providers, orphan routes) |
| `verify-deca-compliance.ts` | Post-task verification against baseline |
| `deca-taskmaster.ts` | Session planning and task management |
| `install-hooks.sh` | Git hooks installer |
| `deca-post-session.sh` | Post-session cleanup script |

---

### Git Hooks (`hooks/` folder)

| Hook | Trigger | Actions |
|------|---------|---------|
| `pre-commit` | Before every commit | 1. Runs `deca:reconcile` (blocks if books don't balance) <br> 2. Runs `deca:verify` (blocks if new violations detected) |
| `commit-msg` | After commit message written | Validates session ID format: `[DECA-XXXXXXXX]`. Allows bypass with `[HUMAN]` prefix for human-only commits. |

**Error Messages:**
```
❌ COMMIT BLOCKED: BOOKS DON'T BALANCE
   The ledger (CONTEXT.yaml) doesn't match the cash (actual code).

❌ COMMIT BLOCKED: MISSING SESSION ID
   Every commit must include a DECA session ID for audit trail.
   Required format: [DECA-XXXXXXXX] Your commit message here
```

---

### Templates (`templates/` folder)

| Template | Purpose |
|----------|---------|
| `CONTEXT.yaml.example` | Example manifest structure |
| `ai-system-prompt.md` | Handlebars template for AI prompts (fills in permissions, dependencies, constraints) |
| `dependency-cruiser.js` | Default dep-cruiser config |
| `github-workflow.yml` | CI workflow template |
| `knip.json` | knip configuration |

---

## Supporting Infrastructure

### Analysis Tools Integration

| Tool | Purpose | Status |
|------|---------|--------|
| **dependency-cruiser** | Import rules, architectural verification | ✅ Integrated |
| **madge** | Circular dependency detection | ✅ Integrated |
| **knip** | Unused code detection | ✅ Integrated |
| **ts-prune** | Unused TypeScript exports | ✅ Integrated |

### Git Hooks

| Hook | Trigger | Action |
|------|---------|--------|
| `pre-commit` | Every commit | Runs `deca reconcile` |
| `commit-msg` | Every commit | Validates session ID format |

### CI/CD

**GitHub Actions workflow included:**
```yaml
name: DECA Verification
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - run: deca reconcile --strict
```

### CODEOWNERS Protection

```
DECA_BASELINE.json @team-leads
**/CONTEXT.yaml @team-leads
**/DEV_LOG.yaml @team-leads
```

---

## File Structure

```
accounting-based-coding/
├── deca-extension/              # VS Code extension & CLI
│   ├── src/
│   │   ├── cli.ts               # CLI implementation (30+ commands)
│   │   ├── DecaEngine.ts        # Core verification engine (4500+ lines)
│   │   ├── DevLog.ts            # DEV_LOG manager
│   │   ├── extension.ts         # VS Code extension
│   │   ├── ToolIntegration.ts   # External tool integration
│   │   ├── types.ts             # Type definitions
│   │   └── audit/               # Audit system
│   │       ├── DecaAudit.ts     # Audit runner
│   │       ├── AuditReport.ts   # Report generator
│   │       └── rules/           # Audit rules
│   │           ├── sql-injection.ts
│   │           ├── owasp-patterns.ts
│   │           └── modularization.ts
│   ├── docs/
│   │   ├── USER_GUIDE.md
│   │   ├── DECA_PROMISE_v070.md
│   │   ├── DECA_TECHNICAL_REPORT_v070.md
│   │   └── PRESS_RELEASE_v070.md
│   └── dist/                    # Compiled extension
├── scripts/                     # Standalone utility scripts
│   ├── analyze-codebase.ts      # Combined analysis runner
│   ├── analyze-routes.ts        # API route analyzer
│   ├── deca-bootstrap.ts        # First-time setup for existing codebases
│   ├── deca-post-session.sh     # Post-session cleanup
│   ├── deca-reconcile.ts        # Standalone reconcile
│   ├── deca-reconcile-full.ts   # Full reconciliation
│   ├── deca-taskmaster.ts       # Session planning
│   ├── deca-workflow.ts         # Workflow discovery engine
│   ├── deca-workflows.ts        # Workflow commands
│   ├── generate-ai-rules.ts     # AI rules file generator
│   ├── generate-ledger.ts       # Master ledger generator
│   ├── install-hooks.sh         # Git hooks installer
│   └── verify-deca-compliance.ts # Post-task verification
├── hooks/                       # Git hooks
│   ├── pre-commit               # Blocks non-reconciled commits
│   └── commit-msg               # Validates session ID
├── templates/                   # Configuration templates
│   ├── CONTEXT.yaml.example     # Manifest template
│   ├── ai-system-prompt.md      # Handlebars AI prompt template
│   ├── dependency-cruiser.js    # dep-cruiser config
│   ├── github-workflow.yml      # CI template
│   └── knip.json                # knip config
├── mcp-servers/                 # Model Context Protocol servers
│   └── deca-watcher/            # Migration detection MCP server
│       ├── src/
│       │   └── index.ts         # MCP server implementation
│       ├── package.json
│       ├── tsconfig.json
│       └── README.md
├── src/                         # Example source (self-application)
│   ├── CONTEXT.yaml             # Example manifest
│   └── DEV_LOG.yaml             # Example dev log
├── AGENT.md                     # AI agent instructions
├── CLAUDE.md                    # Claude-specific rules
├── DECA_AUDIT_REPORT_2025-12-22_0327.md  # Comprehensive audit
├── DECA_BASELINE.json           # Truth ledger
├── DECA_CHECKLIST.md            # Implementation checklist
├── DECA_PROTOCOL.md             # Protocol documentation
├── DECA_VALUE_PROPOSITION.md    # Value documentation
└── README.md
```

---

## Advanced Configuration

### `deca.config.json` Options

```json
{
  "sourceRoots": ["src", "app", "lib"],
  "exclude": ["**/*.test.ts", "**/__tests__/**"],
  "manifestLocation": "colocated",
  "securityLevel": "standard",
  "importExtraction": "ast",
  "requireFullCoverage": true,
  
  "orphanDetection": {
    "enabled": true,
    "entryPoints": ["src/index.ts"],
    "detectFrameworks": true,
    "treatAsError": false
  },
  
  "hotFileThreshold": 5,
  "maxManifestAge": 24,
  
  "hotFileRisk": {
    "useChangeFrequency": true,
    "changeWindowDays": 30,
    "importerWeight": 0.4,
    "changeWeight": 0.6
  },
  
  "databaseTracking": {
    "enabled": true,
    "patterns": {
      "rpc": "\\.rpc\\(['\"`]([^'\"`]+)['\"`]",
      "table": "\\.from\\(['\"`]([^'\"`]+)['\"`]",
      "invoke": "\\.invoke\\(['\"`]([^'\"`]+)['\"`]"
    }
  },
  
  "externalApiTracking": {
    "enabled": true,
    "patterns": [
      { "name": "Stripe", "pattern": "api\\.stripe\\.com" },
      { "name": "OpenAI", "pattern": "api\\.openai\\.com" }
    ]
  },
  
  "sandbox": {
    "enabled": true,
    "method": "worktree",
    "autoCleanup": true
  },
  
  "ownership": [
    {
      "owner": "src/api/users.ts",
      "tables": ["users", "profiles"],
      "rpc": ["get_user_stats"]
    }
  ]
}
```

### Framework Auto-Detection

DECA auto-detects frameworks to exclude entry points from orphan detection:

| Framework | Entry Patterns | Detection File |
|-----------|----------------|----------------|
| Next.js (App Router) | `**/app/**/page.{ts,tsx}`, `**/app/**/layout.{ts,tsx}` | `next.config.js` |
| Next.js (Pages) | `**/pages/**/*.{ts,tsx}` | `next.config.js` |
| Express/Node | `**/server.{ts,js}`, `**/index.{ts,js}` | — |
| Vite | `**/main.{ts,tsx}` | `vite.config.ts` |
| React (CRA) | `**/index.{ts,tsx}`, `**/App.{ts,tsx}` | — |

---

## Verification Types (All Mismatch Categories)

### Core Verification (v0.4.0+)

| Type | Description | Severity |
|------|-------------|----------|
| `undeclared_import` | Import in code not declared in manifest | Error |
| `unused_declaration` | Declaration in manifest not used in code | Warning |
| `missing_in_code` | File declared in manifest doesn't exist | Warning |
| `manifest_tampered` | Manifest hash changed during session | Error |
| `baseline_tampered` | Baseline file was modified outside DECA | Error |
| `uncovered_file` | Source file has no manifest coverage | Warning/Error |
| `boundary_violation` | File modified outside allowed_to_modify | Warning |
| `dangerous_pattern` | Dangerous runtime pattern (eval, dynamic import) | Warning/Error |

### Code Intelligence (v0.5.0+)

| Type | Description | Severity |
|------|-------------|----------|
| `orphaned_file` | File not imported by any other file (dead code) | Warning |
| `broken_import` | Import references non-existent file | Error |
| `hot_file_modified` | High-coupling file was modified | Warning |
| `stale_manifest` | Manifest references files that no longer exist | Warning |
| `ssot_violation` | Duplicate database/API operations across files | Warning |

### Full Metadata Verification (v0.6.0+)

| Type | Description | Severity |
|------|-------------|----------|
| `export_mismatch` | Export declared in manifest but not in code | Warning |
| `undeclared_export` | Export in code but not declared in manifest | Warning |
| `undeclared_env_var` | Env var used but not declared in manifest | Warning |

---

## Module Metadata (What CONTEXT.yaml Tracks)

### Per-File Information

```yaml
modules:
  - path: "src/api/users.ts"
    type: api
    
    # Exports (what this file provides)
    exports:
      functions:
        - { name: "getUsers", async: true, params: ["userId"], returnType: "Promise<User>" }
      components: []
      hooks: []
      types:
        - { name: "User", kind: "interface" }
      constants:
        - "DEFAULT_PAGE_SIZE"
    
    # Dependencies (what this file needs)
    dependencies:
      internal:
        - "./db"
        - "../utils/auth"
      external:
        - "express"
        - "zod"
    
    # API Endpoints (for route files)
    endpoints:
      - { method: "GET", path: "/api/users" }
      - { method: "POST", path: "/api/users" }
    
    # Database Operations
    database:
      tables: ["users", "profiles"]
      rpc: ["get_user_stats"]
      operations:
        - { type: "select", target: "users" }
        - { type: "insert", target: "profiles" }
    
    # Environment Variables
    envVars:
      - { name: "DATABASE_URL", required: true }
      - { name: "API_TIMEOUT", required: false }
    
    # External API Calls
    externalApis:
      - { api: "Stripe", endpoints: ["/v1/customers"] }
```

---

## Security Audit Rules (OWASP Coverage)

### Built-in Security Rules

| Category | Rule ID | Description |
|----------|---------|-------------|
| **Injection** | `SQL-001` | SQL injection via string concatenation |
| **Injection** | `SQL-002` | Raw query execution |
| **Injection** | `OWASP-A03-001` | Dangerous HTML (XSS via innerHTML) |
| **Injection** | `OWASP-A03-002` | Command injection (exec with variables) |
| **Injection** | `OWASP-A03-003` | eval() or Function() constructor |
| **Crypto** | `OWASP-A02-001` | Weak hash (MD5, SHA1) |
| **Crypto** | `OWASP-A02-002` | Weak cipher (DES, RC4) |
| **Crypto** | `OWASP-A02-003` | Hardcoded secrets/API keys |
| **Config** | `OWASP-A05-001` | CORS wildcard origin |
| **Config** | `OWASP-A05-002` | Debug mode enabled |
| **Auth** | `OWASP-A07-001` | Plaintext password comparison |
| **Auth** | `OWASP-A07-002` | JWT "none" algorithm |
| **Logging** | `OWASP-A09-001` | Sensitive data in logs |
| **Logging** | `OWASP-A09-002` | Empty catch blocks |

### Modularization Rules

| Rule ID | Description |
|---------|-------------|
| `MOD-001` | File too large (>500 lines) |
| `MOD-002` | Too many imports (>15) |
| `MOD-003` | Circular dependency potential |

---

## Benefits

### For Non-Technical Founders

| Benefit | How DECA Helps |
|---------|----------------|
| **Trust but verify** | AI claims are checked against reality |
| **No hallucinations** | Deterministic verification (AST, not AI) |
| **Audit trail** | Session IDs link commits to AI conversations |
| **Context preservation** | DEV_LOG maintains knowledge across sessions |
| **Boundary enforcement** | AI can only modify allowed files |

### For Development Teams

| Benefit | How DECA Helps |
|---------|----------------|
| **Dependency visibility** | Know exactly what each file imports/exports |
| **Architecture enforcement** | CI blocks PRs that violate rules |
| **Dead code detection** | Orphan files flagged automatically |
| **High-coupling alerts** | Hot files identified before they become problems |
| **Database lineage** | Track which files touch which tables |

### For AI Agents

| Benefit | How DECA Helps |
|---------|----------------|
| **Clear boundaries** | Manifests define allowed modifications |
| **Accurate context** | CONTEXT.yaml is verified, not hallucinated |
| **Session continuity** | DEV_LOG provides previous session context |
| **Handoff notes** | Know what was worked on and what's next |
| **Workflow understanding** | Auto-discovered data flows |

---

## Limitations

### Language Support

| Language | Support | Notes |
|----------|---------|-------|
| TypeScript | ✅ Full | AST parsing via TypeScript Compiler API |
| JavaScript | ✅ Full | Same as TypeScript |
| TSX/JSX | ✅ Full | React component support |
| Python | ❌ Not yet | Planned via tree-sitter |
| Go | ❌ Not yet | Planned |
| Rust | ❌ Not yet | Planned |

### Verification Limitations

| What | Limitation |
|------|------------|
| **Import detection** | Variable-based dynamic imports cannot be resolved |
| **Security scanning** | Pattern-based, not semantic (won't catch obfuscated issues) |
| **Database tracking** | Regex-based, requires standard patterns (`.from()`, `.rpc()`) |
| **Orphan detection** | May have false positives for framework entry points |
| **Hot file detection** | Based on import count, not actual change frequency |

### Operational Limitations

| What | Limitation |
|------|------------|
| **Full analysis** | Requires npm tools installed (dep-cruiser, madge, etc.) |
| **Git worktree sandbox** | Requires git repository |
| **CI enforcement** | Requires GitHub Actions (or similar) |
| **Manifest accuracy** | Only as good as what tools can extract |

### Trust Model Limitations

| DECA Trusts | DECA Does NOT Trust |
|-------------|---------------------|
| Manifest files you commit | AI-generated claims |
| Baseline you generate | Code correctness |
| Entry point declarations | Business logic |
| DEV_LOG entries you create | External dependencies |

---

## What DECA Verifies vs. What It Doesn't

### ✅ DECA DOES

| Capability | Mechanism |
|------------|-----------|
| Import/export matching | AST parsing via TypeScript Compiler API |
| Bidirectional drift detection | Code ↔ Manifest reconciliation |
| Manifest tampering | HMAC-SHA256 signatures |
| Baseline tampering | Separate .sha256 hash file |
| File coverage | Baseline comparison |
| Orphan detection | Reverse dependency graph (madge) |
| Hot file detection | Dependent count + change frequency |
| Circular dependencies | madge integration |
| Unused exports | knip, ts-prune integration |
| Workflow tracing | DB query pattern matching |
| Session continuity | DEV_LOG journal |
| Security patterns | Regex-based OWASP audit |
| Dangerous patterns | eval(), dynamic import detection |
| SSOT violations | Duplicate DB operations across files |
| API endpoint tracking | Route handler detection |
| Env var tracking | process.env pattern matching |
| External API tracking | Configurable URL patterns |

### ❌ DECA DOES NOT

| Not Covered | Reason |
|-------------|--------|
| Code correctness | Checks structure, not logic |
| Business logic | Verifies claims, not outcomes |
| Security vulnerabilities (semantic) | Pattern-based, not semantic analysis |
| Test coverage | Uses external tools |
| Type errors | TypeScript handles this |
| Code style | ESLint handles this |
| Runtime behavior | Static analysis only |
| Variable-based dynamic imports | Cannot be statically resolved |
| Obfuscated security issues | Pattern matching has limits |
| Non-JS/TS languages | Only TypeScript/JavaScript supported |

---

## Version History

| Version | Release | Highlights |
|---------|---------|------------|
| 0.4.0 | 2024-12 | Security hardening, tamper detection |
| 0.5.0 | 2025-01 | Hot files, orphans, reverse deps |
| 0.5.3 | 2025-02 | Enhanced exports, tool integration |
| 0.6.0 | 2025-06 | Sandbox by default, fix proposals |
| 0.7.0 | 2025-12 | DEV_LOG for session continuity |
| **0.8.0** | **2026-01** | **Update system, 307 tests, modular CLI, recipes** |

### What's New in v0.8.0

- 🔄 **Update System** — `deca update check` and `deca update` for CLI updates
- 🧪 **Comprehensive Testing** — 307 tests across 17 test suites (was 111)
- 📦 **Modular CLI Architecture** — Refactored command structure for maintainability
- 🛠️ **Recipes** — Compound commands for common workflows (`deca recipe morning`, `evening`, `full`, `quick`)
- 🔧 **Bug Fixes** — Improved manifest generation accuracy
- 📋 **Enhanced Status** — Better status reporting and diagnostics

---

## Roadmap

### Near Term
- [ ] Publish CLI to npm (`deca-cli`)
- [ ] Publish VS Code extension to marketplace
- [ ] Add Python support via tree-sitter
- [ ] Improve field-impact analysis

### Medium Term
- [ ] Add Go support
- [ ] Real-time workflow visualization
- [ ] Integration with GitHub Copilot Workspace
- [ ] Database schema validation

### Long Term
- [ ] Multi-language monorepo support
- [ ] AI-assisted manifest generation
- [ ] Custom audit rule builder
- [ ] Cloud-based baseline storage

---

## License

MIT

---

*DECA — Because AI-written code still needs verification.*

