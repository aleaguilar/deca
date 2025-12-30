# DECA Audit Rules Reference

Complete reference of all security and quality rules in DECA.

---

## Rule Categories

| Category | Description | Count |
|----------|-------------|-------|
| `security` | Security vulnerabilities | 25+ |
| `maintainability` | Code quality | 7 |
| `quality` | Best practices | - |
| `performance` | Performance issues | - |

---

## Security Rules

### SQL Injection (`SQL-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `SQL-001` | `sql/string-concat` | critical | SQL query built with string concatenation |
| `SQL-002` | `sql/template-literal` | critical | SQL query built with template literals |
| `SQL-003` | `sql/dynamic-table` | critical | Dynamic table name in query |
| `SQL-004` | `sql/raw-query` | warning | Raw SQL query detected |
| `SQL-005` | `sql/order-by-injection` | critical | Dynamic ORDER BY clause |

### OWASP Patterns (`OWASP-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `OWASP-A03-001` | `owasp/xss-innerhtml` | critical | XSS via innerHTML/dangerouslySetInnerHTML |
| `OWASP-A03-002` | `owasp/command-injection` | critical | Command injection via exec/spawn |
| `OWASP-A03-003` | `owasp/eval-usage` | critical | eval() or Function constructor usage |
| `OWASP-A02-001` | `owasp/weak-hash` | warning | MD5/SHA1 for passwords |

### Enhanced Security (`SEC-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `SEC-010` | `security/exec-template` | critical | execSync with template literal |
| `SEC-020` | `security/path-traversal` | critical | Path traversal vulnerability |
| `SEC-030` | `security/insecure-random` | warning | Math.random for security |
| `SEC-040` | `security/hardcoded-secret` | critical | Hardcoded API keys/secrets |
| `SEC-050` | `security/sensitive-logging` | warning | Logging sensitive data |
| `SEC-060` | `security/redos` | critical | ReDoS vulnerable regex |

### Security Headers (`SEC-HDR-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `SEC-HDR-001` | `security/missing-helmet` | warning | Express without helmet.js |
| `SEC-HDR-002` | `security/cors-wildcard` | critical | CORS origin: '*' |
| `SEC-HDR-003` | `security/missing-csp` | warning | No Content-Security-Policy |
| `SEC-HDR-004` | `security/insecure-cookies` | warning | Cookies without secure flags |
| `SEC-HDR-005` | `security/clickjacking` | warning | No X-Frame-Options |
| `SEC-HDR-006` | `security/no-rate-limit` | info | API without rate limiting |
| `SEC-HDR-007` | `security/server-info` | info | X-Powered-By exposed |

### Database Security (`DB-SEC-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `DB-SEC-001` | `database/hardcoded-creds` | critical | Hardcoded database password |
| `DB-SEC-002` | `database/missing-ssl` | warning | ssl: false |
| `DB-SEC-003` | `database/credentials-logged` | critical | Password in console.log |
| `DB-SEC-004` | `database/no-pool` | info | No connection pooling |
| `DB-SEC-005` | `database/exposed-errors` | warning | res.json(err) |
| `DB-SEC-006` | `database/env-not-ignored` | critical | .env not in .gitignore |
| `DB-SEC-007` | `database/supabase-rls` | warning | Supabase without RLS warning |
| `DB-SEC-008` | `database/prisma-raw` | warning | Prisma $queryRaw interpolation |

---

## Code Quality Rules

### Modularization (`MOD-*`)

| Rule ID | Name | Severity | Description |
|---------|------|----------|-------------|
| `MOD-001` | `modularization/large-file` | warning | File >500 lines (TS) or >300 (JS) |
| `MOD-002` | `modularization/large-function` | warning | Function >50 lines |
| `MOD-003` | `modularization/too-many-imports` | info | >15 imports in file |
| `MOD-004` | `modularization/deep-nesting` | warning | Nesting depth >4 |
| `MOD-005` | `modularization/no-default-export` | info | Missing default export |
| `MOD-006` | `modularization/magic-numbers` | info | Hardcoded numeric literals |
| `MOD-007` | `modularization/todo-fixme` | info | TODO/FIXME comment found |

---

## Severity Levels

| Severity | Weight | Description | CI Impact |
|----------|--------|-------------|-----------|
| `critical` | 10 | Security vulnerability | ❌ Blocks build |
| `warning` | 3 | Should be fixed | ⚠️ Warning |
| `info` | 1 | Suggestion | ℹ️ Informational |

---

## Risk Score Calculation

```
Risk Score = Σ (severity_weight × count)
```

| Risk Level | Score Range | Recommendation |
|------------|-------------|----------------|
| LOW | 0-10 | ✅ Safe to deploy |
| MEDIUM | 11-30 | ⚠️ Review findings |
| HIGH | 31-60 | 🔴 Fix before deploy |
| CRITICAL | 61+ | 🚨 Block deployment |

---

## Filtering Rules

### By Severity
```bash
deca audit --severity critical  # Only critical
deca audit --severity warning   # Warning and above
```

### By Category
```bash
deca audit --category security
deca audit --category maintainability
```

### Exclude Rules
In `deca.config.json`:
```json
{
  "audit": {
    "exclude": ["**/vendor/**"],
    "rules": {
      "disabled": ["MOD-006", "MOD-007"]
    }
  }
}
```

---

## Custom Rules

### Adding a Custom Rule

```typescript
// In a custom rules file
import { AuditRule } from '../types';

export const customRules: AuditRule[] = [
  {
    id: 'CUSTOM-001',
    name: 'custom/my-rule',
    severity: 'warning',
    category: 'security',
    description: 'Description of what this detects',
    include: ['**/*.ts'],
    exclude: ['**/*.test.ts'],
    patterns: [
      {
        pattern: /vulnerablePattern/gi,
        message: 'Found vulnerable pattern',
        fix: {
          description: 'How to fix',
          suggestion: '// Fixed code example'
        }
      }
    ]
  }
];
```

### Rule with Custom Detector

```typescript
{
  id: 'CUSTOM-002',
  name: 'custom/complex-check',
  severity: 'critical',
  category: 'security',
  description: 'Complex security check',
  include: ['**/*.ts'],
  detector: (content, filePath) => {
    const findings = [];
    // Custom detection logic
    if (/* vulnerability found */) {
      findings.push({
        file: filePath,
        line: lineNumber,
        message: 'Issue description',
        fix: { description: '...', suggestion: '...' }
      });
    }
    return findings;
  }
}
```

---

## Rule Development Guidelines

1. **Unique ID**: Use prefix for category (`SQL-`, `SEC-`, etc.)
2. **Clear Name**: `category/descriptive-name`
3. **Accurate Severity**: Don't overuse `critical`
4. **Actionable Fix**: Always include fix suggestion
5. **Low False Positives**: Test against real codebases
6. **Proper Exclusions**: Exclude test files, vendor code

