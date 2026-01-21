# DECA Agent Instructions (Claude)

> **Version 0.8.0** — This project uses DECA (Double-Entry Coding Architecture) for verified AI development.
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

## What Makes DECA Different

DECA verification is **deterministic, not AI judgment**:

| Check | How Verified | AI Involved? |
|-------|--------------|--------------|
| Import claims | TypeScript AST | ❌ No |
| Export claims | TypeScript AST | ❌ No |
| File existence | File system | ❌ No |
| Tamper detection | HMAC-SHA256 | ❌ No |
| Orphan detection | Reverse dep graph | ❌ No |
| Hot file detection | Import count | ❌ No |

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
deca reconcile --strict # Strict mode (orphans = errors)
deca status             # Quick health check
```

### Recipes (v0.8.0)
```bash
deca recipe morning     # Start of day routine
deca recipe evening     # End of day routine
deca recipe full        # Full verification suite
deca recipe quick       # Fast check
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
| `deca-extension/src/DecaEngine.ts` | Core verification logic (~4500 lines) |
| `deca-extension/src/cli/` | CLI commands (modular structure) |
| `deca-extension/src/audit/` | Security & quality audit system |
| `deca-extension/src/types.ts` | Type definitions |
| `scripts/` | Standalone utility scripts |
| `CONTEXT.yaml` files | Module manifests |
| `DEV_LOG.yaml` files | Development journals |

---

## Test Coverage (v0.8.0)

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
