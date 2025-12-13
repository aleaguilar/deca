# DECA v0.4.0 Quick Reference

## Installation
```bash
cursor --install-extension deca-0.4.0.vsix
```

## Commands (Cmd+Shift+P)
- **DECA: Install** - Initialize DECA in project
- **DECA: Start AI Session** - Begin tracked session
- **DECA: Reconcile** - Verify manifest ↔ code
- **DECA: Verify** - Check architectural violations
- **DECA: End Session** - Finalize with boundary report
- **DECA: Re-scan Baseline** - Regenerate baseline

## Configuration (deca.config.json)
```json
{
  "sourceRoots": ["src"],
  "securityLevel": "standard",    // legacy | standard | strict
  "importExtraction": "ast",      // regex | ast
  "requireFullCoverage": true
}
```

## Security Levels

| Level | Baseline | Uncovered | Dangerous |
|-------|----------|-----------|-----------|
| legacy | ❌ | ❌ | ❌ |
| standard | ✅ Error | ⚠️ Warn | ⚠️ Warn |
| strict | ✅ Error | ✅ Error | ✅ Error |

## Files (What to Commit)
- ✅ `DECA_BASELINE.json` - Truth ledger
- ✅ `.deca_baseline.sha256` - Integrity hash
- ✅ `**/CONTEXT.yaml` - Manifests
- ✅ `AGENT.md` - AI instructions
- ❌ `.deca_audit.log` - Gitignore (forensics)
- ❌ `.deca_session.json` - Gitignore (temp)

## New in v0.4.0
- 🔐 Baseline integrity protection (HMAC signatures)
- 🌳 AST-based import extraction (TypeScript API)
- ⚠️ Dangerous pattern detection (eval, dynamic imports)
- 📊 Append-only audit logging
- 🔄 CI/CD enforcement templates

## Tests: 111 passing (32 new security tests)

## Key Metrics
| Metric | v0.3.0 | v0.4.0 |
|--------|--------|--------|
| Detection rate | 70% | 95% |
| Baseline tampering | 0% | 99% |
| Uncovered files | 0% | 100% |

---
*December 2025 - Security Hardening Release*
