# AI Agent Integration with DECA

## Overview

DECA provides a structured framework for AI agents (Claude, Cursor, Copilot, etc.) to work within verified boundaries. The key principle: **AI doesn't verify itself — DECA does.**

---

## The Workflow

```
┌─────────────────────────────────────────────────────────────────┐
│                    AI AGENT WORKFLOW                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. BEFORE (Context Loading)                                    │
│     ├── Agent reads AGENTS.md (instructions)                     │
│     ├── Agent reads CONTEXT.yaml (boundaries)                   │
│     ├── Agent reads DEV_LOG.yaml (previous context)             │
│     └── Agent acknowledges session ID                           │
│                                                                 │
│  2. DURING (Bounded Execution)                                  │
│     ├── Agent works within allowed_to_modify                    │
│     ├── Agent requests approval for new imports                 │
│     └── DECA auto-reconciles on save (VS Code)                  │
│                                                                 │
│  3. AFTER (External Verification)                               │
│     ├── DECA reconciles (not the AI)                            │
│     ├── DECA reports mismatches                                 │
│     └── Agent updates DEV_LOG with handoff notes                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Session Start Protocol

### Step 1: Start DECA Session

```bash
deca start --description "Adding user authentication"
```

Output:
```
✓ Session started: 20251230_1430_A7B2

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Session ID: 20251230_1430_A7B2
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 Copy this to your AI agent:

  DECA session active. Before changes:
  1. Read CONTEXT.yaml in affected directories
  2. Update dependencies/exports when adding imports
  Session: 20251230_1430_A7B2
```

### Step 2: Instruct the AI Agent

Copy this to your AI conversation:

```
We're using DECA (Double-Entry Coding Architecture).

REQUIRED ACTIONS:
1. Before changes: Read CONTEXT.yaml in the directory
2. New imports: Add to dependencies.internal in CONTEXT.yaml
3. New exports: Add to exports in CONTEXT.yaml
4. Database changes: Run `deca impact <table.field>` first

Session ID: 20251230_1430_A7B2
Goal: [describe what you want to build]
```

### Step 3: AI Acknowledges

The AI should respond with something like:

```
Acknowledged. DECA session 20251230_1430_A7B2.

I will:
1. Read CONTEXT.yaml before modifying files
2. Request approval for new imports
3. Update manifests when adding exports

Ready to work on: [goal]
```

---

## The REQUIRES_MANIFEST_UPDATE Protocol

When the AI needs something not listed in the manifest:

### AI Should Say:

```
REQUIRES_MANIFEST_UPDATE:
  file: src/api/users.ts
  new_import: "@supabase/supabase-js"
  reason: Need Supabase client for database operations

Waiting for approval before proceeding.
```

### Human Approves By:

1. Adding the import to `CONTEXT.yaml`
2. Running `deca reconcile` to verify
3. Telling the AI to proceed

---

## File Types AI Should Read

### AGENTS.md (Instructions)

```markdown
# DECA Agent Instructions

## Before Modifying ANY File

1. Read the CONTEXT.yaml in that directory
2. Check permissions.allowed_to_modify
3. Verify your imports are in dependencies

## Adding New Imports

If you need an import not listed:
> REQUIRES_MANIFEST_UPDATE: I need [X] from [Y] because [reason]
Wait for approval before proceeding.
```

### CONTEXT.yaml (Boundaries)

```yaml
modules:
  - path: "src/api/users.ts"
    dependencies:
      internal: ["./db", "./utils"]
      external: ["express"]

permissions:
  allowed_to_modify:
    - "src/api/**"
  requires_approval:
    - "new external imports"
```

### DEV_LOG.yaml (Previous Context)

```yaml
sessions:
  - id: "20251229_1030_X7Y2"
    description: "Added email validation"
    handoff_notes: "Need to add phone validation next"

known_issues:
  - id: DEBT-001
    description: "Callback URL is hardcoded"
```

---

## AI Rules Files

DECA generates AI instruction files during `deca init`:

### .cursorrules (Cursor AI)

```
# DECA Protocol

Before modifying any file:
1. Read CONTEXT.yaml in that directory
2. Only import from listed dependencies
3. Request approval for new imports

After changes:
- Run `deca reconcile` to verify
- Update CONTEXT.yaml if you added exports
```

### CLAUDE.md (Claude Code)

```markdown
## DECA Instructions

You are operating under DECA protocol.

### Before Changes
1. Read CONTEXT.yaml in the affected directory
2. Check what imports are allowed
3. Acknowledge the session ID

