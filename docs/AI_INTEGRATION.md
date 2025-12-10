# AI Agent Integration

## The Workflow

```
1. BEFORE: Load CONTEXT.yaml
   ├─► Files AI can modify
   ├─► Files AI can read
   ├─► Forbidden files
   └─► Current dependencies

2. DURING: AI works in sandbox
   ├─► Hard permission limits
   └─► Must request new imports

3. AFTER: Verify AI's work
   ├─► Regenerate manifest
   ├─► Check boundaries
   └─► Run deterministic tools
```

---

## Extract Context

```bash
npx ts-node src/ai-context.ts --page /checkout > .ai-context.md
```

---

## System Prompt Template

```markdown
You are working on **[ROUTE]**.

## HARD CONSTRAINTS

Your work will be verified by deterministic tools.

### Files You MAY MODIFY
[List from permissions.allowed_to_modify]

### Files You MAY READ (not modify)
[List from permissions.allowed_to_read]

### Files You Must NEVER Touch
[List from permissions.forbidden]

### If You Need Something Not Listed
STOP and say:
> "REQUIRES_MANIFEST_UPDATE: I need [X] from [Y] because [reason]"

Do NOT proceed without approval.

---

## Current Dependencies
[List from manifest]

## Known Issues
[List from issues]

---

Your work WILL be audited by tools that don't hallucinate.
```

---

## Integration Examples

### Claude Code (CLAUDE.md)

```markdown
## Before Working on Any Page

1. Read CONTEXT.yaml if it exists
2. Follow its constraints
3. If missing, ask user to generate one

## When You Need New Imports

Say: "REQUIRES_MANIFEST_UPDATE: I need [X] from [Y] because [reason]"
Wait for approval.

## After Changes

Remind user: `npm run ai:verify --page /[route]`
```

### Cursor (.cursorrules)

```
1. Read CONTEXT.yaml before modifying any page
2. Only import from listed files or allowed_new_imports
3. Never modify forbidden files
4. After new imports, remind user to regenerate manifests
```

---

## Verify AI's Work

```bash
npx ts-node src/verify-ai-work.ts --page /checkout
```

Checks:
1. Permission boundaries
2. Forbidden imports
3. Manifest accuracy
4. Hash integrity
5. Architecture rules
6. Type safety

---

## The REQUIRES_MANIFEST_UPDATE Protocol

When AI needs something outside scope:

1. **STOP**
2. **STATE**: `REQUIRES_MANIFEST_UPDATE: I need to import useAuth from src/hooks/useAuth.ts because the checkout needs authentication.`
3. **WAIT** for approval
4. **CONTINUE** after manifest update

---

## Common Scenarios

### AI needs new utility
```
REQUIRES_MANIFEST_UPDATE: I need formatCurrency from src/lib/format.ts
```
→ Add to allowed_to_read, regenerate manifest

### AI wants to modify shared code
→ Decide: expand permissions or create local variant

### Verification fails
→ Trust the tools. Review why, undo or update permissions.
