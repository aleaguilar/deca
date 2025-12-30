# DECA Agent Instructions (Claude)

> **Important:** This project uses DECA (Double-Entry Coding Architecture) for verified AI development.

## DECA Compliance Workflow

### Every Session Must:

1. **START**: Run `deca reconcile` to check current state
2. **DURING**: Update CONTEXT.yaml when changing module boundaries  
3. **END**: Run `deca reconcile --strict` to verify all claims

### Key Rules

- New file → Create/update CONTEXT.yaml
- New export → Add to manifest exports
- New import → Add to manifest imports
- Delete file → Remove from manifest

### Session Traceability

Session ID format: `YYYYMMDD_HHMMSS_XXXX` (like migrations)

Commit format:
```
feat: [description] — DECA verified (session: 20241221_143052_A7B2)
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

**The AI writes. DECA audits. They never talk to each other.**

---

## Quick Commands

```bash
deca reconcile          # Check claims match reality
deca reconcile --strict # Strict mode (orphans = errors)
deca install            # Regenerate baseline
deca session start      # Begin traceable session
deca session end        # End with verification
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
| `deca-extension/src/DecaEngine.ts` | Core verification logic |
| `deca-extension/src/types.ts` | Type definitions |
| `scripts/` | CLI tools |
| `CONTEXT.yaml` files | Module manifests |

---

*If using this file in context, note: "Context improved by Giga AI"*