### During Changes
- Only modify files in allowed_to_modify
- Request REQUIRES_MANIFEST_UPDATE for new imports
- Update exports in CONTEXT.yaml

### After Changes
- Request `deca reconcile` to verify
- Add handoff notes to DEV_LOG
```

---

## Integration Examples

### Cursor

1. DECA auto-generates `.cursorrules`
2. Cursor reads these rules on startup
3. Rules persist across conversations

### Claude Code

1. DECA generates `CLAUDE.md`
2. User includes in Claude context
3. Claude follows DECA protocol

### GitHub Copilot

1. Add to `.github/copilot-instructions.md`:

```markdown
## DECA Protocol

Before suggesting code changes:
1. Check if CONTEXT.yaml exists in the directory
2. Only suggest imports from listed dependencies
3. Remind user to run `deca reconcile` after changes
```

### Aider

1. DECA generates `.aider`:

```
# DECA Protocol for Aider
read: CONTEXT.yaml
verify: deca reconcile
```

---

## Verification Commands

### During Session

```bash
# Quick check
deca status

# Full reconciliation
deca reconcile

# Strict mode
deca reconcile --strict
```

### End Session

```bash
deca end
```

Output:
```
✓ Session ended: 20251230_1430_A7B2

Changes:
  Files modified: 3
  Manifests updated: 1

📋 Commit suggestion:
  git commit -m "feat: Add auth — DECA verified (session: 20251230_1430_A7B2)"
```

---

## Common Scenarios

### Scenario 1: AI Needs New Utility

**AI says:**
```
REQUIRES_MANIFEST_UPDATE:
  file: src/api/users.ts
  new_import: "../utils/format"
  reason: Need formatDate for user timestamps
```

**Human actions:**
1. Review if import makes sense
2. Add to CONTEXT.yaml dependencies
3. Run `deca reconcile`
4. Tell AI to proceed

### Scenario 2: AI Wants to Create New File

**AI says:**
```
I need to create a new file: src/utils/validation.ts

This file will export:
- validateEmail()
- validatePhone()

It will import from:
- zod (external)
```

**Human actions:**
1. Approve file creation
2. After AI creates file, run `deca install` to update manifests
3. Or manually add to CONTEXT.yaml

### Scenario 3: Verification Fails

```
✗ RECONCILIATION FAILED

Mismatches:
  • src/api/users.ts: undeclared_import
    "lodash" used but not declared in CONTEXT.yaml
```

**Resolution:**
1. Trust DECA (it's deterministic)
2. Either add import to manifest OR remove from code
3. Re-run `deca reconcile`

### Scenario 4: Database Schema Change

**AI says:**
```
I need to rename users.email to users.primary_email
```

**Human actions:**
```bash
# First, check impact
deca impact users.email

# Review affected files, then decide on migration strategy
```

---

## Best Practices

### DO:

- ✅ Always start with `deca start`
- ✅ Give AI the session ID
- ✅ Run `deca reconcile` frequently
- ✅ End sessions with `deca end`
- ✅ Add handoff notes to DEV_LOG

### DON'T:

- ❌ Let AI modify CONTEXT.yaml directly
- ❌ Skip the session ID acknowledgment
- ❌ Trust AI's "I verified my work"
- ❌ Ignore reconciliation failures
- ❌ Work without a session

---

## Troubleshooting

### "AI keeps ignoring DECA"

1. Make sure `.cursorrules` or `AGENTS.md` is in project root
2. Explicitly paste the session prompt at conversation start
3. Ask AI to acknowledge before proceeding

### "Too many REQUIRES_MANIFEST_UPDATE"

1. Run `deca install` to regenerate manifests
2. Manifests may be out of date

### "Reconcile fails after AI changes"

1. This is expected behavior (AI made undeclared changes)
2. Review what AI changed
3. Update manifests OR revert changes
4. Re-run reconcile

### "AI creates orphan files"

```bash
# DECA will catch this
deca reconcile

# Output:
# ⚠ Orphaned file: src/utils/unused.ts
```

---

## The Key Insight

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│   The AI doesn't verify itself.                                 │
│   DECA verifies the AI.                                         │
│                                                                 │
│   AI:   "I completed the task."                                 │
│   DECA: "Let me check... ❌ No you didn't."                     │
│                                                                 │
│   The executor cannot be its own reviewer.                      │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

*AI agents are powerful but need guardrails. DECA provides them.*
