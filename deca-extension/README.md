# DECA - Double-Entry Coding Architecture

**Version 0.7.0 - Session Continuity Release**

DECA applies accounting principles to AI-assisted development. Every code change is a transaction that must be audited and reconciled against a ledger of declared dependencies.

> **The AI is not the source of truth—the manifests are.**

## What's New in v0.7.0

📓 **DEV_LOG** — Development journal alongside manifests for session continuity  
🔄 **Session Categories** — feature, upgrade, debug, refactor, fix, plan, docs  
🧠 **Decision Records** — Track architectural decisions with rationale  
🔧 **Tech Debt Tracking** — Known issues with severity and suggested fixes  
🗺️ **Roadmap** — Future plans prioritized by importance  
✍️ **Handoff Notes** — Context for the next session/agent

### Previous Releases

<details>
<summary>v0.6.0 - Sandbox by Default</summary>

🛡️ **Sandbox Mode** — Isolated development by default  
🔧 **Tool Integration** — dependency-cruiser, madge, knip orchestration  
📊 **Enhanced Manifests** — Exports, endpoints, database, env vars  
🩺 **Fix Proposals** — Actionable suggestions in warnings

</details>

<details>
<summary>v0.4.0 - Security Hardening</summary>

🔐 **Baseline Integrity Protection** — HMAC signatures detect tampering  
🌳 **AST-Based Import Extraction** — TypeScript compiler API for accuracy  
⚠️ **Dangerous Pattern Detection** — Warns about `eval()`, dynamic imports  
📊 **Comprehensive Audit Logging** — Append-only forensic trail  
🔄 **CI/CD Enforcement** — GitHub Actions workflow included

</details>  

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
├── .deca_sessions.log       # Session history (commit this)
├── AGENT.md                 # AI instructions (commit this)
├── .cursorrules             # Cursor AI rules (commit this)
└── src/
    ├── CONTEXT.yaml         # Module manifest (commit this)
    └── DEV_LOG.yaml         # Development journal (commit this) ← NEW
```

## DEV_LOG Quick Start

```bash
# Initialize DEV_LOG for a module
deca log init src --name "Source Module"

# View development log
deca log show src

# Add architectural decision
deca log decision "Use JWT tokens" --rationale "Stateless scaling"

# Track tech debt
deca log debt "Hardcoded callback URL" --severity medium

# Start session with category
deca start --category feature --description "Add OAuth"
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

- [User Guide](docs/USER_GUIDE.md)
- [Technical Report v0.7.0](docs/DECA_TECHNICAL_REPORT_v070.md)
- [Press Release v0.7.0](docs/PRESS_RELEASE_v070.md)
- [The DECA Promise v0.7.0](docs/DECA_PROMISE_v070.md)
- [Technical Report v0.6.0](docs/DECA_TECHNICAL_REPORT_v060.md)
- [L11 Implementation Plan](docs/L11-IMPLEMENTATION-PLAN.md)

## License

MIT

## Author

Alejandro Aguilar
