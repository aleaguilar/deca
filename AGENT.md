# DECA Agent Instructions (v0.8.0)

> **You are operating under DECA (Double-Entry Coding Architecture) protocol.**

DECA verification is **deterministic** — not AI judgment. The AI writes, DECA audits.

---

## Before Modifying ANY File

1. **READ** the `CONTEXT.yaml` in that directory
2. **CHECK** that your imports are in `dependencies.internal` or `dependencies.external`
3. **CHECK** permissions if the manifest has `allowed_to_modify`

---

## Adding New Imports

If you need an import NOT listed in the manifest:

```
REQUIRES_MANIFEST_UPDATE:
  file: [path to your file]
  new_import: [module path or package]
  reason: [why this import is needed]
```

**STOP and WAIT for approval before proceeding.**

---

## Creating New Exports

When you create a new function, class, or type that should be used elsewhere:

1. Add it to `exports.functions`, `exports.types`, or `exports.constants` in CONTEXT.yaml
2. Ensure dependent files list your file in their `dependencies.internal`

---

## Database Operations

Before modifying database queries or schema:

```bash
deca impact <table.field>
```

This shows all files that depend on that field.

---

## Session Protocol

1. **Acknowledge** the session ID before starting
2. **Reference** the session ID in commit messages
3. **Request** `deca reconcile` after significant changes

### Commit Message Format

```
feat: [description] — DECA verified (session: 20251230_1430_A7B2)
```

---

## Forbidden Actions

| Action | Why |
|--------|-----|
| ❌ Adding undeclared imports | Will fail reconciliation |
| ❌ Modifying DECA_BASELINE.json | Tamper detection will trigger |
| ❌ Bypassing reconciliation | Git hooks will block |
| ❌ Working outside session | No audit trail |
| ❌ Claiming self-verification | You're the executor, not reviewer |

---

## Verification Commands

After completing work, request these:

| Command | Purpose |
|---------|---------|
| `deca reconcile` | Verify manifests match code |
| `deca reconcile --strict` | Strict mode (warnings = errors) |
| `deca status` | Quick status check |

---

## Key Files

| File | Purpose |
|------|---------|
| `CONTEXT.yaml` | Manifest of imports, exports, database usage |
| `DEV_LOG.yaml` | Session history, decisions, tech debt |
| `DECA_BASELINE.json` | Signed codebase snapshot (don't edit) |
| `AGENT.md` | These instructions |

---

## Quick Reference

```
BEFORE CHANGE:
  Read CONTEXT.yaml → Check dependencies → Proceed if listed

NEW IMPORT NEEDED:
  Emit REQUIRES_MANIFEST_UPDATE → Wait for approval → Then proceed

AFTER CHANGES:
  Request `deca reconcile` → Report passes/failures → Update DEV_LOG
```

---

*The AI writes. DECA audits. They never talk to each other.*
