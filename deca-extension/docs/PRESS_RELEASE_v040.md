# DECA v0.4.0 Press Release

## Double-Entry Coding Architecture Achieves 95% AI Verification Reliability

**December 2025** — DECA v0.4.0 introduces comprehensive security hardening that transforms AI code verification from "trust but verify" to "verify always, trust never."

### The Challenge

AI coding assistants like Cursor, Claude, and GitHub Copilot can dramatically accelerate development, but they operate without deterministic verification. Previous DECA versions detected violations when reconciliation was explicitly called, but determined AI agents could bypass protections by:

- Not calling reconcile after changes
- Modifying baseline files to legitimize unauthorized changes  
- Creating files outside manifest coverage
- Using `git commit --no-verify` to bypass pre-commit hooks

### The Solution: Security Hardening

DECA v0.4.0 addresses all identified vulnerabilities through a defense-in-depth approach:

**🔐 Baseline Integrity Protection**
- Cryptographic HMAC signatures detect tampering
- Separate hash file enables external validation
- Signature verification tied to git state

**🔍 Comprehensive Coverage Enforcement**
- All source files must have manifest coverage
- Uncovered files flagged as violations (strict mode) or warnings (standard mode)
- Legacy mode available for gradual adoption

**🌳 AST-Based Import Extraction**
- TypeScript compiler API replaces regex parsing
- Handles dynamic imports, re-exports, and edge cases
- Fallback to regex for non-TypeScript files

**⚠️ Dangerous Pattern Detection**
- Detects `eval()`, `new Function()`, dynamic requires
- Warns about patterns that could bypass static analysis
- Configurable severity levels

**📊 Comprehensive Audit Logging**
- Append-only audit trail for forensics
- All operations logged with timestamps
- Session boundary violation tracking

**🔄 CI/CD Enforcement**
- GitHub Actions workflow template included
- Server-side verification cannot be bypassed
- CODEOWNERS template protects critical files

### Effectiveness Improvement

| Scenario | v0.3.0 | v0.4.0 |
|----------|--------|--------|
| Overall effectiveness | ~70% | **~95%** |
| Baseline tampering detected | 0% | 99% |
| Uncovered file detected | 0% | 100% |
| Git hook bypass protection | 0% | 100% (CI) |

### Configuration Options

```json
{
  "sourceRoots": ["src"],
  "securityLevel": "standard",     // 'legacy' | 'standard' | 'strict'
  "importExtraction": "ast",       // 'regex' | 'ast'
  "requireFullCoverage": true
}
```

### Test Coverage

- **111 tests passing** (32 new security tests)
- Zero regressions from v0.3.0
- Comprehensive edge case coverage

### Getting Started

```bash
# Install extension in Cursor/VS Code
cursor --install-extension deca-0.4.0.vsix

# Initialize in your project
# Press Cmd+Shift+P → "DECA: Install"
```

### What's Next: v0.5.0 Code Intelligence

DECA v0.5.0 will introduce comprehensive code intelligence features:

**🔍 Dead Code Detection (Orphan Analysis)**
- Identify files never imported by any other module
- Detect AI "slop" - code generated from scratch instead of reusing existing modules
- Configurable entry point exclusions for pages, app roots

**🔗 Reverse Dependency Tracking**
- Know which files depend on each module
- Impact analysis before making changes
- Hot file detection (5+ dependents) for high-risk changes

**💥 Broken Import Detection**
- Catch imports referencing non-existent files
- Prevent AI from referencing deleted/renamed files
- Runtime errors caught at build time

**🗄️ Database Operation Tracking**
- Track Supabase RPC calls, table queries, edge functions per file
- Enforce Single Source of Truth - detect duplicate calls
- External API tracking (Stripe, OpenAI, etc.)

**🏖️ Sandbox Mode**
- AI works in isolated git worktree
- Review changes before they affect original code
- Merge, discard, or continue editing
- Original codebase never compromised

### v0.5.0 Goals

| Goal | How |
|------|-----|
| Detect AI Slop | Orphan detection, reverse graph |
| Enforce Single Source of Truth | Database/API tracking |
| Improve Code Quality | Hot file detection |
| Reduce Bugs | Broken import detection |
| Safe AI Review | Sandbox mode |

### Full Roadmap

- **v0.5.0** (Q1-Q2 2026): Code intelligence & sandbox mode
- **v0.6.0**: MCP server integration for tool-agnostic verification
- **v1.0.0**: Production-ready release with enterprise features

### About DECA

DECA (Double-Entry Coding Architecture) applies accounting principles to AI-assisted development. Every code change is a transaction that must be audited and reconciled against a ledger of declared dependencies. The AI is not the source of truth—the manifests are.

---

**Links:**
- GitHub: https://github.com/aleaguilar/accounting-based-coding
- Documentation: See DECA_TECHNICAL_REPORT_v040.md

**Contact:** Alejandro Aguilar
