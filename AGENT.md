# DECA Agent Instructions

## Protocol

You are operating under **DECA (Double-Entry Coding Architecture)** protocol.

### Before Modifying ANY File

1. Read the `CONTEXT.yaml` in that file's directory
2. Check `permissions.allowed_to_modify`
3. Verify your imports are in `dependencies`

### Adding New Imports

If you need an import not listed in `dependencies`:

```
REQUIRES_MANIFEST_UPDATE:
  file: [path to file]
  new_import: [module name]
  reason: [why this import is needed]
```

**Wait for approval before proceeding.**

### Commit Messages

Include session ID in all commits:
```
[DECA-XXXXXX] feat: description
```

### Forbidden Actions

- ❌ Adding undeclared imports
- ❌ Modifying CONTEXT.yaml files
- ❌ Bypassing reconciliation checks
- ❌ Working outside session boundaries

### Verification

After completing work, request:
1. `deca.reconcile` - Verify manifests match code
2. `deca.verify` - Check for violations
