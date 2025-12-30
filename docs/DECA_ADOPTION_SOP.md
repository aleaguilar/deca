# DECA Adoption SOP (Standard Operating Procedure)

> **Purpose:** Build muscle memory for DECA-assisted development through consistent, repeatable process.

---

## The DECA Rhythm

Every coding session follows this rhythm:

```
┌─────────────────────────────────────────────────────────────────┐
│                    THE DECA RHYTHM                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   START  ──▶  WORK  ──▶  CHECK  ──▶  COMMIT  ──▶  END          │
│     │          │          │           │           │             │
│  reconcile   update    reconcile    include     reconcile       │
│             CONTEXT                 session ID   --strict       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Mantra:** *"Reconcile before you start, reconcile before you commit."*

---

## Quick Reference Card

Print this and keep it visible:

```
╔═══════════════════════════════════════════════════════════════╗
║                 DECA DAILY CHECKLIST                          ║
╠═══════════════════════════════════════════════════════════════╣
║                                                               ║
║  ▢ START SESSION                                              ║
║    $ deca reconcile                                           ║
║    $ deca start --description "What I'm working on"           ║
║                                                               ║
║  ▢ DURING WORK                                                ║
║    - New file? → Update CONTEXT.yaml                          ║
║    - New import? → Add to dependencies                        ║
║    - New export? → Add to exports                             ║
║                                                               ║
║  ▢ BEFORE COMMIT                                              ║
║    $ deca reconcile                                           ║
║    $ git commit -m "feat: ... (session: XXXXXX)"              ║
║                                                               ║
║  ▢ END SESSION                                                ║
║    $ deca reconcile --strict                                  ║
║    $ deca end                                                 ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
```

---

## Phase 1: START SESSION

### Step 1.1: Check Current State
```bash
deca reconcile
```

**Expected output:**
```
✓ RECONCILIATION PASSED
  Modules verified: All
```

**If it fails:** Fix the issues before starting new work.

### Step 1.2: Start Tracked Session
```bash
deca start --description "Add user authentication feature"
```

**This creates:**
- Session ID (e.g., `20241229_143052_A7B2`)
- Session snapshot for comparison
- DEV_LOG entry (if enabled)

### Step 1.3: Copy the Session Prompt

Use this prompt to brief your AI agent:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
DECA SESSION START PROMPT — Copy this to your AI assistant
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

We're working under DECA (Double-Entry Coding Architecture).

Session ID: [paste from deca start output]
Goal: [describe what you want to accomplish]

Before making changes:
1. Read CONTEXT.yaml in the affected directory
2. Verify imports you need are declared in dependencies
3. If adding new imports, tell me and I'll update the manifest

After making changes, I will run `deca reconcile` to verify claims.

Let's begin.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Phase 2: DURING WORK

### The DECA Rules

#### Rule 1: New File → Update Manifest
```yaml
# If you create src/features/auth/login.ts
# Update src/features/auth/CONTEXT.yaml:

module:
  files:
    - login.ts  # ADD THIS
```

#### Rule 2: New Import → Declare Dependency
```yaml
# If login.ts imports from ../utils/crypto
# Add to CONTEXT.yaml:

dependencies:
  internal:
    - ../utils/crypto  # ADD THIS
```

#### Rule 3: New Export → Declare Export
```yaml
# If login.ts exports loginUser function
# Add to CONTEXT.yaml:

exports:
  - loginUser  # ADD THIS
```

### Mid-Session Check
Run periodically while working:
```bash
deca reconcile
```

This catches drift early.

---

## Phase 3: BEFORE COMMIT

### Step 3.1: Verify Claims
```bash
deca reconcile
```

**Must pass before committing.**

### Step 3.2: Commit with Session ID
```bash
git commit -m "feat: add user login - DECA verified (session: 20241229_143052_A7B2)"
```

**Commit message format:**
```
<type>: <description> - DECA verified (session: <session_id>)

