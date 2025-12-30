# DECA Workflow

> The simplest path: **Start → Work → Commit → End**

---

## Daily Flow

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│   deca start    →    work    →    git commit    →   deca end │
│       │                │              │                │     │
│   auto-close       auto-reconcile  auto-reconcile   close    │
│   show tasks       on save         pre-commit       & log    │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## 1. START SESSION

```bash
deca start
```

**What happens automatically:**
- Closes any existing session
- Runs reconcile to check current state  
- Creates session ID (e.g., `20241230_1430_A7B2`)
- Shows pending tasks from Taskmaster (if enabled)

**Example output:**
```
Starting DECA session...
  Closing previous session...
  Checking current state...
✓ Session started: 20251230_1430_A7B2

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Session ID: 20251230_1430_A7B2
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 Pending Tasks:
  #22 [HIGH  ] Fix SQL injection vulnerability
  #23 [MEDIUM] Refactor large files
  
  → task-master next  (see recommended)

📋 Copy this to your AI agent:
  DECA session active. Before changes:
  1. Read CONTEXT.yaml in affected directories
  2. Update dependencies/exports when adding imports
  Session: 20251230_1430_A7B2
```

**Then tell your AI agent:**
```
DECA session started. Read CONTEXT.yaml before making changes.
Session: [paste ID]
Goal: [what you want to build]
```

---

## 2. WORK

Just code. DECA handles the rest:

| Action | DECA Auto-Response |
|--------|-------------------|
| Save file | Auto-reconcile (VS Code extension) |
| New import | AI should update CONTEXT.yaml |
| New export | AI should update CONTEXT.yaml |
| Database change | Prompt: "Run `deca impact` first" |

**If reconcile fails:** Fix manifest or code, then continue.

---

## 3. COMMIT

```bash
git add .
git commit -m "feat: description"
```

**What happens automatically (via git hooks):**
- Pre-commit: runs `deca reconcile`
- Commit-msg: appends session ID
- Blocks commit if reconcile fails

---

## 4. END SESSION

```bash
deca end
```

**What happens:**
- Final reconcile (strict mode)
- Logs session to DEV_LOG.yaml
- Clears session state

---

## Command Reference

### When Do I Use Each Command?

| Frequency | Command | Purpose |
|-----------|---------|---------|
| **Daily** | `deca start` | Begin work session |
| **Daily** | `deca end` | Close work session |
| **Auto** | `deca reconcile` | Verify claims match code (runs on commit) |
| **Weekly** | `deca audit` | Security & quality scan |
| **Once** | `deca init` | Set up DECA in a project |
| **Once** | `deca hooks` | Install git hooks |
| **Rarely** | `deca install` | Regenerate baseline |

### Commands by Category

#### Setup (One-time)
```bash
deca init                    # Initialize DECA in project
deca hooks                   # Install git hooks (auto-reconcile)
deca tools --install         # Install analysis tools
```

#### Daily Workflow
```bash
deca start                   # Start session (auto-closes previous)
deca end                     # End session
deca status                  # Quick health check
```

#### Verification (Usually Automatic)
```bash
deca reconcile               # Check manifests match code
deca reconcile --strict      # Strict mode (orphans = errors)
deca audit                   # Security & quality scan
deca audit cleanup           # Remove old audit reports
```

#### Database Changes
```bash
deca impact users.email      # Impact analysis for field change
deca impact users.*          # All fields in table
deca impact --report         # Full database report
```

#### Sandbox Mode (Optional)
```bash
deca start --sandbox         # Work in isolated branch
deca review                  # See sandbox changes
deca merge                   # Apply sandbox to main
deca discard                 # Throw away sandbox
```

#### Project Templates
```bash
deca new my-app              # Create new project
deca new my-app --template react
deca new my-app --template express
```

---

## Taskmaster Integration (Optional)

Enable task management with Taskmaster:

```bash
# During init
deca init --taskmaster

# Or add later
deca init --taskmaster  # Re-run with flag
```

**What gets created:**
- `.taskmaster/config.json` — AI model configuration
- `.mcp.json` — MCP server config (env vars, no exposed keys)

**Required environment variables:**
```bash
# Add to ~/.zshrc or ~/.bashrc
export ANTHROPIC_API_KEY="your-key"
export OPENAI_API_KEY="your-key"
```

**Taskmaster commands:**
```bash
task-master next              # Get recommended next task
task-master get-tasks         # List all tasks
task-master get-task <id>     # Task details
task-master set-task-status <id> done  # Mark complete
```

---

## Automation Matrix

| Task | Manual? | Auto? | How |
|------|---------|-------|-----|
| Start session | ✅ `deca start` | — | — |
| Reconcile | Optional | ✅ | Git pre-commit hook |
| Update CONTEXT.yaml | ✅ You/AI | — | — |
| Audit | ✅ `deca audit` | ✅ | CI/CD workflow |
| End session | ✅ `deca end` | — | — |
| Baseline refresh | ✅ `deca install` | ✅ | Weekly cron (optional) |

---

## Teaching DECA to AI Agents

Copy this to your AI assistant at session start:

```
We're using DECA (Double-Entry Coding Architecture).

REQUIRED ACTIONS:
1. Before changes: Read CONTEXT.yaml in the directory
2. New imports: Add to dependencies.internal in CONTEXT.yaml  
3. New exports: Add to exports in CONTEXT.yaml
4. Database changes: Run `deca impact <table.field>` first

Session ID: [paste]
Goal: [describe]
```

---

## Quick Troubleshooting

| Problem | Fix |
|---------|-----|
| "Baseline is old" | `deca install` |
| "Orphaned file" | Add to CONTEXT.yaml or delete |
| "Missing import" | Add to dependencies in CONTEXT.yaml |
| "Undeclared export" | Add to exports in CONTEXT.yaml |
| "Reconcile failed" | Fix manifest, then retry |

---

## The Two Rules

1. **Start with `deca start`** — Creates session, checks state
2. **Claims match code** — CONTEXT.yaml reflects reality

Everything else is automated or optional.
