# DECA User Guide

> **Double-Entry Coding Architecture** — Verified AI Development

## Table of Contents

1. [Quick Start](#quick-start)
2. [Installation](#installation)
3. [Core Concepts](#core-concepts)
4. [CLI Reference](#cli-reference)
5. [DEV_LOG (Development Journal)](#dev_log-development-journal)
6. [VS Code Extension](#vs-code-extension)
7. [Workflows](#workflows)
8. [Configuration](#configuration)
9. [Troubleshooting](#troubleshooting)

---

## Quick Start

### 30-Second Setup (Existing Project)

```bash
# Install DECA CLI
npm install -g deca-cli

# Initialize in your project
cd your-project
deca init

# Start a coding session (sandbox mode by default)
deca start --description "Adding new feature"

# Work on your code...

# Verify changes
deca reconcile

# Review and merge
deca review
deca merge
```

### New Project

```bash
deca new my-app --template react
cd my-app
deca start
```

---

## Installation

### CLI (Recommended)

```bash
npm install -g deca-cli
```

### VS Code Extension

1. Open VS Code
2. Extensions (Ctrl+Shift+X)
3. Search "DECA"
4. Click Install

### Analysis Tools (Optional but Recommended)

```bash
# Check what's installed
deca tools

# Install missing tools
deca tools --install
```

This installs:
- **dependency-cruiser** — Import rules and architectural verification
- **madge** — Circular dependency detection
- **knip** — Unused code detection
- **ts-prune** — Unused TypeScript exports

---

## Core Concepts

### The Double-Entry Principle

Just like accounting has debits and credits that must balance, DECA has:

| Accounting | DECA |
|------------|------|
| Journal Entry | CONTEXT.yaml (claims) |
| Ledger | DECA_BASELINE.json (source of truth) |
| Trial Balance | `deca reconcile` (verification) |
| Audit | Hash signatures, tamper detection |

### CONTEXT.yaml (The Manifest)

Each directory has a `CONTEXT.yaml` that declares what each file:
- **Exports** — Functions, components, hooks, types
- **Imports** — Internal and external dependencies
- **Uses** — Database tables, API endpoints, env vars

```yaml
modules:
  - path: "src/api/users.ts"
    type: api
    exports:
      functions:
        - name: "getUsers"
          async: true
    dependencies:
      internal:
        - "./db"
      external:
        - "express"
    database:
      tables: ["users"]
    endpoints:
      - { method: "GET", path: "/api/users" }
```

### DECA_BASELINE.json (The Ledger)

Signed snapshot of your codebase:
- Module list and their hashes
- Manifest hashes
- Configuration
- Hot files, orphans, import graph

### Sandbox Mode (Default)

All sessions start in an isolated sandbox:
1. **Safe** — Changes don't affect main branch until reviewed
2. **Isolated** — Git worktree or directory copy
3. **Reviewable** — Diff before merge

---

## CLI Reference

### Project Setup

```bash
# Create new project with DECA
deca new <project-name> [--template react|next|express|node]

# Initialize DECA in existing project
deca init [--no-ci] [--no-hooks]

# Regenerate baseline and manifests
deca install

# Remove DECA from project
deca uninstall
```

### Sessions (Sandbox by Default)

```bash
# Start a coding session (sandbox mode)
deca start [--description "What you're working on"]

# Start without sandbox (trusted changes)
deca start --direct

# Review changes in sandbox
deca review

# Apply sandbox changes to main branch
deca merge

# Discard sandbox changes
deca discard

# End current session
deca end
```

### Verification

```bash
# Verify claims match reality
deca reconcile [--strict]

# Show current status
deca status
```

### Analysis

```bash
# Check/install analysis tools
deca tools [--install]

# Run full analysis with all tools
deca analyze
```

### Automation

```bash
# Install git hooks
deca hooks

# Generate GitHub Actions workflow
deca ci
```

### Options

| Option | Description |
|--------|-------------|
| `--strict` | Warnings become errors |
| `--direct` | Skip sandbox mode |
| `--description` | Session description |
| `--template` | Project template |
| `--no-ci` | Skip CI workflow in init |
| `--no-hooks` | Skip git hooks in init |
| `--install` | Install missing tools |
| `--cwd <path>` | Override project root |

---

## DEV_LOG (Development Journal)

### What is DEV_LOG?

DEV_LOG is a development journal that lives alongside each `CONTEXT.yaml`. While `CONTEXT.yaml` declares what the code *is*, `DEV_LOG.yaml` tracks how it *evolved*.

Think of it like a ship's log — every coding session is a voyage, and the DEV_LOG helps the next captain understand where the ship has been.

### File Structure

```yaml
# DEV_LOG.yaml
module:
  path: src/features/auth
  name: Authentication Module

current_state:
  status: stable
  last_updated: "2025-12-29T10:30:00Z"
  description: "Handles user auth with OAuth"

sessions:
  - id: "20251229_103052_A7B2"
    date: "2025-12-29"
    category: feature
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

known_issues:
  - id: DEBT-001
    severity: medium
    description: "OAuth callback URL hardcoded"
    suggested_fix: "Move to env var"

roadmap:
  - priority: high
    feature: "Add Apple OAuth"
```

### Session Categories

| Category | When to Use |
|----------|-------------|
| `feature` | Adding new functionality |
| `upgrade` | Improving existing code |
| `debug` | Fixing bugs |
| `refactor` | Restructuring code |
| `fix` | Quick patches |
| `plan` | Architecture planning |
| `docs` | Documentation |

### DEV_LOG CLI Commands

```bash
# View log for a module
deca log show src/features/auth

# View all logs
deca log show --all

# Initialize DEV_LOG for a module
deca log init src/features/auth --name "Auth Module"

# Add a decision
deca log decision "Use JWT tokens" --rationale "Stateless scaling"

# Add tech debt
deca log debt "Hardcoded callback URL" --severity medium --fix "Use env var"
```

### Best Practices for DEV_LOG

1. **Write handoff notes** — Always leave notes for the next session
2. **Document reasoning** — Explain why, not just what
3. **Track decisions** — Use `deca log decision` for architecture choices
4. **Flag debt** — Use `deca log debt` for issues to address later
5. **Keep roadmap updated** — Remove completed items

### Session Workflow with DEV_LOG

```bash
# 1. Start session — agent reads DEV_LOG context
deca start --category feature --description "Add user settings"

# 2. Agent sees:
#    - Last session's handoff notes
#    - Known issues / tech debt
#    - Roadmap priorities
#    - Recent decisions

# 3. Work on code...

# 4. End session — agent writes handoff notes
deca end
# (Agent should document reasoning and handoff notes)

# 5. View updated log
deca log show src/features/settings
```

---

## VS Code Extension

### Commands (Ctrl+Shift+P)

| Command | Description |
|---------|-------------|
| `DECA: Install` | Initialize/regenerate DECA |
| `DECA: Reconcile` | Verify manifests |
| `DECA: Start Session` | Start coding session |
| `DECA: End Session` | End current session |
| `DECA: Status` | Show DECA status |

### Status Bar

The DECA status bar shows:
- ✅ Green — Reconciled, no issues
- ⚠️ Yellow — Warnings present
- ❌ Red — Errors, needs attention
- 🔄 Blue — Session active

### CodeLens

DECA adds CodeLens above imports showing:
- Whether import is declared in manifest
- Quick action to add missing imports

---

## Workflows

### Daily Development

```bash
# Morning: Start your work
deca start --description "Working on auth feature"

# During: Make changes, periodically verify
deca reconcile

# When done: Review and merge
deca review
deca merge
deca end
```

### CI/CD Integration

DECA generates a GitHub Actions workflow:

```yaml
# .github/workflows/deca.yml
name: DECA Verification
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npm install -g deca-cli
      - run: deca reconcile --strict
```

### Team Workflow

1. **PR includes manifest changes** — If you add imports, update CONTEXT.yaml
2. **CI verifies** — Blocks merge if claims don't match code
3. **Review includes manifests** — Reviewers see what dependencies changed

---

## Configuration

### deca.config.json

```json
{
  "sourceRoots": ["src", "app"],
  "exclude": [
    "**/*.test.ts",
    "**/__tests__/**"
  ],
  "securityLevel": "standard",
  "hotFileThreshold": 5,
  "orphanDetection": {
    "enabled": true,
    "entryPoints": ["src/index.ts", "src/app.ts"]
  },
  "databaseTracking": {
    "enabled": true,
    "patterns": {
      "table": "\\.from\\(['\"]([^'\"]+)['\"]\\)",
      "rpc": "\\.rpc\\(['\"]([^'\"]+)['\"]\\)"
    }
  }
}
```

### Security Levels

| Level | Behavior |
|-------|----------|
| `legacy` | No security checks |
| `standard` | Issues are warnings (default) |
| `strict` | Issues are errors |

### Entry Points

Files that are entry points (loaded by framework, not imported):

```json
{
  "orphanDetection": {
    "entryPoints": [
      "src/index.ts",
      "src/pages/**/*.tsx",
      "src/app/**/page.tsx"
    ]
  }
}
```

---

## Troubleshooting

### "Uncovered file" Warning

**Cause:** A source file isn't covered by any CONTEXT.yaml

**Fix:**
```bash
deca install  # Regenerates manifests
```

### "Orphaned file" Warning

**Cause:** File isn't imported by anything (might be dead code)

**Fix:**
- Delete if truly unused
- Or add to entry points in config:
```json
{
  "orphanDetection": {
    "entryPoints": ["src/that-file.ts"]
  }
}
```

### "Hot file" Warning

**Cause:** File has many dependents (high coupling)

**Fix:**
- Consider splitting into smaller modules
- Or increase threshold:
```json
{
  "hotFileThreshold": 10
}
```

### "Undeclared import" Error

**Cause:** Code uses import not in manifest

**Fix:**
- Run `deca install` to update manifest
- Or manually add to CONTEXT.yaml dependencies

### "Manifest tampered" Error

**Cause:** CONTEXT.yaml was modified directly

**Fix:**
```bash
deca install  # Regenerates with correct hashes
```

### Sandbox Issues

**Can't create worktree:**
```bash
# Clean up orphaned worktrees
git worktree prune
```

**Merge conflicts:**
```bash
deca discard  # Start fresh
deca start
# Make changes again
```

---

## Best Practices

### 1. Always Start with `deca start`

Don't code directly. Start a session so changes are tracked.

### 2. Reconcile Often

Run `deca reconcile` after significant changes to catch issues early.

### 3. Review Before Merge

Always `deca review` before `deca merge` to see what changed.

### 4. Keep Manifests Small

One CONTEXT.yaml per directory. Each file has its own entry.

### 5. Use Descriptive Sessions

```bash
deca start --description "Refactoring auth to use JWT"
```

### 6. Trust the Tools

If DECA says there's an issue, investigate. It's deterministic — not hallucinating.

---

## Getting Help

- **GitHub Issues:** [github.com/your-org/deca](https://github.com/your-org/deca)
- **Discord:** [discord.gg/deca](https://discord.gg/deca)
- **Documentation:** [deca.dev/docs](https://deca.dev/docs)

---

*DECA — Because AI-written code still needs verification.*
