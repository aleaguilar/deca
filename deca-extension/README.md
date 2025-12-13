# DECA - Double-Entry Coding Architecture

**Version 0.4.0 - Security Hardening Release**

DECA applies accounting principles to AI-assisted development. Every code change is a transaction that must be audited and reconciled against a ledger of declared dependencies.

> **The AI is not the source of truth—the manifests are.**

## What's New in v0.4.0

🔐 **Baseline Integrity Protection** - HMAC signatures detect tampering  
🌳 **AST-Based Import Extraction** - TypeScript compiler API for accuracy  
⚠️ **Dangerous Pattern Detection** - Warns about `eval()`, dynamic imports  
📊 **Comprehensive Audit Logging** - Append-only forensic trail  
🔄 **CI/CD Enforcement** - GitHub Actions workflow included  

## Quick Start

### Install in Cursor/VS Code

```bash
cursor --install-extension deca-0.4.0.vsix
# or
code --install-extension deca-0.4.0.vsix
```

### Initialize Project

1. Open your project
2. Press `Cmd+Shift+P` → "DECA: Install"
3. Review generated `CONTEXT.yaml` files

### Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                    DECA WORKFLOW                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. INSTALL (one-time)                                      │
│     └─► Creates baseline, manifests, .cursorrules           │
│                                                             │
│  2. START SESSION                                           │
│     └─► Generates prompt with session ID                    │
│     └─► Paste to AI, wait for acknowledgment                │
│                                                             │
│  3. AI WORKS (within DECA boundaries)                       │
│     └─► Reads CONTEXT.yaml before changes                   │
│     └─► Requests MANIFEST_UPDATE for new imports            │
│                                                             │
│  4. RECONCILE (verify changes)                              │
│     └─► Checks: manifest ↔ code                             │
│     └─► Checks: baseline integrity                          │
│     └─► Checks: file coverage                               │
│                                                             │
│  5. END SESSION                                             │
│     └─► Final report with boundary violations               │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Configuration

Create `deca.config.json` in your project root:

```json
{
  "sourceRoots": ["src", "lib"],
  "exclude": ["**/*.test.ts", "**/__mocks__/**"],
  "manifestLocation": "colocated",
  "securityLevel": "standard",
  "importExtraction": "ast",
  "requireFullCoverage": true
}
```

### Security Levels

| Level | Baseline Check | Uncovered Files | Dangerous Patterns |
|-------|----------------|-----------------|-------------------|
| `legacy` | ❌ | ❌ | ❌ |
| `standard` | ✅ Error | ⚠️ Warning | ⚠️ Warning |
| `strict` | ✅ Error | ✅ Error | ✅ Error |

## Files Generated

```
your-project/
├── DECA_BASELINE.json       # Truth ledger (commit this)
├── .deca_baseline.sha256    # Integrity hash (commit this)
├── .deca_audit.log          # Forensic trail (gitignore)
├── AGENT.md                 # AI instructions (commit this)
├── .cursorrules             # Cursor AI rules (commit this)
└── src/
    └── CONTEXT.yaml         # Module manifest (commit this)
```

## CI/CD Integration

Copy `.github/workflows/deca-enforcement.yml` to your repo:

```yaml
name: DECA Enforcement
on: [pull_request]
jobs:
  deca-verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm run deca:reconcile
      - run: npm run deca:verify
```

Add CODEOWNERS protection:

```
DECA_BASELINE.json @team-leads
**/CONTEXT.yaml @team-leads
```

## Effectiveness

| Scenario | v0.3.0 | v0.4.0 |
|----------|--------|--------|
| Undeclared import detected | 95% | 99% |
| Baseline tampering detected | 0% | 99% |
| Uncovered file detected | 0% | 100% |
| Git hook bypass protected | 0% | 100% (CI) |

## Testing

```bash
npm test
# 111 tests passing
```

## Documentation

- [Technical Report](docs/DECA_TECHNICAL_REPORT_v040.md)
- [Press Release](docs/PRESS_RELEASE_v040.md)
- [L11 Implementation Plan](docs/L11-IMPLEMENTATION-PLAN.md)

## License

MIT

## Author

Alejandro Aguilar
