# DECA Architecture

> **Double-Entry Coding Architecture** — Verified AI Development

## Executive Summary

DECA is a **zero-trust verification framework** for AI-assisted development where:

1. **Deterministic tools own the truth** — AST parsers, not AI
2. **Manifests are ledgers** — Must reconcile with actual code
3. **Sessions are audited** — Every change is traceable
4. **Verification is external** — The AI doesn't verify itself

---

## The Double-Entry Principle

```
┌─────────────────────────────────────────────────────────────────┐
│                    DOUBLE-ENTRY SYSTEM                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  CODE (The Cash)                MANIFEST (The Ledger)           │
│  ════════════════               ═══════════════════════         │
│                                                                 │
│  import { Button }         ←→   dependencies.internal:          │
│    from './ui'                    - "./ui"                      │
│                                                                 │
│  export function           ←→   exports.functions:              │
│    getUser()                      - name: "getUser"             │
│                                                                 │
│  .from('orders')           ←→   database.tables:                │
│                                   - "orders"                    │
│                                                                 │
│  ═══════════════════════════════════════════════════════════    │
│                                                                 │
│  RECONCILIATION (Bidirectional):                                │
│                                                                 │
│    Code → Manifest: Every import must be declared               │
│    Manifest → Code: Every declaration must exist                │
│                                                                 │
│  If unbalanced → TRANSACTION REJECTED                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## System Layers

### Layer 1: Static Analysis (DecaEngine)

```
┌─────────────────────────────────────────────────────────────────┐
│                     ANALYSIS LAYER                              │
│                                                                 │
│  TypeScript AST    │   File System    │   Git Integration       │
│       │                    │                    │               │
│       ▼                    ▼                    ▼               │
│  Import/Export     Module Discovery      Session Tracking       │
│  Extraction        Orphan Detection      Commit Verification    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Key Components:**

| Component | Purpose |
|-----------|---------|
| `DecaEngine.ts` | Core verification logic (~4500 lines) |
| `extractImportsAST()` | TypeScript Compiler API import extraction |
| `detectOrphanedFiles()` | Reverse dependency graph analysis |
| `detectHotFiles()` | High-coupling file detection |
| `validateBaselineIntegrity()` | HMAC-SHA256 tamper detection |

### Layer 2: Manifest Generation

DECA generates `CONTEXT.yaml` manifests via:

1. **AST Parsing** — Extract all imports and exports
2. **Database Tracking** — Detect `.from()`, `.rpc()` patterns
3. **API Tracking** — Detect external API calls
4. **Env Var Tracking** — Detect `process.env` usage
5. **Hash Generation** — Content-based integrity hashes

### Layer 3: Reconciliation

```
┌─────────────────┐        ┌─────────────────┐
│  CONTEXT.yaml   │        │   Actual Code   │
│   (Manifest)    │        │     (Files)     │
└────────┬────────┘        └────────┬────────┘
         │                          │
         └──────────┬───────────────┘
                    │
                    ▼
         ┌──────────────────┐
         │   RECONCILE      │
         │                  │
         │  - Import check  │
         │  - Export check  │
         │  - File coverage │
         │  - Orphan check  │
         │  - Hot file check│
         │  - Tamper check  │
         └────────┬─────────┘
                  │
           ┌──────┴──────┐
           │             │
        BALANCED     UNBALANCED
           │             │
        ✅ PASS       ❌ FAIL
```

### Layer 4: Session Management

