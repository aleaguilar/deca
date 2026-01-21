# DECA Sandbox Mode

> **Version 0.8.0** — Isolated development workspace for safe AI coding sessions.

---

## What Is Sandbox Mode?

Sandbox mode creates an **isolated copy** of your workspace where AI can make changes without affecting your main codebase. You can review the changes and decide whether to apply them.

```
┌─────────────────────────────────────────────────────────────┐
│  YOUR PROJECT                                               │
├─────────────────────────────────────────────────────────────┤
│  src/                  ← Your real code (protected)         │
│  .deca/sandbox/        ← AI works here (isolated)           │
│    └── src/            ← Copy of your code                  │
└─────────────────────────────────────────────────────────────┘
```

**Note:** In v0.8.0, sandbox is **enabled by default** when using `deca start`. Use `deca start --direct` to skip sandbox for trusted changes.

---

## How It Works

### Method 1: Git Worktree (Default)

If your project uses git, DECA creates a git worktree:

```bash
# DECA runs this internally:
git worktree add .deca/sandbox -b deca-session-20260116-a7b2
```

**Benefits:**
- Full git history available in sandbox
- Merge changes back with git merge
- Clean branch-based isolation
- Efficient (uses git's shared objects)

### Method 2: Directory Copy (Fallback)

If git isn't available, DECA copies the directory:

```bash
# DECA copies your workspace, excluding:
# - node_modules/
# - .git/
# - .deca/
# - DECA_BASELINE.json
# - dist/, build/
```

---

## Quick Start

```bash
# Start session in sandbox (default)
deca start

# Work in sandbox...
# Changes are isolated from main branch

# Review what changed
deca review

# Apply changes to main
deca merge

# Or discard changes
deca discard

# End session
deca end
```

---

## Configuration

Sandbox is enabled by default. Configure in `deca.config.json`:

```json
{
  "sourceRoots": ["src"],
  "sandbox": {
    "enabled": true,
    "method": "worktree",
    "autoCleanup": true,
    "excludePatterns": ["node_modules", "dist", ".git"]
  }
}
```

| Option | Default | Description |
|--------|---------|-------------|
| `enabled` | `true` | Enable sandbox mode |
| `method` | `worktree` | `worktree` (git) or `copy` (directory) |
| `autoCleanup` | `true` | Remove sandbox on session end |
| `excludePatterns` | `[...]` | Patterns to exclude from copy |

---

## CLI Commands

### Start Sandbox Session

```bash
# Default: creates sandbox
deca start

# Skip sandbox for trusted changes
deca start --direct

# With description
deca start --description "Refactoring auth module"
```

### Review Changes

```bash
deca review
```

**Output:**
```
╔════════════════════════════════════════════════════════════╗
║              SANDBOX REVIEW                                 ║
╠════════════════════════════════════════════════════════════╣
║  Session: 20260116_1430_A7B2                               ║
║  Files Changed: 3                                           ║
╚════════════════════════════════════════════════════════════╝

📁 Changed Files:
   + src/auth/oauth.ts (new)
   ~ src/auth/index.ts (modified)
   ~ src/types.ts (modified)

📊 Diff:
────────────────────────────────────────────────────────────
--- src/auth/index.ts
+++ src/auth/index.ts
@@ -10,6 +10,7 @@
 export { login } from './login';
+export { googleAuth } from './oauth';
────────────────────────────────────────────────────────────
```

### Apply Changes

```bash
deca merge
```

**What happens:**
- Git worktree: Merges branch into main
- Copy: Copies files back to main workspace
- Runs final reconcile to verify

**Output:**
```
✓ Sandbox merged successfully

Merged files:
  + src/auth/oauth.ts
  ~ src/auth/index.ts
  ~ src/types.ts

Reconcile: ✓ PASSED
```

### Discard Changes

```bash
deca discard
```

**What happens:**
- Removes sandbox directory/worktree
- No changes applied to main
- Session can continue or end

**Output:**
```
✓ Sandbox discarded

All changes in sandbox have been removed.
Your main branch is unchanged.
```

---

## Workflow Diagram

```
┌──────────────────┐
│  deca start      │ (creates sandbox by default)
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  .deca/sandbox/  │ (isolated workspace)
│  created         │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  AI/You makes    │
│  changes         │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  deca review     │ (inspect diff)
└────────┬─────────┘
         │
     ┌───┴───────┐
     ▼           ▼
┌─────────┐  ┌─────────┐
│ deca    │  │ deca    │
│ merge   │  │ discard │
└────┬────┘  └────┬────┘
     │            │
     ▼            ▼
┌─────────┐  ┌─────────┐
│ Changes │  │ No      │
│ applied │  │ changes │
└─────────┘  └─────────┘
```

---

## API Reference

For programmatic use (VS Code extension, MCP server):

```typescript
// Create sandbox
const sandbox = await engine.createSandbox(workspacePath);
// Returns: { path: string, method: 'worktree' | 'copy', branch?: string }

// Review changes
const review = await engine.reviewSandbox(workspacePath);
// Returns: { changedFiles: string[], diff: string }

// Merge changes
const result = await engine.mergeSandbox(workspacePath);
// Returns: { mergedFiles: string[], reconcileResult: ReconcileResult }

// Discard changes
await engine.discardSandbox(workspacePath);
// Returns: void

// Start session with sandbox (explicit)
const session = await engine.startSessionWithSandbox(workspacePath, true);
// Returns: SessionInfo & { sandbox: { path, method } }
```

---

## Best Practices

### When to Use Sandbox (Default)

✅ **Keep sandbox enabled for:**
- Risky refactoring
- Experimental features
- AI-generated code you want to review
- Learning/exploration
- Any code you want to verify before applying

### When to Skip Sandbox

❌ **Use `--direct` for:**
- Small, well-understood changes
- Bug fixes in known code
- When you trust the AI's work
- Hot fixes that need immediate deployment
- Documentation-only changes

```bash
# Trusted changes, skip sandbox
deca start --direct --description "Fix typo in README"
```

### Prompt Template for Sandbox

When working with AI agents in sandbox:

```markdown
## Context
This task involves changes to [area]. Using sandbox mode.

## Workflow
1. I've started a sandbox session
2. Make changes in the sandbox workspace
3. When done, I'll run `deca review` to see the diff
4. I'll approve or request changes before merging

## Task
[Describe what you want to build/change]
```

---

## Troubleshooting

### "No active sandbox found"

The sandbox was already merged or discarded. Start a new session:
```bash
deca start
```

### "Git worktree fails"

If git worktree creation fails, DECA automatically falls back to directory copy. Check your git state:
```bash
git status
git worktree list
```

**Common causes:**
- Uncommitted changes in main branch
- Conflicting worktree already exists
- Git repository corruption

**Fix:**
```bash
# Clean up stale worktrees
git worktree prune

# Or force directory copy method
# Edit deca.config.json:
{
  "sandbox": {
    "method": "copy"
  }
}
```

### "Large sandbox (slow copy)"

If your project is large, the copy method can be slow:

1. Ensure `node_modules/` is in `.gitignore` and excluded
2. Use git worktree method (much faster)
3. Add more exclude patterns:

```json
{
  "sandbox": {
    "excludePatterns": [
      "node_modules",
      "dist",
      "build",
      ".next",
      "coverage",
      "*.log"
    ]
  }
}
```

### "Merge conflicts"

If you've made changes to main branch while sandbox was active:

```bash
# Review sandbox changes first
deca review

# If conflicts expected, discard and restart
deca discard
git stash  # Save any uncommitted main changes
deca start
# Redo work in fresh sandbox
```

---

## Audit Trail

Sandbox operations are logged in `.deca_audit.log`:

```
2026-01-16T14:30:52.000Z | sandbox_create | session: 20260116_143052_A7B2 | method: worktree
2026-01-16T15:00:23.000Z | sandbox_review | session: 20260116_143052_A7B2 | changedFiles: 3
2026-01-16T15:05:18.000Z | sandbox_merge | session: 20260116_143052_A7B2 | mergedFiles: 3
```

This provides full traceability of what changes were applied and when.

---

## Security Considerations

| Aspect | Sandbox Protection |
|--------|-------------------|
| **Main branch** | Untouched until explicit merge |
| **Git history** | Preserved (worktree method) |
| **Rollback** | Easy via git revert or discard |
| **Audit trail** | All operations logged |
| **Verification** | Reconcile runs before merge |

---

*DECA v0.8.0 — Safe AI development with isolated workspaces.*
