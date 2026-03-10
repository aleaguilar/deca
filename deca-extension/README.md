# DECA CLI & VS Code Extension

**Version 0.8.0** — Verified AI Development

> **"AI writes. DECA audits. They never talk to each other."**

DECA applies accounting principles to AI-assisted development. Every code change is audited and reconciled against a ledger of declared dependencies — using deterministic verification, not AI judgment.

---

## What's New in v0.8.0

🔄 **Update System** — Check and install CLI updates  
🧪 **307 Tests** — Comprehensive test coverage  
📦 **Modular CLI** — Refactored command architecture  
🛠️ **Recipes** — Compound commands for common workflows  
🔧 **Bug Fixes** — Improved manifest generation accuracy

### Previous Releases

<details>
<summary>v0.7.0 - Session Continuity</summary>

📓 **DEV_LOG** — Development journal for session continuity  
🔄 **Session Categories** — feature, upgrade, debug, refactor, fix, plan, docs  
🧠 **Decision Records** — Track architectural decisions  
🔧 **Tech Debt Tracking** — Known issues with severity  
✍️ **Handoff Notes** — Context for next session

</details>

<details>
<summary>v0.6.0 - Sandbox by Default</summary>

🛡️ **Sandbox Mode** — Isolated development by default  
🔧 **Tool Integration** — dependency-cruiser, madge, knip orchestration  
📊 **Enhanced Manifests** — Exports, endpoints, database, env vars  
🩺 **Fix Proposals** — Actionable suggestions in warnings

</details>

<details>
<summary>v0.5.0 - Code Intelligence</summary>

🔍 **Orphan Detection** — Find files nothing imports  
🔥 **Hot File Detection** — Identify high-coupling files  
🔄 **Reverse Dependencies** — Track what imports what  
📊 **Stale Manifest Detection** — Catch drift automatically

</details>

<details>
<summary>v0.4.0 - Security Hardening</summary>

🔐 **Baseline Integrity** — HMAC signatures detect tampering  
🌳 **AST Import Extraction** — TypeScript compiler API  
⚠️ **Dangerous Patterns** — Warns about eval(), dynamic imports  
📊 **Audit Logging** — Append-only forensic trail

</details>

---

## Installation

### CLI (Recommended)

```bash
npm install -g @deca-dev/cli
```

### VS Code Extension

```bash
code --install-extension deca-0.8.0.vsix
# or
cursor --install-extension deca-0.8.0.vsix
```

---

## Quick Start

```bash
# Initialize in existing project
cd your-project
deca init

# Check status
deca status

# Start coding session
deca start --description "Adding feature X"

# Work on code...
# (DECA auto-reconciles on save in VS Code)

# Verify manually
deca reconcile

# End session
deca end
```

---

## CLI Commands

### Project Setup

```bash
deca new <name>           # Create new project with DECA
deca init                 # Initialize in existing project
deca init --taskmaster    # Enable Taskmaster integration
deca install              # Regenerate all manifests
deca uninstall            # Remove DECA from project
```

### Version Management

```bash
deca update               # Update CLI to latest
deca update check         # Check for updates
deca --version            # Show current version
```

### Verification

```bash
deca reconcile            # Verify manifests match code
deca reconcile --strict   # Warnings become errors
deca status               # Show project status
```

### Sessions

```bash
deca start                # Start in sandbox (default)
deca start --direct       # Skip sandbox
deca end                  # End session
deca review               # Review sandbox changes
deca merge                # Apply sandbox to main
deca discard              # Discard sandbox
```

### Analysis & Audit

```bash
deca tools                # Check analysis tools
deca tools --install      # Install missing tools
deca analyze              # Run full analysis
deca audit                # Security & quality audit
deca audit rules          # List audit rules
deca audit cleanup        # Remove old reports
```

### Workflow & Impact

```bash
deca workflow discover    # Discover DB workflows
deca workflow tables      # List detected tables
deca impact users.email   # Field impact analysis
deca impact --report      # Full impact report
```

### DEV_LOG

```bash
deca log show <path>      # Show development log
deca log show --all       # Show all logs
deca log init <path>      # Initialize DEV_LOG
deca log decision "text"  # Add decision
deca log debt "text"      # Add tech debt
```

