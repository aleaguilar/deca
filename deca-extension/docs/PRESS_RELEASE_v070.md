# DECA v0.7.0 — DEV_LOG: Session Continuity for AI Development

**FOR IMMEDIATE RELEASE**

---

## The Problem

AI coding sessions are isolated. Each new conversation starts fresh. The agent doesn't know:
- What was worked on yesterday
- Why certain architectural decisions were made
- What technical debt exists
- What the next steps should be

**Context loss kills productivity.**

When a non-technical founder uses AI to build software, each session is a blank slate. Previous reasoning is lost. Decisions are re-debated. Handoffs fail.

---

## The Solution

**DECA v0.7.0** introduces **DEV_LOG** — a development journal that travels with your codebase.

### What's New in v0.7.0

#### 📓 DEV_LOG.yaml — The Development Journal

Every module now has a development journal alongside its manifest:

```
src/features/auth/
├── CONTEXT.yaml    # What the code claims (manifest)
├── DEV_LOG.yaml    # How it evolved (journal)
└── ...files...
```

The DEV_LOG tracks:
- **Sessions** — What was worked on, by whom, when
- **Decisions** — Why architectural choices were made
- **Tech Debt** — Known issues and suggested fixes
- **Roadmap** — What's planned next

#### 🔄 Session-Driven Development

```bash
# Start a session — agent reads previous context
deca session start --description "Add Google OAuth" --category feature

# Agent sees handoff notes from last session
# Agent generates PRD with acceptance criteria
# Agent creates tasks via taskmaster
# Agent executes and documents reasoning

# End session — agent writes handoff notes
deca session end
```

#### 📝 Session Categories

| Category | Use |
|----------|-----|
| `feature` | New functionality |
| `upgrade` | Improvements |
| `debug` | Bug fixes |
| `refactor` | Code restructuring |
| `fix` | Quick patches |
| `plan` | Architecture planning |
| `docs` | Documentation |

#### 🧠 Decision Records

Track why architecture choices were made:

```yaml
decisions:
  - date: "2025-12-29"
    decision: "Use JWT for sessions instead of database sessions"
    rationale: "Stateless scaling, reduced DB load, faster verification"
    alternatives_considered:
      - "Database sessions (rejected: scaling concerns)"
      - "Redis sessions (rejected: added complexity)"
```

#### 🔧 Tech Debt Tracking

Issues don't get lost between sessions:

```yaml
known_issues:
  - id: DEBT-001
    severity: medium
    description: "OAuth callback URL hardcoded"
    suggested_fix: "Move to NEXT_PUBLIC_OAUTH_CALLBACK env var"
    added_session: "20251229_103052_A7B2"
```

#### 🗺️ Roadmap

Future work is tracked explicitly:

```yaml
roadmap:
  - priority: high
    feature: "Add Apple OAuth"
    notes: "User feedback requests this"
  - priority: medium
    feature: "Add 2FA support"
    notes: "Security audit recommendation"
```

---

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│  deca session start                                         │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  1. Read DEV_LOG.yaml                                       │
│     • Previous session handoff notes                        │
│     • Known issues / tech debt                              │
│     • Roadmap items                                         │
│     • Recent decisions                                      │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  2. Generate PRD                                            │
│     • Goal statement                                        │
│     • Acceptance criteria                                   │
│     • Affected modules                                      │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  3. Create Tasks (via Taskmaster)                           │
│     • Discrete, executable tasks                            │
│     • Files to create/modify                                │
│     • Dependencies between tasks                            │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  4. Execute & Document                                      │
│     • Work through tasks                                    │
│     • Update task status                                    │
│     • Document reasoning                                    │
│     • Run deca reconcile                                    │
└─────────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────┐
│  5. End Session                                             │
│     • Write handoff notes                                   │
│     • Record outcome                                        │
│     • Update DEV_LOG.yaml                                   │
└─────────────────────────────────────────────────────────────┘
```

---

## New CLI Commands

```bash
# View development log
deca log show [module-path]
deca log show --all

# Initialize DEV_LOG for a module
deca log init src/features/auth --name "Auth Module"

# Add decision record
deca log decision "Use JWT tokens" --rationale "Performance and scaling"

# Add tech debt
deca log debt "Hardcoded URL" --severity medium --fix "Use env var"

# Start session with category
deca session start --category feature --description "Add OAuth"

# Continue from last session (reads handoff notes)
deca session continue
```

---

## For Non-Technical Founders

> "DEV_LOG is like a ship's log for your codebase. Every AI session is a voyage — now the next captain knows where the ship has been, what storms were weathered, and where it's headed."

### Before DEV_LOG

```
Day 1: AI builds auth feature
Day 2: "I don't know why auth was built this way..."
Day 3: AI rebuilds auth differently
Day 4: "Wait, the old way was better because..."
```

### After DEV_LOG

```
Day 1: AI builds auth, records decisions and handoff notes
Day 2: AI reads context, continues from where Day 1 left off
Day 3: AI sees tech debt, prioritizes fixes
Day 4: AI follows roadmap, knows what's next
```

---

## Integration with DECA Workflow

DEV_LOG works seamlessly with existing DECA features:

| Feature | How DEV_LOG Integrates |
|---------|------------------------|
| Sessions | Session history stored in DEV_LOG |
| Reconcile | Warns if DEV_LOG missing or stale |
| Sandbox | Session changes tracked in DEV_LOG |
| Taskmaster | Tasks stored in session entry |

---

## File Structure

```
project/
├── DECA_BASELINE.json       # Signed snapshot
├── .deca_sessions.log       # Session history
└── src/
    ├── CONTEXT.yaml         # Module manifest
    ├── DEV_LOG.yaml         # Development journal ← NEW
    └── features/
        └── auth/
            ├── CONTEXT.yaml
            ├── DEV_LOG.yaml ← NEW
            └── ...files
```

---

## Getting Started

```bash
# Install/update DECA
npm install -g deca-cli

# Initialize DEV_LOG for your modules
deca log init src --name "Source Module"
deca log init src/features/auth --name "Auth Module"

# Start a session with context
deca session start --category feature --description "Add user settings"

# View the log anytime
deca log show src/features/auth
```

---

## Availability

- **CLI:** `npm install -g deca-cli`
- **VS Code:** Search "DECA" in Extensions
- **GitHub:** [github.com/your-org/deca](https://github.com/your-org/deca)
- **Docs:** [deca.dev](https://deca.dev)

---

## About DECA

DECA (Double-Entry Coding Architecture) brings accounting principles to AI development:
- **CONTEXT.yaml** — The manifest (like a journal entry)
- **DECA_BASELINE.json** — The ledger (source of truth)
- **DEV_LOG.yaml** — The development journal (how it evolved)

**Because AI-written code needs both verification and continuity.**

---

*Contact: hello@deca.dev*

