# DECA Security Testing Guide

## Overview

DECA includes a comprehensive security testing suite to:
1. Prevent regression of fixed vulnerabilities
2. Detect common security issues in audited codebases
3. Integrate with CI/CD pipelines

## Running Security Tests

### Locally

```bash
# Run security regression tests
cd deca-extension
npm test -- --testPathPattern="security-regression"

# Run full security audit on current project
npx ts-node src/cli.ts audit

# Run audit with JSON output for CI
npx ts-node src/cli.ts audit --format json --output report.json
```

### In CI/CD

The `.github/workflows/security-audit.yml` workflow runs automatically on:
- Push to `main` or `develop`
- All pull requests to `main` or `develop`
- Manual trigger via GitHub Actions

## Security Test Categories

### 1. Regression Tests (`security-regression.test.ts`)

Verifies that previously fixed vulnerabilities remain fixed:

| Test | Checks For |
|------|------------|
| Command Injection | No `execSync` with template literals |
| Git Command Safety | `spawnSync` with array arguments |
| Eval Prevention | No `eval()` in production code |
| Function Constructor | No `new Function()` in production |
| XSS Prevention | `escapeHtml` with `innerHTML` |

### 2. Audit Rule Tests

Validates that audit rules properly detect:

| Pattern | Rule |
|---------|------|
| SQL Injection | `sql/string-concat`, `sql/template-literal` |
| Command Injection | `OWASP-A03-002` |
| CORS Wildcard | `SEC-HDR-002` |
| Hardcoded Credentials | `DB-SEC-001` |

### 3. Risk Scoring Tests

Ensures risk scores are calculated correctly:
- Critical issues → High risk score
- Clean code → LOW risk level

## Adding New Security Tests

### Adding a Regression Test

```typescript
// In security-regression.test.ts
test('new vulnerability pattern is detected', async () => {
  const vulnerableCode = `
    // Code that represents the vulnerability
  `;
  
  const tempDir = fs.mkdtempSync(path.join(__dirname, 'temp-'));
  const testFile = path.join(tempDir, 'vulnerable.ts');
  fs.writeFileSync(testFile, vulnerableCode);
  
  try {
    const audit = new DecaAudit(tempDir);
    const report = await audit.run();
    
    const findings = report.findings.filter(f => 
      f.rule.includes('your-rule-pattern')
    );
    
    expect(findings.length).toBeGreaterThan(0);
  } finally {
    fs.rmSync(tempDir, { recursive: true });
  }
});
```

### Adding a New Audit Rule

1. Create or update a rule file in `src/audit/rules/`
2. Add tests for the new rule
3. Update `rules/index.ts` to export the rule

## CI/CD Integration

### GitHub Actions

The security workflow:
1. Runs security regression tests
2. Executes DECA audit
3. Uploads audit report as artifact
4. **Fails the build** if critical vulnerabilities found

### Exit Codes

| Code | Meaning |
|------|---------|
| 0 | No critical issues |
| 1 | Critical or high issues found |
| 2 | Audit failed to run |

### Using in Pre-commit Hooks

```bash
# In .git/hooks/pre-commit
npx ts-node deca-extension/src/cli.ts audit --severity critical
if [ $? -ne 0 ]; then
  echo "Security audit failed. Fix critical issues before committing."
  exit 1
fi
```

## Interpreting Results

### Risk Levels

| Level | Score Range | Action |
|-------|-------------|--------|
| LOW | 0-10 | ✅ Safe to deploy |
| MEDIUM | 11-30 | ⚠️ Review before deploy |
| HIGH | 31-60 | 🔴 Fix before deploy |
| CRITICAL | 61+ | 🚨 Block deployment |

### Severity Weights

| Severity | Weight | Examples |
|----------|--------|----------|
| Critical | 10 | SQL injection, command injection |
| Warning | 3 | Missing SSL, XSS potential |
| Info | 1 | Code style, suggestions |

## Customizing Security Checks

### Enabling/Disabling Rules

In `deca.config.json`:
```json
{
  "audit": {
    "include": ["**/*.ts"],
    "exclude": ["**/vendor/**"],
    "rules": {
      "disabled": ["MOD-006"]
    }
  }
}
```

### Adjusting Severity Thresholds

```bash
# Only fail on critical
deca audit --severity critical

# Fail on warning or above
deca audit --severity warning
```

## Security Best Practices

### For DECA Development

1. **Never use `execSync` with template literals**
   ```typescript
   // ❌ Bad
   execSync(`git ${command}`);
   
   // ✅ Good
   spawnSync('git', [command]);
   ```

2. **Always escape user input in HTML**
   ```typescript
   // ❌ Bad
   element.innerHTML = userInput;
   
   // ✅ Good
   element.innerHTML = escapeHtml(userInput);
   ```

3. **Use environment variables for secrets**
   ```typescript
   // ❌ Bad
   const password = 'secret123';
   
   // ✅ Good
   const password = process.env.DB_PASSWORD;
   ```

### For Audited Codebases

1. Run `deca audit` before merging PRs
2. Set up CI to block on critical findings
3. Review medium/warning findings regularly
4. Keep dependencies updated

