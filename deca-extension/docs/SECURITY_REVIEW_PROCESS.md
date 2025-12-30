# Security Review Process

This document outlines the security review process for code changes.

---

## Overview

All code changes should go through a security review process:

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  Developer  │ -> │ DECA Audit  │ -> │   Review    │ -> │   Merge     │
│   Commit    │    │   (Auto)    │    │   (Human)   │    │             │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

---

## Automated Security Checks

### Pre-Commit Hook

Automatically runs on every commit:

```bash
#!/bin/bash
# .git/hooks/pre-commit

# Run DECA audit for critical issues
deca audit --severity critical --quiet

if [ $? -ne 0 ]; then
    echo "❌ Security check failed. Fix critical issues before committing."
    echo "Run 'deca audit' for details."
    exit 1
fi
```

### CI/CD Pipeline

On every PR:

1. **Security Regression Tests** - Verify no regressions
2. **DECA Audit** - Scan for vulnerabilities
3. **Dependency Audit** - Check npm packages
4. **Risk Score** - Calculate and report

```yaml
# Automatic checks in CI
- Security regression tests must pass
- No new critical vulnerabilities
- Risk score must not increase
```

---

## Human Review Requirements

### Mandatory Security Review

Required for changes to:

| Area | Reviewer Required |
|------|-------------------|
| Authentication/Authorization | Security Team |
| Payment Processing | Security + Finance |
| User Data Handling | Security + Legal |
| API Endpoints | Security |
| Database Queries | Security |
| File Operations | Security |
| External Integrations | Security |

### Review Checklist

#### For Reviewer:

- [ ] **Input Validation**: All user input validated/sanitized?
- [ ] **Output Encoding**: HTML/SQL/Command properly escaped?
- [ ] **Authentication**: Proper auth checks on protected routes?
- [ ] **Authorization**: Access control correctly implemented?
- [ ] **Data Exposure**: No sensitive data in logs/responses?
- [ ] **Dependencies**: New dependencies vetted?
- [ ] **Secrets**: No hardcoded credentials?
- [ ] **Error Handling**: Errors don't expose internals?

#### For Author:

- [ ] DECA audit passes with no critical findings
- [ ] Security tests added for new features
- [ ] Sensitive data handling documented
- [ ] Breaking changes noted

---

## Risk-Based Review

### High Risk Changes

**Require 2 reviewers** (including security):

- New authentication mechanisms
- Payment/billing code
- Admin/privileged operations
- Data export features
- Third-party integrations
- Infrastructure changes

### Medium Risk Changes

**Require 1 security-aware reviewer**:

- New API endpoints
- Database schema changes
- User-facing forms
- File upload handling
- Session management

### Low Risk Changes

**Standard code review**:

- UI/UX changes
- Documentation
- Tests
- Refactoring (no logic changes)

---

## Security Review Questions

When reviewing, ask:

### Data Flow
1. Where does user input enter?
2. How is it processed?
3. Where is it stored/output?
4. Who can access it?

### Trust Boundaries
1. What's trusted vs untrusted?
2. Are boundaries clearly defined?
3. Is validation at every boundary?

### Failure Modes
1. What if this fails?
2. What if input is malicious?
3. What if a dependency fails?

---

## Escalation Process

### Finding a Vulnerability

```
1. Stop the PR (do not merge)
2. Document the issue privately
3. Notify security team
4. Assess severity and impact
5. Create fix plan
6. Implement and verify fix
7. Update security tests
```

### Severity Assessment

| Level | Impact | Response Time |
|-------|--------|---------------|
| Critical | Data breach, RCE | < 4 hours |
| High | Auth bypass, injection | < 24 hours |
| Medium | XSS, info disclosure | < 1 week |
| Low | Best practice | Next sprint |

---

## Security Review Metrics

Track these metrics:

| Metric | Target |
|--------|--------|
| PRs with security review | 100% (for required areas) |
| Critical findings in review | < 1% |
| Time to fix critical | < 4 hours |
| Security test coverage | > 80% |
| DECA audit pass rate | > 95% |

---

## Training Requirements

### All Developers
- Complete secure coding training annually
- Review SECURITY_BEST_PRACTICES.md
- Understand DECA audit rules

### Security Reviewers
- Additional security training
- Familiarity with OWASP Top 10
- Practice threat modeling

---

## Tools and Resources

### Automated Tools
- **DECA Audit** - Static analysis
- **npm audit** - Dependency scanning
- **GitHub Dependabot** - Automated updates

### Documentation
- [SECURITY_BEST_PRACTICES.md](./SECURITY_BEST_PRACTICES.md)
- [AUDIT_RULES.md](./AUDIT_RULES.md)
- [SECURITY_TESTING.md](./SECURITY_TESTING.md)

### External Resources
- [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/)
- [CWE Top 25](https://cwe.mitre.org/top25/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)

---

## Exception Process

To bypass a security check:

1. Document the reason
2. Get security team approval
3. Add to `deca.config.json` with comment
4. Set remediation deadline
5. Create tracking issue

```json
// deca.config.json
{
  "audit": {
    "rules": {
      "disabled": ["MOD-006"],
      "exceptions": [
        {
          "rule": "SQL-001",
          "file": "legacy/old-code.ts",
          "reason": "Legacy code, scheduled for refactor Q2",
          "approvedBy": "security-team",
          "expires": "2025-06-30"
        }
      ]
    }
  }
}
```

