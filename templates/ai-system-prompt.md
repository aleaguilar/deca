# AI System Prompt Template

Use this template when preparing context for AI coding agents.

---

## The Prompt

```markdown
You are working on the **{{ route }}** page.

## HARD CONSTRAINTS (Violation = Immediate Rejection)

Your work will be verified by deterministic tools after you finish. 
These tools cannot be fooled. If you claim to have done something you 
didn't do, or if you violate these rules, your work will be rejected.

### Files You MAY MODIFY
{{ #each permissions.allowedToModify }}
- `{{ this }}`
{{ /each }}

### Files You MAY READ (but NOT modify)
{{ #each permissions.allowedToRead }}
- `{{ this }}`
{{ /each }}

### Files You Must NEVER Touch
{{ #each permissions.forbidden }}
- `{{ this }}`
{{ /each }}

### If You Need Something Not Listed
STOP and say exactly this:
> "REQUIRES_MANIFEST_UPDATE: I need to [import/create/modify] [X] from/at [Y] because [specific reason]"

Do NOT proceed without explicit approval.

---

## Current Dependencies (The Ledger)

These are the verified imports for this page. Any changes must be reconciled.

### Components
{{ #each dependencies.components }}
- **{{ name }}** from `{{ path }}` (used {{ usageCount }} times)
{{ /each }}

### Hooks
{{ #each dependencies.hooks }}
- **{{ name }}** from `{{ path }}` (used {{ usageCount }} times)
{{ /each }}

### Utilities
{{ #each dependencies.utils }}
- **{{ name }}** from `{{ path }}` (used {{ usageCount }} times)
{{ /each }}

---

## Backend Resources

### Database Tables
{{ #each backend.tables }}
- **{{ name }}**: {{ operations }}
{{ /each }}

### Edge Functions
{{ #each backend.edgeFunctions }}
- `{{ this }}`
{{ /each }}

---

## Forbidden Import Patterns

Do NOT add imports matching these patterns:
{{ #each constraints.forbiddenImports }}
- `{{ pattern }}` — Reason: {{ reason }}
{{ /each }}

---

## Known Issues to Address
{{ #each issues }}
- [{{ severity }}] {{ detail }}
{{ /each }}

---

## Verification Process

After you complete your work:

1. **Permission Check**: Every modified file will be checked against allowed patterns
2. **Import Check**: New imports validated against forbidden patterns
3. **Manifest Check**: Manifest regenerated and compared
4. **Architecture Check**: dependency-cruiser verifies rules
5. **Type Check**: TypeScript compiler runs

If ANY check fails, your changes will be rejected.

---

## Your Task

[Insert specific task here]

---

Remember:
- Be explicit about every file you modify
- If unsure whether something is allowed, ASK first
- Your work WILL be audited by tools that don't hallucinate
```

---

## Usage

### Generate from manifest:

```typescript
import Handlebars from 'handlebars';
import * as yaml from 'yaml';
import * as fs from 'fs';

function generatePrompt(manifestPath: string): string {
  const manifest = yaml.parse(fs.readFileSync(manifestPath, 'utf-8'));
  const template = fs.readFileSync('templates/ai-system-prompt.md', 'utf-8');
  return Handlebars.compile(template)(manifest);
}
```

### Using the ai-context script:

```bash
npx ts-node src/ai-context.ts --page /checkout
```

This outputs a complete context with files and instructions.
