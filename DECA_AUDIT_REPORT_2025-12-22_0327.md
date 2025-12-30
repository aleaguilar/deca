# DECA Audit Report

**Generated:** 2025-12-22T03:27:56.139Z
**Workspace:** `/Users/alejandroaaguilarp/Library/Mobile Documents/com~apple~CloudDocs/Projects/accounting-based-coding`
**Duration:** 235ms

## Summary

| Severity | Count |
|----------|-------|
| 🔴 Critical | 47 |
| 🟡 Warning | 260 |
| 🔵 Info | 73 |
| **Total** | **380** |

- Files scanned: 63
- Rules applied: 24

## Findings

### 🔴 Critical (47)

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/__tests__/installation-scenarios.test.ts:56`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.196Z

**Code:**
```
execSync(`git commit -m "${message}"`, { cwd: testDir, stdio: 'pipe' });
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:41`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
execSync(`git commit -m "${message}" --allow-empty`, { cwd: testDir, stdio: 'ignore' });
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/__tests__/security.test.ts:175`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
test('detects eval() usage', () => {
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/__tests__/security.test.ts:177`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
fs.writeFileSync(filePath, `const result = eval('1 + 1');`);
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/__tests__/security.test.ts:181`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
expect(warnings[0]).toContain('eval()');
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: Function constructor is similar to eval()

- **File:** `deca-extension/src/__tests__/security.test.ts:184`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
test('detects new Function()', () => {
```

**Fix:**
Avoid dynamic code generation from strings

```
Use predefined functions or a sandboxed interpreter
```

---

#### OWASP-A03-003: Function constructor is similar to eval()

- **File:** `deca-extension/src/__tests__/security.test.ts:186`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
fs.writeFileSync(filePath, `const fn = new Function('a', 'return a * 2');`);
```

**Fix:**
Avoid dynamic code generation from strings

```
Use predefined functions or a sandboxed interpreter
```

---

#### OWASP-A02-001: Weak hash algorithm (MD5/SHA1) - use SHA-256 or better

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:33`
- **Rule:** `crypto/weak-hash`
- **Timestamp:** 2025-12-22T03:27:56.216Z

**Code:**
```
crypto.createHash('md5');
```

**Fix:**
Replace with SHA-256 or SHA-512

```
// Instead of:
crypto.createHash('md5');

// Use:
crypto.createHash('sha256');
```

---

#### OWASP-A03-001: dangerouslySetInnerHTML can lead to XSS

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:292`
- **Rule:** `injection/dangerous-html`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />`
```

**Fix:**
Sanitize HTML with DOMPurify or avoid raw HTML

```
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />
```

---

#### OWASP-A03-001: Direct innerHTML assignment may cause XSS

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:300`
- **Rule:** `injection/dangerous-html`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
suggestion: 'element.textContent = userInput; // Safe\n// Or sanitize: element.innerHTML = DOMPurify
```

**Fix:**
Use textContent or sanitize with DOMPurify

```
element.textContent = userInput; // Safe
// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:340`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
description: 'eval() or Function() constructor usage detected',
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:345`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
message: 'eval() is dangerous - can execute arbitrary code',
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:353`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
message: 'Function constructor is similar to eval()',
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### SQL-002: SQL statement in template literal with interpolation

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:61`
- **Rule:** `sql-injection/template-literal`
- **Timestamp:** 2025-12-22T03:27:56.219Z

**Code:**
```
db.query(\`SELECT * FROM users WHERE id = \${userId}\`);
```

**Fix:**
Replace with parameterized query

```
Use $1, $2, ? placeholders and pass values as array
```

---

#### SQL-002: SQL statement in template literal with interpolation

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:93`
- **Rule:** `sql-injection/template-literal`
- **Timestamp:** 2025-12-22T03:27:56.219Z

**Code:**
```
prisma.$queryRaw\`SELECT * FROM users WHERE id = \${Prisma.sql\`\${userId}\`}\`
```

**Fix:**
Replace with parameterized query

```
Use $1, $2, ? placeholders and pass values as array
```

---

#### SQL-002: SQL statement in template literal with interpolation

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:96`
- **Rule:** `sql-injection/template-literal`
- **Timestamp:** 2025-12-22T03:27:56.219Z

**Code:**
```
prisma.$queryRaw(Prisma.sql\`SELECT * FROM users WHERE id = \${userId}\`)`
```

**Fix:**
Replace with parameterized query

```
Use $1, $2, ? placeholders and pass values as array
```

---

#### SQL-002: SQL statement in template literal with interpolation

- **File:** `deca-extension/src/cli.ts:350`
- **Rule:** `sql-injection/template-literal`
- **Timestamp:** 2025-12-22T03:27:56.225Z

**Code:**
```
logError(`Update failed: ${err.message}`);
```

**Fix:**
Replace with parameterized query

```
Use $1, $2, ? placeholders and pass values as array
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/cli.ts:158`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.231Z

**Code:**
```
execSync(`npm install -D ${packages}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/cli.ts:688`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.231Z

**Code:**
```
execSync(`npx create-react-app ${projectName} --template typescript`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/cli.ts:694`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.231Z

**Code:**
```
execSync(`npx create-next-app ${projectName} --typescript --tailwind --app`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/cli.ts:912`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.231Z

**Code:**
```
execSync(`npm install -D ${packages}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3413`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git worktree add "${sandboxPath}" -b ${branchName}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3555`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git merge ${sandboxSession.branch}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3561`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git worktree remove "${sandboxPath}"`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3567`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git branch -D ${sandboxSession.branch}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3625`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git worktree remove "${sandboxPath}" --force`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/DecaEngine.ts:3631`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
execSync(`git branch -D ${sandboxSession.branch}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/DecaEngine.ts:1258`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
// eval() usage
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: eval() is dangerous - can execute arbitrary code

- **File:** `deca-extension/src/DecaEngine.ts:1260`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.169Z

**Code:**
```
warnings.push(`eval() usage detected - may bypass import checks`);
```

**Fix:**
Use safer alternatives like JSON.parse()

```
For JSON: JSON.parse(str)
For math: Use a math expression parser library
```

---

#### OWASP-A03-003: Function constructor is similar to eval()

- **File:** `deca-extension/src/DecaEngine.ts:1263`
- **Rule:** `injection/eval-usage`
- **Timestamp:** 2025-12-22T03:27:56.170Z

**Code:**
```
// new Function()
```

**Fix:**
Avoid dynamic code generation from strings

```
Use predefined functions or a sandboxed interpreter
```

---

#### OWASP-A03-001: Direct innerHTML assignment may cause XSS

- **File:** `deca-extension/src/extension.ts:583`
- **Rule:** `injection/dangerous-html`
- **Timestamp:** 2025-12-22T03:27:56.237Z

**Code:**
```
document.getElementById('mermaid-diagram').innerHTML = svg;
```

**Fix:**
Use textContent or sanitize with DOMPurify

```
element.textContent = userInput; // Safe
// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/ToolIntegration.ts:95`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.179Z

**Code:**
```
execSync(`npx ${tool} --version`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-extension/src/ToolIntegration.ts:545`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.179Z

**Code:**
```
execSync(`npm install -D ${packages}`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-init.ts:1543`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.254Z

**Code:**
```
const output = execSync(`npx madge --circular --json --extensions ts,tsx ${srcDir} 2>/dev/null`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `deca-init.ts:1555`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.254Z

**Code:**
```
const output = execSync(`npx madge --orphans --extensions ts,tsx ${srcDir} 2>/dev/null`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `scripts/deca-bootstrap.ts:123`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Code:**
```
execSync(`which ${tool} || npx ${tool} --version`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `scripts/deca-reconcile-full.ts:124`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.265Z

**Code:**
```
const output = execSync(`npx madge --circular --json --extensions ts,tsx "${srcDir}" 2>/dev/null`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `scripts/deca-reconcile-full.ts:280`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.265Z

**Code:**
```
execSync(`npx ts-node scripts/deca-reconcile.ts --src "${srcDir}"`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-001: Direct innerHTML assignment may cause XSS

- **File:** `scripts/deca-workflows.ts:860`
- **Rule:** `injection/dangerous-html`
- **Timestamp:** 2025-12-22T03:27:56.275Z

**Code:**
```
document.getElementById('mermaid-diagram').innerHTML = svg;
```

**Fix:**
Use textContent or sanitize with DOMPurify

```
element.textContent = userInput; // Safe
// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);
```

---

#### OWASP-A03-001: Direct innerHTML assignment may cause XSS

- **File:** `scripts/deca-workflows.ts:902`
- **Rule:** `injection/dangerous-html`
- **Timestamp:** 2025-12-22T03:27:56.275Z

**Code:**
```
document.getElementById('node-details').innerHTML = html;
```

**Fix:**
Use textContent or sanitize with DOMPurify

```
element.textContent = userInput; // Safe
// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `scripts/generate-ledger.ts:219`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
const output = execSync(`npx madge --circular --json --extensions ts,tsx "${srcDir}" 2>/dev/null`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### OWASP-A03-002: Command execution with user input - injection risk

- **File:** `scripts/generate-ledger.ts:258`
- **Rule:** `injection/command-execution`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
const output = execSync(`npx madge --orphans --extensions ts,tsx "${srcDir}" 2>/dev/null`, {
```

**Fix:**
Use array arguments instead of shell string

```
// Instead of:
execSync(`ls ${userInput}`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });
```

---

#### SQL-004: Dynamic table name in SQL - cannot be parameterized

- **File:** `src/validator.ts:216`
- **Rule:** `sql-injection/dynamic-table`
- **Timestamp:** 2025-12-22T03:27:56.294Z

**Code:**
```
message: `Database table '${table}' is used but not in manifest`,
```

**Fix:**
Whitelist allowed table names

```
// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}
```

---

#### SQL-004: Dynamic table name in SQL - cannot be parameterized

- **File:** `src/validator.ts:264`
- **Rule:** `sql-injection/dynamic-table`
- **Timestamp:** 2025-12-22T03:27:56.294Z

**Code:**
```
message: `Database table '${table}' in manifest may no longer be used`
```

**Fix:**
Whitelist allowed table names

```
// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}
```

---

#### SQL-004: Dynamic table name in SQL - cannot be parameterized

- **File:** `src/verify-ai-work.ts:163`
- **Rule:** `sql-injection/dynamic-table`
- **Timestamp:** 2025-12-22T03:27:56.305Z

**Code:**
```
violations.push(`${file}: imports from '${forbidden.pattern}' - ${forbidden.reason}`);
```

**Fix:**
Whitelist allowed table names

```
// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}
```

---

#### SQL-004: Dynamic table name in SQL - cannot be parameterized

- **File:** `src/verify-ai-work.ts:240`
- **Rule:** `sql-injection/dynamic-table`
- **Timestamp:** 2025-12-22T03:27:56.305Z

**Code:**
```
discrepancies.push(`NEW: Database table '${table}' used but not in manifest`);
```

**Fix:**
Whitelist allowed table names

```
// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}
```

---

#### SQL-004: Dynamic table name in SQL - cannot be parameterized

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:643`
- **Rule:** `sql-injection/dynamic-table`
- **Timestamp:** 2025-12-22T03:27:56.360Z

**Code:**
```
description: `Table "${table}" is queried directly from ${files.length} files`,
```

**Fix:**
Whitelist allowed table names

```
// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}
```

---

### 🟡 Warning (260)

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/database-tracking.test.ts:126`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.189Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/database-tracking.test.ts:133`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.189Z

**Code:**
```
return supabase.from('users').select('*');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/database-tracking.test.ts:147`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.189Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/database-tracking.test.ts:165`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.189Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/database-tracking.test.ts:191`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.189Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:81`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:131`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:150`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:163`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:185`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/enhanced-reconcile.test.ts:86`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.191Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/enhanced-reconcile.test.ts:120`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.191Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/enhanced-reconcile.test.ts:175`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.191Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/enhanced-reconcile.test.ts:216`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.191Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/enhanced-reconcile.test.ts:251`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.191Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/external-api-tracking.test.ts:107`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.193Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/external-api-tracking.test.ts:117`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.193Z

**Code:**
```
return fetch('https://api.stripe.com/v1/charges');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/external-api-tracking.test.ts:143`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.193Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/external-api-tracking.test.ts:172`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.193Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/external-api-tracking.test.ts:214`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.193Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/hot-files.test.ts:37`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.194Z

**Code:**
```
path.join(testDir, `src/file${i}.ts`),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/hot-files.test.ts:55`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.194Z

**Code:**
```
path.join(testDir, `src/file${i}.ts`),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/hot-files.test.ts:69`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.194Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/hot-files.test.ts:138`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.194Z

**Code:**
```
path.join(testDir, `src/file${i}.ts`),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/hot-files.test.ts:180`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.194Z

**Code:**
```
path.join(testDir, `src/file${i}.ts`),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/integration.test.ts:29`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.199Z

**Code:**
```
sourceRoots: ['modules'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/multifile-manifest.test.ts:56`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.201Z

**Code:**
```
path: 'src/features/auth',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/multifile-manifest.test.ts:91`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.201Z

**Code:**
```
path: 'src/auth/',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/multifile-manifest.test.ts:114`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.201Z

**Code:**
```
path: 'src/auth/',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/multifile-manifest.test.ts:608`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.201Z

**Code:**
```
featureCoverage = coverage;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/orphan-detection.test.ts:76`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.202Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/orphan-detection.test.ts:100`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.202Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/orphan-detection.test.ts:160`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.202Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/orphan-detection.test.ts:185`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.202Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/orphan-detection.test.ts:216`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.202Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/reverse-dependency.test.ts:245`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.204Z

**Code:**
```
path.join(testDir, `src/file${i}.ts`),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:58`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:84`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:108`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:127`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/sandbox-mode.test.ts:157`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.205Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/security.test.ts:247`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/security.test.ts:281`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/security.test.ts:423`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/security.test.ts:442`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.207Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/stale-manifests.test.ts:146`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.208Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/__tests__/stale-manifests.test.ts:181`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.208Z

**Code:**
```
sourceRoots: ['src'],
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'generateMarkdownReport' has 97 lines (max: 50)

- **File:** `deca-extension/src/audit/AuditReport.ts:43`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.211Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateConsoleOutput' has 56 lines (max: 50)

- **File:** `deca-extension/src/audit/AuditReport.ts:152`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.211Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/AuditReport.ts:114`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.211Z

**Code:**
```
lines.push('');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'for' has 57 lines (max: 50)

- **File:** `deca-extension/src/audit/DecaAudit.ts:83`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.212Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/DecaAudit.ts:90`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.212Z

**Code:**
```
continue;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/DecaAudit.ts:95`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.212Z

**Code:**
```
for (const patternDef of rule.patterns) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/DecaAudit.ts:122`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.212Z

**Code:**
```
try {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/DecaAudit.ts:301`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.212Z

**Code:**
```
continue;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/modularization.ts:30`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
file: filePath,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/modularization.ts:40`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
}
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/modularization.ts:67`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
const match = line.match(functionPattern);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/modularization.ts:75`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
currentFunction.braceCount += (line.match(/\{/g) || []).leng...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/modularization.ts:112`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
file: filePath,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### OWASP-A09-001: Sensitive data may be logged

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:240`
- **Rule:** `logging/sensitive-data`
- **Timestamp:** 2025-12-22T03:27:56.217Z

**Code:**
```
console.log('User login:', { email: user.email, password: '***' });`
```

**Fix:**
Remove sensitive data from logs or mask it

```
// Mask sensitive data:
console.log('User login:', { email: user.email, password: '***' });
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:31`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Replace with SHA-256 or SHA-512',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:43`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Use SHA-256 or bcrypt/argon2 for passwords',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:61`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Replace with AES-256-GCM',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:81`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Move secrets to environment variables',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:93`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Remove from code and use environment variables...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### SQL-003: Raw SQL method detected - verify parameterization

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:87`
- **Rule:** `sql-injection/raw-query`
- **Timestamp:** 2025-12-22T03:27:56.219Z

**Code:**
```
// .raw() or $queryRaw methods
```

**Fix:**
Ensure raw queries use parameterization

```
// For Prisma:
prisma.$queryRaw`SELECT * FROM users WHERE id = ${Prisma.sql`${userId}`}`

// Or use tagged template:
prisma.$queryRaw(Prisma.sql`SELECT * FROM users WHERE id = ${userId}`)
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:26`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.220Z

**Code:**
```
description: 'Use parameterized queries instead of string co...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:40`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.220Z

**Code:**
```
description: 'Use parameterized queries',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:59`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.220Z

**Code:**
```
description: 'Use parameterized queries instead of template ...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:72`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.220Z

**Code:**
```
description: 'Replace with parameterized query',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/sql-injection.ts:91`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.220Z

**Code:**
```
description: 'Ensure raw queries use parameterization',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 1390 lines (recommended max: 500)

- **File:** `deca-extension/src/cli.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Code:**
```
// 1390 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'printHelp' has 77 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:59`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runInit' has 82 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:138`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateCIWorkflow' has 63 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:223`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runUpdate' has 57 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:300`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runUninstall' has 62 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:359`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runNew' has 119 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:667`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'installGitHooks' has 69 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:792`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runToolsCheck' has 55 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:883`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runFullAnalysis' has 84 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:940`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 181 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1203`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.232Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:159`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
cwd: workspacePath,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:249`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
fetch-depth: 0  # Full history for git operations
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:254`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
node-version: '20'
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:273`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:280`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 4494 lines (recommended max: 500)

- **File:** `deca-extension/src/DecaEngine.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.171Z

**Code:**
```
// 4494 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'for' has 61 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:607`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.173Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 65 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:1618`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.173Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 60 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:2269`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.173Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 107 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:2758`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.173Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 269 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:3778`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.173Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 6 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:104`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.175Z

**Code:**
```
enabled: user.databaseTracking.enabled ?? defaults.databaseT...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:257`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.175Z

**Code:**
```
if (!importedBy.has(resolved)) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:317`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.175Z

**Code:**
```
continue;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:323`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.175Z

**Code:**
```
// Build list of attempted resolutions for debugging
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:405`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.175Z

**Code:**
```
if (match[1]) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 590 lines (recommended max: 500)

- **File:** `deca-extension/src/extension.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
// 590 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'activate' has 305 lines (max: 50)

- **File:** `deca-extension/src/extension.ts:236`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:42`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
vscode.commands.executeCommand('deca.install');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:45`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
vscode.commands.executeCommand('deca.startSession');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:48`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
vscode.commands.executeCommand('deca.endSession');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:51`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
vscode.commands.executeCommand('deca.reconcile');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:54`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.238Z

**Code:**
```
vscode.commands.executeCommand('deca.verify');
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 553 lines (recommended max: 500)

- **File:** `deca-extension/src/ToolIntegration.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
// 553 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'visit' has 79 lines (max: 50)

- **File:** `deca-extension/src/ToolIntegration.ts:340`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:96`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
cwd: this.workspacePath,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:142`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
return JSON.parse(err.stdout.toString()) as DepCruiserOutput...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:144`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
return null;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:246`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
return JSON.parse(err.stdout.toString()) as KnipOutput;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:248`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
return null;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 867 lines (recommended max: 500)

- **File:** `deca-extension/src/types.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.243Z

**Code:**
```
// 867 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-001: File has 2281 lines (recommended max: 500)

- **File:** `deca-init.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.254Z

**Code:**
```
// 2281 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'extractSourcesOfTruth' has 155 lines (max: 50)

- **File:** `deca-init.ts:122`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'detectArchitecture' has 98 lines (max: 50)

- **File:** `deca-init.ts:494`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateManifestContent' has 310 lines (max: 50)

- **File:** `deca-init.ts:795`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 79 lines (max: 50)

- **File:** `deca-init.ts:1291`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateSessionPrompt' has 170 lines (max: 50)

- **File:** `deca-init.ts:1578`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'if' has 57 lines (max: 50)

- **File:** `deca-init.ts:1968`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 240 lines (max: 50)

- **File:** `deca-init.ts:2034`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-init.ts:285`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Code:**
```
seen.dbTypes.add(t);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-init.ts:376`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Code:**
```
seen.pageDefines.add(route);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-init.ts:542`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Code:**
```
profile.entryPoints.push(path.relative(srcDir, fullPath));
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-init.ts:545`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Code:**
```
profile.entryPoints.push(path.relative(srcDir, fullPath));
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-init.ts:655`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.255Z

**Code:**
```
resolved = tryPath;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 603 lines (recommended max: 500)

- **File:** `deca-uninstall.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Code:**
```
// 603 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'collectFilesToRemove' has 98 lines (max: 50)

- **File:** `deca-uninstall.ts:226`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 172 lines (max: 50)

- **File:** `deca-uninstall.ts:425`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-uninstall.ts:297`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Code:**
```
if (pkg.scripts[script]) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 7 exceeds recommended max of 4

- **File:** `deca-uninstall.ts:318`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Code:**
```
plan.directories.length +
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-uninstall.ts:413`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.259Z

**Code:**
```
fs.rmdirSync(dir);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'analyze' has 82 lines (max: 50)

- **File:** `scripts/analyze-codebase.ts:47`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.260Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 10 exceeds recommended max of 4

- **File:** `scripts/analyze-codebase.ts:168`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.260Z

**Code:**
```
report.summary.ruleViolations > 0;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 10 exceeds recommended max of 4

- **File:** `scripts/analyze-codebase.ts:206`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.260Z

**Code:**
```
report.summary.ruleViolations > 0) ? 1 : 0;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'analyzeFileForConsumedRoutes' has 53 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:126`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'analyzeFileForProvidedRoutes' has 64 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:181`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'aggregateRoutes' has 54 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:307`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 62 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:422`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:145`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Code:**
```
seen.add(key);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:170`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Code:**
```
method,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:217`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Code:**
```
method,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:236`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Code:**
```
method,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:282`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.262Z

**Code:**
```
walkDir(fullPath);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'generateFindingsReport' has 135 lines (max: 50)

- **File:** `scripts/deca-bootstrap.ts:224`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 112 lines (max: 50)

- **File:** `scripts/deca-bootstrap.ts:361`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-bootstrap.ts:173`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Code:**
```
violations.push({
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'main' has 144 lines (max: 50)

- **File:** `scripts/deca-reconcile-full.ts:297`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.266Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile-full.ts:233`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.266Z

**Code:**
```
result.level2Issues.ruleViolations.push(
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 699 lines (recommended max: 500)

- **File:** `scripts/deca-reconcile.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
// 699 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'reconcileModule' has 121 lines (max: 50)

- **File:** `scripts/deca-reconcile.ts:335`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 148 lines (max: 50)

- **File:** `scripts/deca-reconcile.ts:544`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile.ts:230`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
scanDir(fullPath);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile.ts:235`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
routes.add(route);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile.ts:271`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
// Don't count imports within the same module
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile.ts:653`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
fs.writeFileSync(result.manifestPath, fixedContent);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 547 lines (recommended max: 500)

- **File:** `scripts/deca-taskmaster.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Code:**
```
// 547 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'formatPRD' has 86 lines (max: 50)

- **File:** `scripts/deca-taskmaster.ts:319`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 105 lines (max: 50)

- **File:** `scripts/deca-taskmaster.ts:436`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-taskmaster.ts:89`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Code:**
```
path: path.relative(srcDir, dir),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-taskmaster.ts:179`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Code:**
```
if (requestLower.includes(kw)) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-taskmaster.ts:195`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Code:**
```
if (!suggestedModules.includes(moduleName)) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-taskmaster.ts:350`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.271Z

**Code:**
```
lines.push(`     Dependencies: ${ctx.dependencies.internal.j...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 1034 lines (recommended max: 500)

- **File:** `scripts/deca-workflows.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.275Z

**Code:**
```
// 1034 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'parseYaml' has 87 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:131`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'extractContextsFromIndex' has 175 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:269`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'createExternalApiContext' has 143 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:506`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateMermaidDiagram' has 68 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:719`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateHtmlExplorer' has 144 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:789`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 77 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:954`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflows.ts:147`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
const prevIndent = prevLine.search(/\S/);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflows.ts:185`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
obj[key.trim()] = parseValue(value);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflows.ts:187`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
obj[key.trim()] = {};
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflows.ts:206`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
parent[key] = [];
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflows.ts:208`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
parent[key] = {};
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'generateAIRules' has 105 lines (max: 50)

- **File:** `scripts/generate-ai-rules.ts:317`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.278Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 13 exceeds recommended max of 4

- **File:** `scripts/generate-ai-rules.ts:361`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.278Z

**Code:**
```
existingCursorRules.substring(endIdx + decaEndMarker.length)...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 551 lines (recommended max: 500)

- **File:** `scripts/generate-ledger.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
// 551 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'generateCrossModuleRules' has 51 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:157`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'detectViolations' has 71 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:214`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateCodebaseContext' has 76 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:353`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 107 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:435`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/generate-ledger.ts:174`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
from: moduleInLayer.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/generate-ledger.ts:199`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
from: page.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/generate-ledger.ts:228`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
id: generateViolationId('circular', cycle.join(' -> ')),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/generate-ledger.ts:247`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
id: generateViolationId('architectural', `${rule.from}->${fo...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/generate-ledger.ts:271`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
continue;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 555 lines (recommended max: 500)

- **File:** `scripts/verify-deca-compliance.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
// 555 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'checkArchitecturalRules' has 54 lines (max: 50)

- **File:** `scripts/verify-deca-compliance.ts:217`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'checkPatternViolations' has 52 lines (max: 50)

- **File:** `scripts/verify-deca-compliance.ts:273`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 148 lines (max: 50)

- **File:** `scripts/verify-deca-compliance.ts:401`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:196`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
baselinedViolations.push(`[baselined] ${cycleStr}`);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:198`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
newViolations.push(`[NEW] ${cycleStr}`);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:245`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
for (const rule of dep.rules || []) {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:299`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
r.ruleId || r.rule || 'unknown',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:306`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.283Z

**Code:**
```
baselinedViolations.push(`[baselined] ${violation}`);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 563 lines (recommended max: 500)

- **File:** `src/ai-context.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
// 563 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'if' has 53 lines (max: 50)

- **File:** `src/ai-context.ts:509`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:279`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
// Find the type definition for this table
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:295`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
path: 'types/database.extracted.ts',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:328`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
const colMatch = def.match(/(\w+)\s*:\s*(.+)/);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:359`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
/Deno\.serve\s*\(\s*(?:async\s*)?\(\s*(\w+)(?:\s*:\s*[^)]+)?...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:366`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.286Z

**Code:**
```
name: func,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 606 lines (recommended max: 500)

- **File:** `src/analyzer.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
// 606 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/analyzer.ts:133`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
const regex = new RegExp(pattern.replace('*', '.*'));
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/analyzer.ts:214`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
const source = node.source.value as string;
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/analyzer.ts:346`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
name: importedName,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/analyzer.ts:352`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
manifest.components.push(entry);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/analyzer.ts:354`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.289Z

**Code:**
```
manifest.hooks.push(entry);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/manifest-generator.ts:236`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.292Z

**Code:**
```
name: c.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/manifest-generator.ts:241`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.293Z

**Code:**
```
name: h.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/manifest-generator.ts:246`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.293Z

**Code:**
```
name: u.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/manifest-generator.ts:251`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.293Z

**Code:**
```
name: a.name,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/validator.ts:104`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.301Z

**Code:**
```
type: 'circular',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/validator.ts:190`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.301Z

**Code:**
```
type: 'missing_dependency',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/validator.ts:202`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.301Z

**Code:**
```
type: 'missing_dependency',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/validator.ts:214`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.301Z

**Code:**
```
type: 'missing_dependency',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/validator.ts:226`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.301Z

**Code:**
```
type: 'missing_dependency',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/verify-ai-work.ts:124`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
minimatch(file, pattern, { matchBase: true })
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/verify-ai-work.ts:128`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
violations.push(`${file} (READ-ONLY - modification not allow...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/verify-ai-work.ts:130`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
violations.push(`${file} (OUTSIDE SCOPE - not in any allowed...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/verify-ai-work.ts:158`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
`import\\s+.*?from\\s+['"]${forbidden.pattern.replace('*', '...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/verify-ai-work.ts:163`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
violations.push(`${file}: imports from '${forbidden.pattern}...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-001: File has 324 lines (recommended max: 300)

- **File:** `templates/dependency-cruiser.js:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.311Z

**Code:**
```
// 324 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `templates/dependency-cruiser.js:276`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.312Z

**Code:**
```
graph: {
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'main' has 133 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/scripts/generate-fdm.ts:294`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.334Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/scripts/generate-fdm.ts:280`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.334Z

**Code:**
```
existing.push(entry.path);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'runScript' has 74 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/scripts/run-all-fdm.ts:131`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.343Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 78 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/scripts/run-all-fdm.ts:211`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.343Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'validate' has 123 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/scripts/validate-fdm.ts:172`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.346Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'printResult' has 83 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/scripts/validate-fdm.ts:301`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.346Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/scripts/validate-fdm.ts:130`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.346Z

**Code:**
```
walk(fullPath);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/scripts/validate-fdm.ts:134`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.346Z

**Code:**
```
files.push(relativePath.replace(/\\/g, '/'));
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/scripts/validate-fdm.ts:253`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.346Z

**Code:**
```
// Resolve the import path
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/components/DataSourcesIndicator.tsx:17`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.348Z

**Code:**
```
<div className="flex items-center gap-1.5">
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/components/DataSourcesIndicator.tsx:27`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.348Z

**Code:**
```
<div className="flex items-center gap-1.5">
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/components/DataSourcesIndicator.tsx:36`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.348Z

**Code:**
```
{hasLiveData ? (
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'useColumnWidths' has 67 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useColumnWidths.ts:19`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.357Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'useLiveRegistryData' has 54 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useLiveRegistryData.ts:43`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.358Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-001: File has 739 lines (recommended max: 500)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
// 739 lines total
```

**Fix:**
Split into smaller, focused modules

```
Consider extracting:
- Utility functions to a separate utils file
- Types/interfaces to a types file
- Related logic to feature-specific modules
```

---

#### MOD-002: Function 'useMatrixData' has 496 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:242`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 6 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:198`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
`${resolved}.ts`,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:209`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
existing.push(importerPath);
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:253`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
console.error('[useMatrixData] Failed to load registry files...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:337`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
id,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useMatrixData.ts:365`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.362Z

**Code:**
```
id,
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'SystemMatrix' has 268 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:39`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:58`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
fetch('/docs/registries/FILE_DEPENDENCY_MATRIX.json'),
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:68`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
fdmData = await fdmResponse.json();
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:71`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
apiData = await apiResponse.json();
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:74`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
routesData = await routesResponse.json();
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:84`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
const pairs = buildRelationshipPairs(null, null, liveData, n...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-002: Function 'if' has 79 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:136`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.373Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'if' has 56 lines (max: 50)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:249`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-22T03:27:56.373Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:115`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
pageName === route.component ||
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:123`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
'route',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:144`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
(c) => extractName(c.path) === compName || extractName(c.pat...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:147`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
'component',
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:160`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
(h) => extractName(h.path) === hookName || extractName(h.pat...
```

**Fix:**
Reduce nesting with early returns or extracted functions

```
// Instead of deep nesting:
if (a) {
  if (b) {
    if (c) { ... }
  }
}

// Use early returns:
if (!a) return;
if (!b) return;
if (!c) return;
...
```

---

### 🔵 Info (73)

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-extension/jest.config.js:16`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.151Z

**Code:**
```
branches: 70,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 75 - consider extracting to named constant

- **File:** `deca-extension/jest.config.js:17`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.151Z

**Code:**
```
functions: 75,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 75;
```

---

#### MOD-006: Magic number 75 - consider extracting to named constant

- **File:** `deca-extension/jest.config.js:18`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.151Z

**Code:**
```
lines: 75,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 75;
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:292`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
fs.writeFileSync(path.join(testDir, 'app', 'page.tsx'), 'export default function() {}');
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:355`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
fs.writeFileSync(path.join(testDir, 'src', 'pages', 'Home.tsx'), 'export default function() {}');
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:483`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
export default function Dashboard() { return <Button />; }`
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:541`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
'export default function Home() { return <div>Home</div>; }'
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:556`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
fs.writeFileSync(path.join(testDir, 'app', 'page.tsx'), 'export default function() {}');
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:574`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
export default function Home() { return <div>{utils()}</div>; }`
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/__tests__/DecaEngine.test.ts:579`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.184Z

**Code:**
```
export default function Dashboard() { return <div>{utils()}</div>; }`
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-006: Magic number 15 - consider extracting to named constant

- **File:** `deca-extension/src/audit/AuditReport.ts:34`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.211Z

**Code:**
```
.slice(0, 15);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 15;
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/audit/rules/modularization.ts:199`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-22T03:27:56.215Z

**Code:**
```
export default function MyComponent() {}
```

**Fix:**
Use named exports for easier refactoring

```
// Instead of:
export default function MyComponent() {}

// Use:
export function MyComponent() {}
```

---

#### MOD-006: Magic number 256 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:29`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
message: 'Weak hash algorithm (MD5/SHA1) - use SHA-256 or better',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 256;
```

---

#### MOD-006: Magic number 256 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:31`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Replace with SHA-256 or SHA-512',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 256;
```

---

#### MOD-006: Magic number 512 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:31`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.218Z

**Code:**
```
description: 'Replace with SHA-256 or SHA-512',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 512;
```

---

#### MOD-006: Magic number 31 - consider extracting to named constant

- **File:** `deca-extension/src/cli.ts:21`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
red: '\x1b[31m',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 31;
```

---

#### MOD-006: Magic number 32 - consider extracting to named constant

- **File:** `deca-extension/src/cli.ts:22`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
green: '\x1b[32m',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 32;
```

---

#### MOD-006: Magic number 33 - consider extracting to named constant

- **File:** `deca-extension/src/cli.ts:23`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.233Z

**Code:**
```
yellow: '\x1b[33m',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 33;
```

---

#### MOD-006: Magic number 256 - consider extracting to named constant

- **File:** `deca-extension/src/DecaEngine.ts:458`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.177Z

**Code:**
```
private static readonly MAX_OWNERSHIP_PATTERN_LENGTH = 256;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 256;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/DecaEngine.ts:797`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.177Z

**Code:**
```
changeWindowDays: 30,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/DecaEngine.ts:955`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.177Z

**Code:**
```
private getFileChangeCount(workspacePath: string, filePath: string, days: number = 30): number {
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `deca-extension/src/extension.ts:21`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.239Z

**Code:**
```
if (this._logs.length > 50) this._logs.shift();
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 12 - consider extracting to named constant

- **File:** `deca-extension/src/extension.ts:111`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.239Z

**Code:**
```
body { font-family: var(--vscode-font-family); padding: 12px; color: var(--vscode-foreground); }
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 12;
```

---

#### MOD-006: Magic number 14 - consider extracting to named constant

- **File:** `deca-extension/src/extension.ts:112`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.239Z

**Code:**
```
h2 { font-size: 14px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 14;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `deca-extension/src/ToolIntegration.ts:134`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.180Z

**Code:**
```
{ cwd: this.workspacePath, stdio: 'pipe', maxBuffer: 50 * 1024 * 1024 }
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/types.ts:240`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.244Z

**Code:**
```
changeWindowDays: 30,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-init.ts:41`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.256Z

**Code:**
```
console.log('\n' + '═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-init.ts:43`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.256Z

**Code:**
```
console.log('═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `deca-init.ts:1114`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.256Z

**Code:**
```
return Math.abs(hash).toString(16).padStart(16, '0');
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 16;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/analyze-codebase.ts:39`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.260Z

**Code:**
```
maxBuffer: 50 * 1024 * 1024,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `scripts/deca-bootstrap.ts:83`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Code:**
```
console.log('\n' + '═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `scripts/deca-bootstrap.ts:85`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Code:**
```
console.log('═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/deca-bootstrap.ts:89`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.264Z

**Code:**
```
console.log('\n' + '─'.repeat(50));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/deca-reconcile-full.ts:126`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.266Z

**Code:**
```
maxBuffer: 50 * 1024 * 1024
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `scripts/deca-reconcile-full.ts:147`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.266Z

**Code:**
```
return Math.abs(hash).toString(16).substring(0, 8);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 16;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `scripts/deca-reconcile-full.ts:319`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.266Z

**Code:**
```
console.log('\n' + '═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `scripts/deca-reconcile.ts:85`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
console.log('\n' + '═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `scripts/deca-reconcile.ts:87`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
console.log('═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `scripts/deca-reconcile.ts:541`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.269Z

**Code:**
```
return Math.abs(hash).toString(16).padStart(16, '0');
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 16;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `scripts/deca-taskmaster.ts:220`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.272Z

**Code:**
```
return `TASK-${Date.now().toString(36).toUpperCase().substring(0, 6)}`;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `scripts/deca-taskmaster.ts:224`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.272Z

**Code:**
```
return `DECA-${Date.now().toString(36).toUpperCase()}`;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/deca-taskmaster.ts:290`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.272Z

**Code:**
```
title: `Implement: ${request.substring(0, 50)}${request.length > 50 ? '...' : ''}`,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### OWASP-A09-002: Empty catch block - errors are silently ignored

- **File:** `scripts/deca-workflows.ts:489`
- **Rule:** `logging/no-error-handling`
- **Timestamp:** 2025-12-22T03:27:56.275Z

**Code:**
```
} catch (e) {}
```

**Fix:**
Log errors or handle appropriately

```
catch (error) {
  console.error('Operation failed:', error);
  // Handle or rethrow
}
```

---

#### MOD-006: Magic number 2196 - consider extracting to named constant

- **File:** `scripts/deca-workflows.ts:775`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
method === 'GET' ? '#2196f3' : method === 'PUT' || method === 'PATCH' ? '#ff9800' :
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 2196;
```

---

#### MOD-006: Magic number 607 - consider extracting to named constant

- **File:** `scripts/deca-workflows.ts:777`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
method === 'Table' ? '#607d8b' : '#9e9e9e';
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 607;
```

---

#### MOD-006: Magic number 20 - consider extracting to named constant

- **File:** `scripts/deca-workflows.ts:804`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.276Z

**Code:**
```
.diagram-panel { flex: 1; overflow: auto; padding: 20px; background: white; }
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 20;
```

---

#### MOD-006: Magic number 31 - consider extracting to named constant

- **File:** `scripts/generate-ai-rules.ts:465`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.278Z

**Code:**
```
log(`\n❌ Error: ${error.message}`, '\x1b[31m');
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 31;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/generate-ledger.ts:221`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
maxBuffer: 50 * 1024 * 1024
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/generate-ledger.ts:260`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
maxBuffer: 50 * 1024 * 1024
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `scripts/generate-ledger.ts:295`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.281Z

**Code:**
```
return `${type.substring(0, 3).toUpperCase()}-${Math.abs(hash).toString(16).padStart(8, '0')}`;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 16;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `scripts/verify-deca-compliance.ts:92`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.284Z

**Code:**
```
return Math.abs(hash).toString(36);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/verify-deca-compliance.ts:170`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.284Z

**Code:**
```
maxBuffer: 50 * 1024 * 1024,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 120 - consider extracting to named constant

- **File:** `src/manifest-generator.ts:124`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.293Z

**Code:**
```
lineWidth: 120,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 120;
```

---

#### MOD-006: Magic number 120 - consider extracting to named constant

- **File:** `src/manifest-generator.ts:207`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.293Z

**Code:**
```
lineWidth: 120,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 120;
```

---

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `src/verify-ai-work.ts:275`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.307Z

**Code:**
```
.slice(0, 16);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 16;
```

---

#### MOD-006: Magic number 200 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/edge-functions/generate-registry-snapshot/index.ts:155`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.314Z

**Code:**
```
status: 200,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 200;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/edge-functions/generate-registry-snapshot/index.ts:168`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.314Z

**Code:**
```
status: 500,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/scripts/generate-fdm.ts:70`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.335Z

**Code:**
```
`LOCAL-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/scripts/run-all-fdm.ts:77`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.343Z

**Code:**
```
`LOCAL-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/scripts/run-all-fdm.ts:110`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.343Z

**Code:**
```
console.log(`║  Session:  ${SESSION_ID.padEnd(50)}║`);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/scripts/run-all-fdm.ts:111`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.343Z

**Code:**
```
console.log(`║  Started:  ${now.toISOString().padEnd(50)}║`);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/components/DataSourcesIndicator.tsx:20`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.348Z

**Code:**
```
<CheckCircle className="h-3 w-3 text-green-500" />
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/components/DataSourcesIndicator.tsx:32`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.348Z

**Code:**
```
{hasLiveData ? <CheckCircle className="h-3 w-3 text-green-500" /> : <XCircle className="h-3 w-3 text-muted-foreground" />}
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-006: Magic number 40 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useColumnPreferences.ts:13`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.356Z

**Code:**
```
{ id: 'select', label: '', defaultVisible: true, width: 40, minWidth: 40 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 40;
```

---

#### MOD-006: Magic number 40 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useColumnPreferences.ts:13`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.356Z

**Code:**
```
{ id: 'select', label: '', defaultVisible: true, width: 40, minWidth: 40 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 40;
```

---

#### MOD-006: Magic number 200 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/hooks/useColumnPreferences.ts:14`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.356Z

**Code:**
```
{ id: 'name', label: 'Name', defaultVisible: true, width: 200, minWidth: 120 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 200;
```

---

#### MOD-003: File has 18 imports (consider: 15 max)

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:1`
- **Rule:** `modularization/too-many-imports`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Fix:**
Consider if this file has too many responsibilities

```
High import count may indicate:
- File does too many things (split it)
- Missing abstraction layer
- Could use a barrel export (index.ts)
```

---

#### MOD-006: Magic number 15 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:160`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
{ wch: 15 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 15;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:161`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
{ wch: 30 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 15 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/index.tsx:163`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.365Z

**Code:**
```
{ wch: 15 },
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 15;
```

---

#### MOD-006: Magic number 36 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:56`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
return Math.random().toString(36).substring(2, 11);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 36;
```

---

#### MOD-006: Magic number 11 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:56`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
return Math.random().toString(36).substring(2, 11);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 11;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `v2 Test/fdm-toolkit/ui/SystemMatrix/utils/buildRelationshipPairs.ts:374`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-22T03:27:56.374Z

**Code:**
```
hook_usage: 'bg-purple-500/20 text-purple-400',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

## Rules Applied

- `sql-injection/string-concat`
- `sql-injection/template-literal`
- `sql-injection/raw-query`
- `sql-injection/dynamic-table`
- `sql-injection/order-by`
- `crypto/weak-hash`
- `crypto/weak-cipher`
- `crypto/hardcoded-key`
- `config/cors-wildcard`
- `config/debug-enabled`
- `auth/plaintext-password`
- `auth/jwt-none-algorithm`
- `logging/sensitive-data`
- `logging/no-error-handling`
- `injection/dangerous-html`
- `injection/command-execution`
- `injection/eval-usage`
- `modularization/large-file`
- `modularization/large-function`
- `modularization/too-many-imports`
- `modularization/deep-nesting`
- `modularization/no-default-export`
- `modularization/magic-numbers`
- `modularization/todo-fixme`

---
*Generated by DECA Audit v1.0.0*