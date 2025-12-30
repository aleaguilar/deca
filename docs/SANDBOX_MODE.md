# DECA Sandbox Mode

> Isolated development workspace for safe AI coding sessions.

---

## What Is Sandbox Mode?

Sandbox mode creates an **isolated copy** of your workspace where AI can make changes without affecting your main codebase. You can review the changes and decide whether to apply them.

```
┌─────────────────────────────────────────────────────────────┐
│  YOUR PROJECT                                               │
├─────────────────────────────────────────────────────────────┤
│  src/                  ← Your real code (protected)         │
│  .deca_sandbox/        ← AI works here (isolated)           │
│    └── src/            ← Copy of your code                  │
└─────────────────────────────────────────────────────────────┘
```

---

## How It Works

### Method 1: Git Worktree (Preferred)

If your project uses git, DECA creates a git worktree:

```bash
# DECA runs this internally:
git worktree add .deca_sandbox -b deca-session-20241221-a7b2
```

**Benefits:**
- Full git history available in sandbox
- Merge changes back with git merge
- Clean branch-based isolation

### Method 2: Directory Copy (Fallback)

If git isn't available, DECA copies the directory:

```bash
# DECA copies your workspace, excluding:
# - node_modules/
# - .git/
# - .deca_sandbox/
# - DECA_BASELINE.json
```

---

## Configuration

Enable sandbox in `deca.config.json`:

```json
{
  "sourceRoots": ["src"],
  "sandbox": {
    "enabled": true,
    "method": "worktree",
    "autoCleanup": true
  }
}
```

| Option | Default | Description |
|--------|---------|-------------|
| `enabled` | `false` | Enable sandbox mode |
| `method` | `worktree` | `worktree` (git) or `copy` (directory) |
| `autoCleanup` | `true` | Remove sandbox on session end |

---

## Usage

### 1. Start Sandbox Session

```bash
# Programmatically (in DECA):
deca session start --sandbox

# Or via API:
await engine.startSessionWithSandbox(workspacePath, true);
```

This creates:
- `.deca_sandbox/` directory with isolated copy
- `.deca_sandbox_session.json` with session metadata

### 2. AI Works in Sandbox

The AI makes changes in `.deca_sandbox/`:

```
.deca_sandbox/
├── src/
│   ├── new-feature.ts    ← AI created this
│   └── existing.ts       ← AI modified this
└── ...
```

Your main workspace is **untouched**.

### 3. Review Changes

```bash
# See what changed:
deca sandbox review

# Output:
# Changed files:
#   + src/new-feature.ts (new)
#   ~ src/existing.ts (modified)
#
# Diff:
# --- src/existing.ts
# +++ src/existing.ts
# @@ -10,6 +10,7 @@
#  export function oldFunction() {}
# +export function newFunction() {}
```

### 4. Apply or Discard

**If changes look good:**
```bash
deca sandbox merge

# Git worktree method: merges branch
# Copy method: copies changed files back
```

**If changes are bad:**
```bash
deca sandbox discard

# Removes .deca_sandbox/ without applying changes
```

---

## Workflow Diagram

```
┌──────────────┐
│ Start Session│
│ --sandbox    │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ .deca_sandbox│
│ created      │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ AI makes     │
│ changes      │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Review diff  │
│              │
└──────┬───────┘
       │
   ┌───┴───┐
   ▼       ▼
┌─────┐  ┌─────┐
│Merge│  │Disc-│
│     │  │ard  │
└──┬──┘  └──┬──┘
   │        │
   ▼        ▼
┌─────┐  ┌─────┐
│Chang│  │No   │
│es   │  │chang│
│appli│  │es   │
│ed   │  │     │
└─────┘  └─────┘
```

---

## API Reference

```typescript
// Create sandbox
const sandbox = await engine.createSandbox(workspacePath);
// Returns: { path: string, method: 'worktree' | 'copy', branch?: string }

// Review changes
const review = await engine.reviewSandbox(workspacePath);
// Returns: { changedFiles: string[], diff: string }

// Merge changes
const result = await engine.mergeSandbox(workspacePath);
// Returns: { mergedFiles: string[] }

// Discard changes
await engine.discardSandbox(workspacePath);

// Start session with sandbox
const session = await engine.startSessionWithSandbox(workspacePath, true);
// Returns: SessionInfo & { sandbox: { path, method } }
```

---

## Best Practices

### When to Use Sandbox

✅ **Use sandbox for:**
- Risky refactoring
- Experimental features
- AI-generated code you want to review
- Learning/exploration

❌ **Skip sandbox for:**
- Small, well-understood changes
- Bug fixes in known code
- When you trust the AI's work

### Prompt Template for Sandbox

```markdown
## Context
This task involves risky changes. Use sandbox mode.

## Steps
1. Start sandbox session
2. Make changes in .deca_sandbox/
3. Run `deca sandbox review` when done
4. Show me the diff for approval
5. Wait for my approval before merging

## Task
[Describe the risky change]
```

---

## Troubleshooting

### "No active sandbox found"

The sandbox was already merged or discarded. Start a new session:
```bash
deca session start --sandbox
```

### Git worktree fails

If git worktree creation fails, DECA automatically falls back to directory copy. Check your git state:
```bash
git status
git worktree list
```

### Large sandbox (slow copy)

If your project is large, the copy method can be slow. Ensure `node_modules/` is properly excluded, or use git worktree method.

---

## Audit Trail

Sandbox operations are logged:

```
.deca_audit.log:
2024-12-21T14:30:52.000Z | sandbox_create | session: 20241221_143052_A7B2 | method: worktree
2024-12-21T15:00:23.000Z | sandbox_merge | mergedFiles: 3
```

This provides full traceability of what changes were applied and when.
