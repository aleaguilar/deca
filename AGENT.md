# DECA Agent Instructions

## Protocol

You are operating under **DECA (Double-Entry Coding Architecture)** protocol v0.7.0.

### Before Modifying ANY File

1. Read the `CONTEXT.yaml` in that file's directory
2. Read the `DEV_LOG.yaml` for session context (if exists)
3. Check `permissions.allowed_to_modify`
4. Verify your imports are in `dependencies`

### DEV_LOG Protocol (v0.7.0)

#### At Session Start

1. Read `DEV_LOG.yaml` in affected directories
2. Review `handoff_notes` from last session
3. Check `known_issues` for relevant tech debt
4. Review `roadmap` for priorities
5. Note recent `decisions` for context

#### During Session

1. Update task status as you complete work
2. Document reasoning for significant decisions
3. Note any new tech debt discovered
4. Run `deca reconcile` periodically

#### At Session End

1. Write `handoff_notes` for next session
2. Update `reasoning` with why choices were made
3. Record `outcome` (files added/modified)

#### Format for Handoff Notes

```yaml
handoff_notes: |
  - Completed: [what was done]
  - Blocked: [what couldn't be done and why]
  - Next: [suggested next steps]
  - Warning: [gotchas for next developer]
```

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
[DECA-YYYYMMDD_HHMMSS_XXXX] feat: description
```

### Session Categories

When starting work, use appropriate category:
- `feature` — New functionality
- `upgrade` — Improvements to existing code
- `debug` — Bug fixes
- `refactor` — Code restructuring
- `fix` — Quick patches
- `plan` — Architecture planning
- `docs` — Documentation

### Recording Decisions

For significant architectural choices:

```bash
deca log decision "Decision text" --rationale "Why this was chosen"
```

### Tracking Tech Debt

When you notice issues that can't be fixed now:

```bash
deca log debt "Issue description" --severity medium --fix "Suggested fix"
```

### Forbidden Actions

- ❌ Adding undeclared imports
- ❌ Modifying CONTEXT.yaml files directly
- ❌ Bypassing reconciliation checks
- ❌ Working outside session boundaries
- ❌ Ending session without handoff notes

### Verification

After completing work, request:
1. `deca reconcile` — Verify manifests match code
2. `deca log show` — Review the development log
3. `deca end` — End session with handoff notes