```
┌─────────────────────────────────────────────────────────────────┐
│                    SESSION LIFECYCLE                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  START                    DURING                    END         │
│  ─────                    ──────                    ───         │
│                                                                 │
│  • Generate ID            • Track changes           • Final     │
│  • Create snapshot        • Auto-reconcile            reconcile │
│  • Init sandbox           • Log operations          • Log to    │
│    (optional)                                         DEV_LOG   │
│                                                     • Clean up  │
│                                                                 │
│  Session ID: 20251230_1430_A7B2                                │
│  (Timestamp + Random suffix for uniqueness)                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Layer 5: Audit & Security

```
┌─────────────────────────────────────────────────────────────────┐
│                     SECURITY LAYERS                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  BASELINE INTEGRITY                                             │
│  ─────────────────                                              │
│  • HMAC-SHA256 signature in DECA_BASELINE.json                 │
│  • Separate .deca_baseline.sha256 hash file                    │
│  • Detects any manual tampering                                │
│                                                                 │
│  AUDIT LOGGING                                                  │
│  ─────────────                                                  │
│  • Append-only .deca_audit.log                                 │
│  • Records: install, reconcile, session_start, session_end    │
│  • Forensic trail for investigations                           │
│                                                                 │
│  SECURITY SCANNING                                              │
│  ────────────────                                               │
│  • OWASP pattern detection (SQL injection, XSS, etc.)         │
│  • Dangerous pattern detection (eval, dynamic imports)        │
│  • Modularization rules (file size, coupling)                 │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Data Flow

```
┌─────────┐     ┌──────────┐     ┌─────────────┐     ┌──────────┐
│  User   │────▶│ CLI/IDE  │────▶│ DecaEngine  │────▶│  Output  │
└─────────┘     └──────────┘     └─────────────┘     └──────────┘
                     │                  │                  │
                     │                  │                  │
              ┌──────┴──────┐    ┌─────┴─────┐     ┌──────┴──────┐
              │             │    │           │     │             │
           Commands      Config  Analysis   Results
              │             │    │           │     │             │
           • init        • deca  • AST      • Pass/Fail
           • start         .config parse    • Warnings
           • reconcile     .json • Orphans  • Errors
           • end               • Hot files • Reports
           • audit             • Coverage  • Logs
```

---

## File Structure

```
your-project/
│
├── DECA FILES (Project Root)
│   ├── DECA_BASELINE.json       # Signed codebase snapshot
│   ├── .deca_baseline.sha256    # Integrity verification hash
│   ├── .deca_audit.log          # Append-only forensic trail
│   ├── .deca_sessions.log       # Session history
│   ├── deca.config.json         # Configuration (optional)
│   ├── AGENTS.md                 # AI agent instructions
│   └── .cursorrules             # Cursor-specific rules
│
├── SOURCE DIRECTORIES (Auto-detected)
│   └── src/
│       ├── CONTEXT.yaml         # Directory manifest
│       ├── DEV_LOG.yaml         # Development journal
│       └── [subdirectories]/
│           ├── CONTEXT.yaml     # Nested manifest
│           └── DEV_LOG.yaml     # Nested journal
│
└── DECA WORKSPACE (Temporary)
    └── .deca/
        ├── audits/              # Audit report history
        └── sandbox/             # Git worktree (if sandbox enabled)
```

---

## Manifest Schema (CONTEXT.yaml)

```yaml
# Directory metadata
directory:
  path: src/
  type: directory
  scope: directory

# Per-file declarations
modules:
  - path: "src/api/users.ts"
    type: api
    
    # What this file provides
    exports:
      functions:
        - { name: "getUsers", async: true }
      types:
        - { name: "User", kind: "interface" }
      constants: ["DEFAULT_LIMIT"]
    
    # What this file needs
    dependencies:
      internal:
        - "./db"
        - "../utils/auth"
      external:
        - "express"
        - "zod"
    
    # API endpoints defined
    endpoints:
      - { method: "GET", path: "/api/users" }
    
    # Database operations
    database:
      tables: ["users", "profiles"]
      rpc: ["get_user_stats"]
    
    # Environment variables
    envVars:
      - { name: "DATABASE_URL", required: true }
    
    # External API calls
    externalApis:
      - { api: "Stripe", endpoints: ["/v1/customers"] }

# Permissions for AI agents
permissions:
  allowed_to_modify:
    - "src/api/**"
  requires_approval:
    - "new external imports"

# Architectural constraints
constraints:
  max_files: 20
  forbidden_imports: []
```