### Recipes

```bash
deca recipe               # List available recipes
deca recipe morning       # Morning routine
deca recipe evening       # End of day
deca recipe full          # Full verification
deca recipe quick         # Quick check
```

### Automation

```bash
deca hooks                # Install git hooks
deca ci                   # Generate CI workflow
```

---

## Configuration

Create `deca.config.json` in your project root:

```json
{
  "sourceRoots": ["src", "app", "lib"],
  "exclude": ["**/*.test.ts", "**/__tests__/**"],
  "hotFileThreshold": 5,
  "maxManifestAge": 24,
  "orphanDetection": {
    "enabled": true,
    "entryPoints": ["src/index.ts"],
    "detectFrameworks": true
  },
  "databaseTracking": {
    "enabled": true
  },
  "sandbox": {
    "enabled": true,
    "method": "worktree"
  }
}
```

---

## Files Generated

```
your-project/
├── DECA_BASELINE.json       # Signed snapshot (commit)
├── .deca_baseline.sha256    # Integrity hash (commit)
├── .deca_audit.log          # Forensic trail (gitignore)
├── .deca_sessions.log       # Session history (commit)
├── AGENTS.md                # AI instructions (commit)
├── AGENT.md                 # Legacy compatibility shim (commit)
├── .cursorrules             # Cursor rules (commit)
├── deca.config.json         # Configuration (commit)
└── src/
    ├── CONTEXT.yaml         # Module manifest (commit)
    └── DEV_LOG.yaml         # Development log (commit)
```

---

## VS Code Extension Features

| Feature | Description |
|---------|-------------|
| **Status Bar** | ✅ Clean, ⚠️ Warnings, ❌ Errors, 🔄 Session |
| **CodeLens** | Inline indicators above imports |
| **Quick Actions** | Click to add missing imports |
| **Diagnostics** | Underlines issues in editor |
| **Sidebar Panel** | DECA dashboard |
| **Commands** | Cmd+Shift+P → "DECA:" |

### Extension Commands

| Command | Description |
|---------|-------------|
| `DECA: Install` | Initialize/regenerate DECA |
| `DECA: Reconcile` | Verify manifests |
| `DECA: Start Session` | Start coding session |
| `DECA: End Session` | End session |
| `DECA: Status` | Show status |
| `DECA: Uninstall` | Remove DECA |

---

## Testing

```bash
npm test              # Run all tests
npm run test:coverage # With coverage
npm run test:watch    # Watch mode
```

**Results:** 307 tests passing across 17 test suites

---

## Verification Types

| Type | Description | Severity |
|------|-------------|----------|
| `undeclared_import` | Import not in manifest | Error |
| `unused_declaration` | Declaration not in code | Warning |
| `missing_in_code` | File in manifest doesn't exist | Warning |
| `orphaned_file` | File not imported by anything | Warning |
| `hot_file_modified` | High-coupling file changed | Warning |
| `broken_import` | Import target doesn't exist | Error |
| `baseline_tampered` | Baseline modified outside DECA | Error |
| `stale_manifest` | Manifest references deleted files | Warning |

---

## Audit Rules

### Security (OWASP)

| Rule | Description |
|------|-------------|
| SQL-001 | SQL injection patterns |
| OWASP-A02 | Weak cryptography |
| OWASP-A03 | XSS patterns |
| OWASP-A05 | Security misconfiguration |
| OWASP-A07 | Authentication issues |

### Modularization

| Rule | Description |
|------|-------------|
| MOD-001 | File too large (>500 lines) |
| MOD-002 | Too many imports (>15) |
| MOD-003 | Circular dependency risk |

---

## CI/CD Integration

```yaml
# .github/workflows/deca.yml
name: DECA Verification
on: [pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm install -g @deca-dev/cli
      - run: deca reconcile --strict
```

---

## Documentation

- [User Guide](docs/USER_GUIDE.md)
- [Technical Report v0.7.0](docs/DECA_TECHNICAL_REPORT_v070.md)
- [Security Best Practices](docs/SECURITY_BEST_PRACTICES.md)
- [Audit Rules](docs/AUDIT_RULES.md)

---

## License

MIT

---

## Author

Alejandro Aguilar

---

*DECA — Because AI-written code still needs verification.*
