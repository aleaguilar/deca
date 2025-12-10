# Architecture: Accounting-Based Coding

## Executive Summary

A **zero-trust, double-entry bookkeeping system** for AI-assisted development where:

1. **Deterministic tools own the truth** (never AI)
2. **Manifests are ledgers** that must reconcile with code
3. **AI agents work in locked rooms** with explicit permissions
4. **CI is the auditor** that never blinks

---

## The Accounting Metaphor

```
┌─────────────────────────────────────────────────────────────┐
│                    DOUBLE-ENTRY SYSTEM                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  CODE (The Cash)           MANIFEST (The Ledger)            │
│  ════════════════          ══════════════════════           │
│                                                              │
│  import { Button }    ←→   dependencies.components:         │
│    from '@/ui'                - path: src/ui/Button.tsx     │
│                                                              │
│  .from('orders')      ←→   backend.tables:                  │
│                                - name: orders                │
│                                                              │
│  ════════════════════════════════════════════════════════   │
│                                                              │
│  RECONCILIATION:                                             │
│                                                              │
│  Every import = ledger entry                                 │
│  Missing entry = unbalanced books = REJECTED                 │
│  Extra entry = ghost transaction = REJECTED                  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## System Layers

### Layer 1: Static Analysis

```
┌─────────────────────────────────────────────────────────┐
│                    ANALYSIS LAYER                        │
│                                                          │
│  dependency-cruiser  │  knip  │  madge  │  ast-grep     │
│         │                │         │           │         │
│         └────────────────┴─────────┴───────────┘         │
│                          │                               │
│                          ▼                               │
│                   CONTEXT.yaml                           │
└─────────────────────────────────────────────────────────┘
```

### Layer 2: Manifest Generation

1. Parse AST to trace all imports
2. Detect database table usage
3. Find edge function invocations
4. Generate deterministic hash

### Layer 3: CI Enforcement

```yaml
# Regenerate → Compare → Fail if different
- run: npm run manifest:generate -- --output fresh/
- run: diff -r .manifests/ fresh/
```

### Layer 4: AI Context

```typescript
// Load ONLY allowed files
const files = manifest.permissions.allowed_to_modify
  .concat(manifest.permissions.allowed_to_read)
  .flatMap(pattern => glob(pattern));
```

### Layer 5: Post-Task Verification

1. Check permission boundaries
2. Check forbidden imports
3. Verify manifest accuracy
4. Run type check
5. Run tests

---

## Manifest Schema

```yaml
meta:
  page: string           # File path
  route: string          # URL route
  hash: string           # SHA256 hash
  last_analyzed: datetime

dependencies:
  components:
    - path: string
      exports_used: string[]
      usage_count: number
  hooks: [...]
  utils: [...]

backend:
  tables:
    - name: string
      operations: [select, insert, update, delete]
  edge_functions: string[]

permissions:
  allowed_to_modify: string[]   # Glob patterns
  allowed_to_read: string[]
  forbidden: string[]
  allowed_new_imports: string[]

constraints:
  forbidden_imports:
    - pattern: string
      reason: string

issues:
  - type: string
    detail: string
    severity: error|warning|info
```

---

## Reconciliation Rules

1. **Every import in code MUST appear in manifest**
2. **Every entry in manifest MUST exist in code**
3. **Hash MUST match regenerated hash**
4. **AI modifications MUST stay within permissions**

If ANY fails → Transaction rejected.

---

## Why This Works

| Problem | Solution |
|---------|----------|
| AI greps everything | Manifest lists exact files |
| AI lies about changes | Deterministic diff catches lies |
| Orphaned code | CI fails if manifest ≠ reality |
| Context explosion | Only manifest files loaded |
| Refactoring fear | No file moves needed |