---

## Baseline Schema (DECA_BASELINE.json)

```json
{
  "version": "2.8.0",
  "createdAt": "2025-12-31T00:00:00.000Z",
  "generatedAt": "2025-12-31T00:00:00.000Z",
  
  "config": {
    "sourceRoots": ["src"],
    "exclude": ["**/*.test.ts"],
    "orphanDetection": { "enabled": true },
    "hotFileThreshold": 5
  },
  
  "modules": {
    "src/index.ts": {
      "hash": "abc123...",
      "type": "module",
      "imports": ["./utils", "express"]
    }
  },
  
  "importedBy": {
    "src/utils.ts": ["src/index.ts", "src/api.ts"]
  },
  
  "hotFiles": [
    { "file": "src/utils.ts", "dependentCount": 8 }
  ],
  
  "orphanedFiles": ["src/legacy.ts"],
  
  "signature": "hmac-sha256:..."
}
```

---

## Verification Matrix

| What | How | Deterministic? |
|------|-----|----------------|
| Imports match manifest | TypeScript AST | ✅ Yes |
| Exports match manifest | TypeScript AST | ✅ Yes |
| Files exist | File system | ✅ Yes |
| No orphans | Reverse dep graph | ✅ Yes |
| No hot files | Import count | ✅ Yes |
| No tampering | HMAC-SHA256 | ✅ Yes |
| Security patterns | Regex scanning | ✅ Yes |
| Code correctness | — | ❌ Out of scope |
| Business logic | — | ❌ Out of scope |

---

## Trust Model

| DECA Trusts | DECA Does NOT Trust |
|-------------|---------------------|
| Manifest files you commit | AI-generated claims |
| Baseline signatures | Code correctness |
| Entry point declarations | Business logic |
| DEV_LOG entries you write | External dependencies |
| Git commit history | Runtime behavior |

---

## Tool Integration

| Tool | Purpose | Integration |
|------|---------|-------------|
| **TypeScript** | AST parsing | Import/export extraction |
| **dependency-cruiser** | Import rules | Architecture enforcement |
| **madge** | Circular detection | Quick cycle check |
| **knip** | Unused code | Dead code detection |
| **ts-prune** | Unused exports | TypeScript accuracy |
| **Git** | Version control | Session tracking, sandbox |

---

## Extension Points

### Custom Audit Rules

Add custom rules to `src/audit/rules/`:

```typescript
export default {
  id: 'CUSTOM-001',
  name: 'No console.log',
  category: 'quality',
  severity: 'warning',
  pattern: /console\.log\(/,
  message: 'Remove console.log before commit'
};
```

### Custom Entry Points

Configure framework-specific entry points:

```json
{
  "orphanDetection": {
    "entryPoints": [
      "src/pages/**/*.tsx",
      "src/app/**/page.tsx"
    ],
    "detectFrameworks": true
  }
}
```

### Custom Database Patterns

Add ORM-specific patterns:

```json
{
  "databaseTracking": {
    "enabled": true,
    "patterns": {
      "prisma": "prisma\\.([a-z]+)\\.",
      "drizzle": "db\\.select\\(\\)"
    }
  }
}
```

---

## Performance Considerations

| Operation | Typical Time | Notes |
|-----------|--------------|-------|
| `deca init` | 5-30s | Depends on codebase size |
| `deca reconcile` | 1-5s | AST parsing is fast |
| `deca audit` | 2-10s | Pattern matching |
| `deca status` | <1s | File system checks |

**Optimization Tips:**
- Use `.gitignore` patterns in `exclude` config
- Set reasonable `hotFileThreshold` (default: 5)
- Run `deca install` weekly for baseline freshness

---

*Architecture designed for trust but verify — where the AI writes and DECA audits.*