Types: feat, fix, refactor, docs, test, chore
```

---

## Phase 4: END SESSION

### Step 4.1: Final Verification
```bash
deca reconcile --strict
```

**Strict mode:**
- Orphan files = errors (not warnings)
- All claims must match exactly

### Step 4.2: Close Session
```bash
deca end
```

**This:**
- Records session duration
- Logs changes made
- Updates DEV_LOG (if enabled)
- Clears session state

---

## Muscle Memory Drills

Practice these until automatic:

### Drill 1: The Morning Start (2 minutes)
```bash
cd your-project
deca reconcile          # Check state
deca start -d "Today's work"   # Start session
```

Do this every morning for 2 weeks.

### Drill 2: The Pre-Commit Check (30 seconds)
```bash
deca reconcile          # Before every commit
git add .
git commit -m "..."
```

Do this before EVERY commit.

### Drill 3: The EOD Close (1 minute)
```bash
deca reconcile --strict
deca end
```

Do this every end of day.

### Drill 4: The Manifest Update (when creating files)
```
1. Create new file
2. IMMEDIATELY open CONTEXT.yaml
3. Add file to manifest
4. Continue working
```

Never create a file without updating the manifest.

---

## Common Scenarios

### Scenario A: Starting Fresh Project
```bash
mkdir my-project && cd my-project
git init
mkdir src
echo "export const hello = 'world';" > src/index.ts

deca init              # Initialize DECA
git add .
git commit -m "Initial commit with DECA"
```

### Scenario B: Adding DECA to Existing Project
```bash
cd existing-project
deca init              # Creates manifests from existing code
deca reconcile         # Verify generated manifests
# Fix any issues
git add .
git commit -m "chore: add DECA verification"
```

### Scenario C: Fixing Failed Reconcile
```bash
deca reconcile
# ❌ RECONCILIATION FAILED
# Missing import: ./utils/helper

# Option 1: Add to manifest
# Edit CONTEXT.yaml, add ./utils/helper to dependencies

# Option 2: Remove the import
# If you don't actually need it

deca reconcile         # Should pass now
```

### Scenario D: Working with AI Agent
```
You: [paste DECA session prompt]

AI: I understand. Let me check the CONTEXT.yaml first...
    I see this module imports X and Y.
    To add the feature, I'll need to:
    1. Add import for Z
    2. Export the new function

You: Proceed

AI: [makes changes]
    Note: Please update CONTEXT.yaml:
    - Add '../lib/z' to dependencies.internal
    - Add 'newFunction' to exports

You: [updates manifest]
     $ deca reconcile
     ✓ RECONCILIATION PASSED

You: Perfect, committing.
```

---

## Troubleshooting

### "Baseline is X hours old"
```bash
deca install           # Regenerate baseline
```

### "Orphaned file: X"
Either:
1. Add file to a manifest's `files:` list
2. Add to `entryPoints` in deca.config.json
3. Delete if truly unused

### "Missing import: X"
Add to CONTEXT.yaml:
```yaml
dependencies:
  internal:
    - path/to/X
```

### "Undeclared export: X"
Add to CONTEXT.yaml:
```yaml
exports:
  - X
```

---

## Success Metrics

You've developed DECA muscle memory when:

- [ ] You automatically run `deca reconcile` before starting work
- [ ] You update CONTEXT.yaml immediately when creating files
- [ ] You never commit without reconciling first
- [ ] You include session ID in every commit
- [ ] Failed reconcile feels wrong (like a failing test)
- [ ] You brief AI agents with the DECA protocol

---

## Weekly Review

Every Friday, ask yourself:

1. Did I start every session with `deca reconcile`?
2. Did I keep manifests updated during work?
3. Did I reconcile before every commit?
4. Did I close sessions properly?
5. What DECA habits can I improve?

---

## The DECA Pledge

*I will reconcile before I start.*
*I will update manifests as I go.*
*I will reconcile before I commit.*
*I will verify before I deploy.*

**Claims match code. Always.**

