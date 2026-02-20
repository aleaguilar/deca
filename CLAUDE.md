# DECA Agent Instructions (Claude)

> **Version 0.9.2** — This project uses DECA (Double-Entry Coding Architecture) for verified AI development.
>
> **"AI writes. DECA audits. They never talk to each other."**

---

## DECA Compliance Workflow

### Every Session Must:

1. **START**: Run `deca reconcile` to check current state
2. **DURING**: Update CONTEXT.yaml when changing module boundaries
3. **END**: Run `deca reconcile --strict` to verify all claims

### Key Rules

| Action | DECA Requirement |
|--------|------------------|
| New file | Create/update CONTEXT.yaml |
| New export | Add to manifest exports |
| New import | Add to manifest imports |
| Delete file | Remove from manifest |
| Database change | Run `deca impact` first |

### Session Traceability

Session ID format: `YYYYMMDD_HHMMSS_XXXX` (like migrations)

Commit format:
```
feat: [description] — DECA verified (session: 20260116_143052_A7B2)
```

---

## 18-Step Evidence Ledger (v0.9.2)

| # | Step | Auto? | Enforced? |
|---|------|-------|-----------|
| 1 | PRD | Manual | Required (skippable for minor fixes) |
| 2 | Taskmaster parse + expand | Manual | Required |
| 3 | DECA command sequence | Auto | Required |
| 4 | Code simplifier (suggest-only) | Manual | Required |
| 5 | Refactor hints + justification | Manual | Required |
| 6 | DIP verification (no facade bypass) | Auto | Required |
| 7 | AI Review loop (Cursor/CodeRabbit/Sourcery/Sentry) | Manual | Required |
| 8 | ESLint | Auto | Enforced by `framework run --auto` |
| 9 | Playwright | Manual | Required |
| 10 | Automated tests + touched coverage | Auto | Enforced by `framework run --auto` |
| 11 | User-led tests (AI-authored, user-confirmed) | Manual | Required |
| 12 | Reverse-debug | Manual | Required |
| 13 | User confirmation | Manual | Required |
| 14 | DECA reconcile (strict) | Auto | Enforced by `framework run --auto` + CI |
| 15 | Learn — extract + apply lessons | Auto | Enforced by `framework run --auto` |
| 16 | Deploy (CI-only) | CI-only | Enforced in deploy mode |
| 17 | DEV_LOG entry | Auto | Enforced by `framework run --auto` |
| 18 | User acceptance tests (post-deploy) | Manual | Required |

---

## What Makes DECA Different

DECA verification is **deterministic, not AI judgment**:

| Check | How Verified | AI Involved? |
|-------|--------------|--------------|
| Import claims | TypeScript AST | No |
| Export claims | TypeScript AST | No |
| File existence | File system | No |
| Tamper detection | HMAC-SHA256 | No |
| Orphan detection | Reverse dep graph | No |
| Hot file detection | Import count | No |
| DIP violations | Import path analysis | No |
| Lesson extraction | Reconcile + ledger signals | No |

**The AI writes. DECA audits. They never talk to each other.**

---

## Quick Commands

### Daily Workflow
```bash
deca start              # Begin session (sandbox by default)
deca start --direct     # Skip sandbox for trusted changes
deca end                # End with verification
```

### Verification
```bash
deca reconcile          # Check claims match reality
deca reconcile --strict # Strict mode (orphans = errors, DIP = errors)
deca status             # Quick health check
```

### Recipes (v0.9.2)
```bash
deca recipe morning     # Start of day routine
deca recipe evening     # End of day routine
deca recipe full        # Full verification suite
deca recipe quick       # Fast check
deca recipe agent       # Full autonomous agent pipeline
```

### Agent (v0.9.2)
```bash
deca agent run --task "Add feature X"         # Autonomous pipeline
deca agent run --task "Fix bug" --type minor_fix --pr  # With PR
deca agent status                             # Show current agent status
```

### Learning (v0.9.2)
```bash
deca learn              # Show lessons database
deca learn --auto       # Extract lessons from session failures
deca learn --apply      # Update agent files with lessons
deca learn add "text"   # Manually add a lesson
```

### Database Impact
```bash
deca impact users.email # Before schema changes
deca impact users.*     # All fields in table
```

### Maintenance
```bash
deca install            # Regenerate baseline
deca audit              # Security & quality scan
deca tools --install    # Install analysis tools
```

---

## Development Guidelines

- Only modify code directly relevant to the request
- Never use placeholders like `# ... rest of the processing ...`
- Break problems into smaller steps
- Provide PLAN with REASONING before making changes

---

## Project Structure

| Path | Purpose |
|------|---------|
| `deca-extension/src/DecaEngine.ts` | Thin facade (~700 lines, delegates to engine/*) |
| `deca-extension/src/engine/` | 12 focused engine modules (config, scanner, reconciler, learning, etc.) |
| `deca-extension/src/cli/commands/` | CLI commands (modular, 20+ commands) |
| `deca-extension/src/cli/commands/agent.ts` | Autonomous agent orchestrator |
| `deca-extension/src/cli/commands/framework.ts` | 18-step framework runner with DIP + learn steps |
| `deca-extension/src/cli/commands/learn.ts` | Self-learning system |
| `deca-extension/src/engine/learning.ts` | Lesson extraction & agent file generation |
| `deca-extension/src/engine/detection.ts` | DIP violations, hot files, orphans, SSOT |
| `deca-extension/src/audit/` | Security & quality audit system |
| `deca-extension/src/types/` | Type definitions (10 domain modules) |
| `deca-extension/src/tools/` | External tool integration |
| `scripts/` | Standalone utility scripts |
| `CONTEXT.yaml` files | Module manifests |
| `.deca/lessons.json` | Lessons learned database |

---

## Test Coverage (v0.9.2)

| Metric | Result |
|--------|--------|
| Test Suites | 17 |
| Total Tests | 307 |
| Import Detection | 99% |
| Tamper Detection | 99% |

---

## Adding New Imports Protocol

If you need an import not listed in CONTEXT.yaml:

```
REQUIRES_MANIFEST_UPDATE:
  file: src/api/users.ts
  new_import: "@supabase/supabase-js"
  reason: Need Supabase client for database operations
```

**STOP and WAIT for approval before proceeding.**

---

*Context improved by Giga AI*
