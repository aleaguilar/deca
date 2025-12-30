# The DECA Promise v0.7.0

> **What DECA Guarantees — And What It Doesn't**

---

## The Core Promise

**DECA provides objective, deterministic verification that AI-generated code matches declared specifications, with session continuity for context across development sessions.**

When `deca reconcile` passes, you know:
1. Every file's imports match its manifest declarations
2. Every manifest declaration is actually used in code
3. No undeclared dependencies were introduced
4. No files are missing manifest coverage

When `deca log show` works, you know:
5. What was worked on in previous sessions
6. Why architectural decisions were made
7. What technical debt exists
8. What the next steps should be

---

## What DECA Does

### ✅ Verifies Code Matches Claims

```yaml
# CONTEXT.yaml says this file uses:
dependencies:
  external: ["react", "axios"]

# DECA checks: Does the actual file import these?
# If it imports "lodash" but that's not declared → ERROR
```

### ✅ Detects Drift in Both Directions

| Direction | Check |
|-----------|-------|
| Code → Manifest | "You're using X but didn't declare it" |
| Manifest → Code | "You declared Y but never use it" |

### ✅ Tracks What Each File Provides

```yaml
- path: "src/api/users.ts"
  exports:
    functions:
      - { name: "getUsers", async: true }
  endpoints:
    - { method: "GET", path: "/api/users" }
  database:
    tables: ["users"]
```

### ✅ Identifies Architecture Issues

- **Orphaned files** — Not imported by anything (dead code?)
- **Hot files** — Too many dependents (high coupling)
- **Circular deps** — Via tool integration

### ✅ Provides Actionable Fixes

Every warning includes a `FIX:` suggestion:
```
⚠️ Orphaned file: src/oldHelper.ts
   FIX: Delete if unused, or add to entry points
```

### ✅ Works Without AI

All verification is deterministic:
- AST parsing for imports/exports
- Tool integration (dep-cruiser, madge, knip)
- Hash comparison for tamper detection

### ✅ Tracks Development History (NEW in v0.7.0)

```yaml
# DEV_LOG.yaml shows:
sessions:
  - id: "20251229_103052_A7B2"
    category: feature
    description: "Added Google OAuth"
    reasoning: "Chose NextAuth for token refresh"
    handoff_notes: "Need Apple OAuth next"
```

### ✅ Records Architectural Decisions (NEW in v0.7.0)

```yaml
decisions:
  - date: "2025-12-29"
    decision: "Use JWT for sessions"
    rationale: "Stateless scaling, reduced DB load"
    alternatives_considered:
      - "Database sessions (rejected: scaling)"
```

### ✅ Tracks Technical Debt (NEW in v0.7.0)

```yaml
known_issues:
  - id: DEBT-001
    severity: medium
    description: "OAuth callback URL hardcoded"
    suggested_fix: "Move to env var"
```

### ✅ Enables Session Continuity (NEW in v0.7.0)

- Agents read previous session's handoff notes
- Decisions are documented with rationale
- Tech debt is tracked explicitly
- Roadmap items are prioritized

---

## What DECA Does NOT Do

### ❌ Verify Code Correctness

DECA doesn't check if your code works. It checks if your code matches your claims.

```typescript
// This code is buggy, but DECA won't catch it:
function add(a, b) { return a - b; }  // Bug: should be a + b
```

### ❌ Replace Code Review

DECA verifies structure, not quality. You still need:
- Human review for logic
- Tests for behavior
- Linting for style

### ❌ Guarantee Security

DECA tracks dependencies but doesn't audit them:
- Vulnerable packages still pass
- SQL injection in code still passes
- Bad auth logic still passes

### ❌ Verify Business Logic

DECA knows your file uses the `users` table but not if the queries are correct.

### ❌ Replace Human Memory (NEW in v0.7.0)

DEV_LOG records what happened, not what should happen next.
AI interprets the log, humans provide direction.

### ❌ Guarantee Complete Context (NEW in v0.7.0)

If developers don't write handoff notes, there's nothing to read.
DEV_LOG is only as good as what's recorded.

### ❌ Work Offline (Tools)

The full analysis (`deca analyze`) requires npm tools. Basic reconcile and log commands work offline.

---

## The Trust Model

### DECA Trusts:
- The manifest files you commit
- The baseline you generate
- Your entry point declarations
- The DEV_LOG entries you create

### DECA Verifies:
- Code matches manifests
- Manifests haven't been tampered with
- All source files are covered
- DEV_LOG exists alongside manifests (warning only)

### You Trust:
- DECA's deterministic checks
- The underlying tools (TypeScript, dep-cruiser)
- Your own manifest declarations
- Your own DEV_LOG entries

---

## Guarantees by Security Level

| Level | Guarantee |
|-------|-----------|
| `legacy` | Basic manifest existence |
| `standard` | Bidirectional verification (warnings) |
| `strict` | Bidirectional verification (errors) + full coverage required |

---

## When DECA Passes

A passing `deca reconcile` means:

1. **Structural Integrity** — Declared deps match actual imports
2. **Coverage** — All source files have manifests
3. **Consistency** — Manifests weren't modified outside DECA
4. **Awareness** — You've been warned about orphans/hot files

It does NOT mean:
- Code works correctly
- Code is secure
- Code follows best practices
- Code is efficient

---

## When DEV_LOG Helps

A complete DEV_LOG means:

1. **Session History** — What was worked on, when, by whom
2. **Decision Context** — Why choices were made
3. **Known Issues** — What tech debt exists
4. **Future Plans** — What's on the roadmap

It does NOT mean:
- All decisions were good
- All issues are captured
- The roadmap is complete
- Context is perfectly preserved

---

## The Non-Technical Promise

For non-technical founders using AI:

> "DECA won't write your code. It won't review your business logic. But it will tell you — objectively, without hallucination — whether what the AI built matches what it claimed to build."

> "DEV_LOG won't remember everything. But it gives the next AI session a fighting chance to understand what happened before."

This is the accounting audit for code:
- The AI is the bookkeeper
- DECA is the auditor
- The ledger (CONTEXT.yaml) must balance
- The journal (DEV_LOG.yaml) provides context

---

## Version History

| Version | Promise Addition |
|---------|------------------|
| 0.4.0 | Tamper detection, security levels |
| 0.5.0 | Hot files, orphan detection, reverse deps |
| 0.5.3 | Enhanced exports, tool integration |
| 0.6.0 | Sandbox by default, fix proposals |
| **0.7.0** | **DEV_LOG for session continuity** |

---

## The DEV_LOG Promise

**What DEV_LOG guarantees:**
1. Handoff notes from last session are available
2. Decisions are recorded with rationale
3. Tech debt is tracked with severity
4. Roadmap items are prioritized

**What DEV_LOG does NOT guarantee:**
1. Notes are complete or accurate
2. Decisions were correct
3. All issues are captured
4. AI will follow the roadmap

---

*DECA — Verification and continuity, not validation.*

