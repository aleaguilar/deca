# DECA Audit Report

**Generated:** 2025-12-30T02:12:40.646Z
**Workspace:** `/Users/alejandroaaguilarp/Library/Mobile Documents/com~apple~CloudDocs/Projects/accounting-based-coding`
**Duration:** 816ms

## Summary

| Severity | Count |
|----------|-------|
| 🔴 Critical | 0 |
| 🟡 Warning | 141 |
| 🔵 Info | 80 |
| **Total** | **221** |

### Risk Assessment

| Metric | Value |
|--------|-------|
| Risk Score | **100/100** |
| Risk Level | 🔴 **CRITICAL** |

- Files scanned: 66
- Rules applied: 51

## Findings

### 🟡 Warning (141)

#### OWASP-A05-001: CORS allows all origins - restrict to specific domains

- **File:** `deca-extension/src/__tests__/security-regression.test.ts:191`
- **Rule:** `config/cors-wildcard`
- **Timestamp:** 2025-12-30T02:12:40.862Z

**Code:**
```
app.use(cors({ origin: '*' }));
```

**Fix:**
Specify allowed origins explicitly

```
cors({
  origin: ['https://yourdomain.com', 'https://app.yourdomain.com'],
  credentials: true
})
```

---

#### MOD-002: Function 'generateMarkdownReport' has 110 lines (max: 50)

- **File:** `deca-extension/src/audit/AuditReport.ts:43`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.887Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateConsoleOutput' has 56 lines (max: 50)

- **File:** `deca-extension/src/audit/AuditReport.ts:165`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.887Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 57 lines (max: 50)

- **File:** `deca-extension/src/audit/DecaAudit.ts:86`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.893Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/DecaAudit.ts:98`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.894Z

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

- **File:** `deca-extension/src/audit/DecaAudit.ts:125`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.894Z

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

- **File:** `deca-extension/src/audit/rules/database-security.ts:292`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.899Z

**Code:**
```
description: 'Use Prisma.sql for parameterized queries',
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

- **File:** `deca-extension/src/audit/rules/database-security.ts:309`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.899Z

**Code:**
```
description: 'Use Prisma.sql for safe queries',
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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:259`
- **Rule:** `logging/sensitive-data`
- **Timestamp:** 2025-12-30T02:12:40.904Z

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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:52`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.904Z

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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:164`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.904Z

**Code:**
```
description: 'Use environment variable for debug setting',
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

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:241`
- **Rule:** `logging/sensitive-data`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
console.log({ ...user, password: '[REDACTED]' });`
```

**Fix:**
Remove sensitive data from logs or mask it

```
// Mask sensitive data:
console.log('User login:', { email: user.email, password: '***' });
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:180`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
description: 'Use crypto.randomBytes() for security-sensitiv...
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

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:209`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
description: 'Use environment variables for secrets',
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

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:295`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
// Look back up to 5 lines for a try block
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

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:364`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
description: 'Use crypto.timingSafeEqual for constant-time c...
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

- **File:** `deca-extension/src/audit/rules/security-headers.ts:32`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
description: 'Add helmet.js for security headers',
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

#### SEC-HDR-001: Express app created - ensure helmet.js is configured for security headers

- **File:** `deca-extension/src/audit/rules/security-headers.ts:36`
- **Rule:** `security/missing-helmet`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
const app = express();
```

**Fix:**
Add helmet.js for security headers

```
// Install: npm install helmet
import helmet from 'helmet';

const app = express();
app.use(helmet()); // Adds security headers automatically
```

---

#### SEC-HDR-004: Cookie with httpOnly:false is accessible via JavaScript (XSS risk)

- **File:** `deca-extension/src/audit/rules/security-headers.ts:133`
- **Rule:** `security/insecure-cookies`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
message: 'Cookie with httpOnly:false is accessible via JavaScript (XSS risk)',
```

**Fix:**
Set httpOnly: true to prevent XSS access

```
httpOnly: true // Prevents JavaScript access to cookie
```

---

#### SEC-HDR-004: Cookie with secure:false can be sent over HTTP (interceptable)

- **File:** `deca-extension/src/audit/rules/security-headers.ts:141`
- **Rule:** `security/insecure-cookies`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
message: 'Cookie with secure:false can be sent over HTTP (interceptable)',
```

**Fix:**
Set secure: true in production

```
secure: process.env.NODE_ENV === 'production' // HTTPS only in production
```

---

#### MOD-001: File has 2109 lines (recommended max: 500)

- **File:** `deca-extension/src/cli.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.923Z

**Code:**
```
// 2109 lines total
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

#### MOD-002: Function 'printHelp' has 117 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:107`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runInit' has 88 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:226`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateCIWorkflow' has 63 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:317`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runUpdate' has 57 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:394`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runUninstall' has 64 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:453`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runNew' has 172 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:763`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'installGitHooks' has 69 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:941`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runToolsCheck' has 61 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1032`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runFullAnalysis' has 84 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1095`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runLogShow' has 85 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1361`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'switch' has 72 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1557`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'switch' has 67 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1654`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'runImpact' has 105 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1752`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 243 lines (max: 50)

- **File:** `deca-extension/src/cli.ts:1860`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/cli.ts:253`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Code:**
```
log(`  ✓ Installed: ${missing.join(', ')}`, colors.green);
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

- **File:** `deca-extension/src/cli.ts:1068`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Code:**
```
logSuccess('Tools installed successfully!');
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

- **File:** `deca-extension/src/cli.ts:1392`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Code:**
```
log(`   Last: ${lastSession.date} — ${lastSession.descriptio...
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

- **File:** `deca-extension/src/cli.ts:1670`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Code:**
```
logError('Usage: deca workflow trace <file>');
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

- **File:** `deca-extension/src/cli.ts:1980`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.924Z

**Code:**
```
logError(`Unknown sandbox command: ${subCommand}`);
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

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/cli.ts:622`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.929Z

**Code:**
```
? JSON.parse(fs.readFileSync(configPath, 'utf-8'))
```

---

#### SEC-HDR-001: Express app created - ensure helmet.js is configured for security headers

- **File:** `deca-extension/src/cli.ts:815`
- **Rule:** `security/missing-helmet`
- **Timestamp:** 2025-12-30T02:12:40.930Z

**Code:**
```
const app = express();
```

**Fix:**
Add helmet.js for security headers

```
// Install: npm install helmet
import helmet from 'helmet';

const app = express();
app.use(helmet()); // Adds security headers automatically
```

---

#### MOD-001: File has 4509 lines (recommended max: 500)

- **File:** `deca-extension/src/DecaEngine.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.682Z

**Code:**
```
// 4509 lines total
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

- **File:** `deca-extension/src/DecaEngine.ts:617`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.691Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 65 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:1601`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.691Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 60 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:2252`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.691Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 107 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:2741`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.691Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'for' has 269 lines (max: 50)

- **File:** `deca-extension/src/DecaEngine.ts:3760`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.691Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:267`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.693Z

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

- **File:** `deca-extension/src/DecaEngine.ts:333`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.693Z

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

- **File:** `deca-extension/src/DecaEngine.ts:415`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.693Z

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

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/DecaEngine.ts:659`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.693Z

**Code:**
```
for (const mod of manifest.modules) {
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

- **File:** `deca-extension/src/DecaEngine.ts:698`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.693Z

**Code:**
```
// Use captured group if available, otherwise full match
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

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/DecaEngine.ts:2395`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.707Z

**Code:**
```
const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as BaselineData;
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/DecaEngine.ts:3534`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.707Z

**Code:**
```
sandboxSession = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/DecaEngine.ts:3611`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.707Z

**Code:**
```
sandboxSession = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/DecaEngine.ts:4270`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.707Z

**Code:**
```
const deps = JSON.parse(cruiserResult.stdout);
```

---

#### MOD-001: File has 674 lines (recommended max: 500)

- **File:** `deca-extension/src/DevLog.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.733Z

**Code:**
```
// 674 lines total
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

- **File:** `deca-extension/src/DevLog.ts:433`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.733Z

**Code:**
```
if (item.name === 'node_modules' || item.name.startsWith('.'...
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

- **File:** `deca-extension/src/DevLog.ts:474`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.733Z

**Code:**
```
if (item.name === 'node_modules' || item.name.startsWith('.'...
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

- **File:** `deca-extension/src/DevLog.ts:478`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.733Z

**Code:**
```
if (item.isDirectory()) {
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

#### MOD-001: File has 822 lines (recommended max: 500)

- **File:** `deca-extension/src/extension.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.946Z

**Code:**
```
// 822 lines total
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

#### MOD-002: Function 'activate' has 416 lines (max: 50)

- **File:** `deca-extension/src/extension.ts:354`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.947Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/extension.ts:496`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.948Z

**Code:**
```
// Show in output channel for full details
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

#### MOD-001: File has 578 lines (recommended max: 500)

- **File:** `deca-extension/src/ToolIntegration.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.741Z

**Code:**
```
// 578 lines total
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

- **File:** `deca-extension/src/ToolIntegration.ts:360`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.742Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `deca-extension/src/ToolIntegration.ts:388`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.742Z

**Code:**
```
for (const decl of node.declarationList.declarations) {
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

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/ToolIntegration.ts:148`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.743Z

**Code:**
```
return JSON.parse(output) as DepCruiserOutput;
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/ToolIntegration.ts:193`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.743Z

**Code:**
```
return JSON.parse(result.stdout) as string[][];
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/ToolIntegration.ts:214`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.743Z

**Code:**
```
return JSON.parse(result.stdout) as string[];
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/ToolIntegration.ts:235`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.743Z

**Code:**
```
return JSON.parse(result.stdout) as string[];
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `deca-extension/src/ToolIntegration.ts:263`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.743Z

**Code:**
```
return JSON.parse(output) as KnipOutput;
```

---

#### MOD-001: File has 1340 lines (recommended max: 500)

- **File:** `deca-extension/src/types.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.956Z

**Code:**
```
// 1340 lines total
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

#### MOD-001: File has 840 lines (recommended max: 500)

- **File:** `mcp-servers/deca-watcher/src/index.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:40.978Z

**Code:**
```
// 840 lines total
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

#### MOD-002: Function 'detectTableQueries' has 121 lines (max: 50)

- **File:** `mcp-servers/deca-watcher/src/index.ts:250`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.978Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'analyzeFieldImpact' has 52 lines (max: 50)

- **File:** `mcp-servers/deca-watcher/src/index.ts:373`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.978Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 405 lines (max: 50)

- **File:** `mcp-servers/deca-watcher/src/index.ts:431`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.978Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'analyze' has 82 lines (max: 50)

- **File:** `scripts/analyze-codebase.ts:47`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.986Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/analyze-codebase.ts:86`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:40.987Z

**Code:**
```
const deps = JSON.parse(depsJson);
```

---

#### MOD-002: Function 'analyzeFileForConsumedRoutes' has 53 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:126`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.991Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'analyzeFileForProvidedRoutes' has 64 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:181`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.991Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'aggregateRoutes' has 54 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:307`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.991Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 62 lines (max: 50)

- **File:** `scripts/analyze-routes.ts:422`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.991Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/analyze-routes.ts:282`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:40.991Z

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

- **File:** `scripts/deca-bootstrap.ts:238`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.999Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 112 lines (max: 50)

- **File:** `scripts/deca-bootstrap.ts:375`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:40.999Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/deca-bootstrap.ts:181`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.001Z

**Code:**
```
const result = JSON.parse(output);
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/deca-bootstrap.ts:222`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.001Z

**Code:**
```
const results = JSON.parse(output);
```

---

#### MOD-002: Function 'main' has 144 lines (max: 50)

- **File:** `scripts/deca-reconcile-full.ts:311`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.063Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/deca-reconcile-full.ts:135`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.066Z

**Code:**
```
const cycles = JSON.parse(output);
```

---

#### MOD-001: File has 699 lines (recommended max: 500)

- **File:** `scripts/deca-reconcile.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.076Z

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
- **Timestamp:** 2025-12-30T02:12:41.076Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 148 lines (max: 50)

- **File:** `scripts/deca-reconcile.ts:544`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.076Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-reconcile.ts:230`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.076Z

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

#### MOD-001: File has 547 lines (recommended max: 500)

- **File:** `scripts/deca-taskmaster.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.087Z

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
- **Timestamp:** 2025-12-30T02:12:41.088Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 105 lines (max: 50)

- **File:** `scripts/deca-taskmaster.ts:436`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.088Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-taskmaster.ts:179`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.088Z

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
- **Timestamp:** 2025-12-30T02:12:41.088Z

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

#### MOD-001: File has 1487 lines (recommended max: 500)

- **File:** `scripts/deca-workflow.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Code:**
```
// 1487 lines total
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

#### MOD-002: Function 'detectTableQueries' has 239 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:159`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'extractFunctions' has 60 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:451`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'discoverWorkflows' has 80 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:714`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateUserMarkdown' has 54 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:985`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateMermaid' has 53 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:1041`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 172 lines (max: 50)

- **File:** `scripts/deca-workflow.ts:1312`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.103Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/deca-workflow.ts:586`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
if (fs.existsSync(resolved + ext)) {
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

- **File:** `scripts/deca-workflow.ts:773`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
// Check for duplicates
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

- **File:** `scripts/deca-workflow.ts:1447`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
for (const col of q.columns) {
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

#### SEC-031: Potentially logging sensitive data - ensure secrets are not exposed in logs

- **File:** `scripts/deca-workflow.ts:741`
- **Rule:** `data-exposure/console-sensitive`
- **Timestamp:** 2025-12-30T02:12:41.105Z

**Code:**
```
console.log(`   Tables detected: ${[...filesByTable.keys()].join(', ') || '(none)'}`);
```

**Fix:**
Remove sensitive data from logs or use redaction

```
// Redact sensitive fields:
console.log({ ...user, password: '[REDACTED]' });
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/deca-workflow.ts:524`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.106Z

**Code:**
```
return { graph: JSON.parse(result.toString()), available: true };
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/deca-workflow.ts:560`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.106Z

**Code:**
```
return JSON.parse(result.toString()) as string[];
```

---

#### MOD-001: File has 1062 lines (recommended max: 500)

- **File:** `scripts/deca-workflows.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.111Z

**Code:**
```
// 1062 lines total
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

- **File:** `scripts/deca-workflows.ts:150`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'extractContextsFromIndex' has 175 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:288`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'createExternalApiContext' has 143 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:525`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateMermaidDiagram' has 68 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:738`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateHtmlExplorer' has 153 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:808`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 77 lines (max: 50)

- **File:** `scripts/deca-workflows.ts:982`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.112Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### SEC-031: Potentially logging sensitive data - ensure secrets are not exposed in logs

- **File:** `scripts/deca-workflows.ts:560`
- **Rule:** `data-exposure/console-sensitive`
- **Timestamp:** 2025-12-30T02:12:41.121Z

**Code:**
```
console.log(`   Available: ${Array.from(routeIndex.keys()).slice(0, 10).join(', ')}...`);
```

**Fix:**
Remove sensitive data from logs or use redaction

```
// Redact sensitive fields:
console.log({ ...user, password: '[REDACTED]' });
```

---

#### MOD-001: File has 700 lines (recommended max: 500)

- **File:** `scripts/generate-ai-rules.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.181Z

**Code:**
```
// 700 lines total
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

#### MOD-002: Function 'generateAIRules' has 155 lines (max: 50)

- **File:** `scripts/generate-ai-rules.ts:494`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.181Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-001: File has 558 lines (recommended max: 500)

- **File:** `scripts/generate-ledger.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.196Z

**Code:**
```
// 558 lines total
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
- **Timestamp:** 2025-12-30T02:12:41.197Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'detectViolations' has 78 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:214`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.197Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'generateCodebaseContext' has 76 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:360`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.197Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 107 lines (max: 50)

- **File:** `scripts/generate-ledger.ts:442`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.197Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/generate-ledger.ts:230`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.199Z

**Code:**
```
const cycles = JSON.parse(output);
```

---

#### MOD-001: File has 555 lines (recommended max: 500)

- **File:** `scripts/verify-deca-compliance.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.203Z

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
- **Timestamp:** 2025-12-30T02:12:41.204Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'checkPatternViolations' has 52 lines (max: 50)

- **File:** `scripts/verify-deca-compliance.ts:273`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.204Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-002: Function 'main' has 148 lines (max: 50)

- **File:** `scripts/verify-deca-compliance.ts:401`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.204Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `scripts/verify-deca-compliance.ts:245`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.204Z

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

#### SEC-050: JSON.parse without try/catch - malformed JSON will crash the application

- **File:** `scripts/verify-deca-compliance.ts:241`
- **Rule:** `deserialization/json-parse-unsafe`
- **Timestamp:** 2025-12-30T02:12:41.205Z

**Code:**
```
const result = JSON.parse(output);
```

---

#### MOD-001: File has 563 lines (recommended max: 500)

- **File:** `src/ai-context.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.273Z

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
- **Timestamp:** 2025-12-30T02:12:41.288Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

#### MOD-004: Nesting level 5 exceeds recommended max of 4

- **File:** `src/ai-context.ts:279`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.289Z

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

#### MOD-001: File has 606 lines (recommended max: 500)

- **File:** `src/analyzer.ts:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.305Z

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

- **File:** `src/verify-ai-work.ts:124`
- **Rule:** `modularization/deep-nesting`
- **Timestamp:** 2025-12-30T02:12:41.357Z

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

#### MOD-001: File has 324 lines (recommended max: 300)

- **File:** `templates/dependency-cruiser.js:1`
- **Rule:** `modularization/large-file`
- **Timestamp:** 2025-12-30T02:12:41.360Z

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

#### MOD-002: Function 'PricingPage' has 82 lines (max: 50)

- **File:** `test-app/pages/products/PricingPage.tsx:11`
- **Rule:** `modularization/large-function`
- **Timestamp:** 2025-12-30T02:12:41.422Z

**Fix:**
Extract logic into smaller helper functions

```
Break down into single-responsibility functions
```

---

### 🔵 Info (80)

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-extension/jest.config.js:16`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.664Z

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
- **Timestamp:** 2025-12-30T02:12:40.664Z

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
- **Timestamp:** 2025-12-30T02:12:40.664Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.748Z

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
- **Timestamp:** 2025-12-30T02:12:40.888Z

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

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/database-security.ts:192`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.900Z

**Code:**
```
res.status(500).json({ error: 'Internal server error' });
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/database-security.ts:194`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.900Z

**Code:**
```
res.status(500).json({ error: err.message });
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `deca-extension/src/audit/rules/modularization.ts:247`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-30T02:12:40.903Z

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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:38`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.904Z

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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:40`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.904Z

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

- **File:** `deca-extension/src/audit/rules/owasp-patterns.ts:40`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.904Z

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

#### MOD-006: Magic number 011 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:141`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
id: 'SEC-011',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 011;
```

---

#### MOD-006: Magic number 020 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:168`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
id: 'SEC-020',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 020;
```

---

#### MOD-006: Magic number 030 - consider extracting to named constant

- **File:** `deca-extension/src/audit/rules/security-enhanced.ts:197`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.910Z

**Code:**
```
id: 'SEC-030',
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 030;
```

---

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/audit/rules/security-headers.ts:209`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
pattern: /x-powered-by/gi,
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/audit/rules/security-headers.ts:210`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
message: 'X-Powered-By header exposes server technology',
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/audit/rules/security-headers.ts:212`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
description: 'Remove X-Powered-By header',
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/audit/rules/security-headers.ts:213`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
suggestion: `// Express: disable X-Powered-By
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/audit/rules/security-headers.ts:214`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.912Z

**Code:**
```
app.disable('x-powered-by');
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/audit/types.ts:103`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.915Z

**Code:**
```
medium: 30,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 31 - consider extracting to named constant

- **File:** `deca-extension/src/cli.ts:24`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.925Z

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

- **File:** `deca-extension/src/cli.ts:25`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.925Z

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

- **File:** `deca-extension/src/cli.ts:26`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.925Z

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

#### SEC-HDR-007: X-Powered-By header exposes server technology

- **File:** `deca-extension/src/cli.ts:820`
- **Rule:** `security/exposed-server-info`
- **Timestamp:** 2025-12-30T02:12:40.935Z

**Code:**
```
app.disable('x-powered-by'); // Hide server info
```

**Fix:**
Remove X-Powered-By header

```
// Express: disable X-Powered-By
app.disable('x-powered-by');

// Or use helmet.js which does this automatically
app.use(helmet());
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `deca-extension/src/constants.ts:18`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.940Z

**Code:**
```
export const EXEC_MAX_BUFFER_LARGE = 50 * 1024 * 1024;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 50;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/constants.ts:28`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.940Z

**Code:**
```
export const DEFAULT_CHANGE_WINDOW_DAYS = 30;
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 500 - consider extracting to named constant

- **File:** `deca-extension/src/constants.ts:52`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.940Z

**Code:**
```
TYPESCRIPT: 500,
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 500;
```

---

#### MOD-006: Magic number 256 - consider extracting to named constant

- **File:** `deca-extension/src/DecaEngine.ts:468`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.699Z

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

- **File:** `deca-extension/src/DecaEngine.ts:807`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.699Z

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

- **File:** `deca-extension/src/DecaEngine.ts:951`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.699Z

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

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/DevLog.ts:250`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.734Z

**Code:**
```
thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-extension/src/DevLog.ts:501`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.734Z

**Code:**
```
lines.push('═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 70 - consider extracting to named constant

- **File:** `deca-extension/src/DevLog.ts:503`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.734Z

**Code:**
```
lines.push('═'.repeat(70));
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 70;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `deca-extension/src/extension.ts:135`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.948Z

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

- **File:** `deca-extension/src/extension.ts:228`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.948Z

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

- **File:** `deca-extension/src/extension.ts:229`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.948Z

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

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/types.ts:240`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.958Z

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

#### MOD-007: TODO/FIXME comment - ensure these are tracked

- **File:** `deca-extension/src/types.ts:1143`
- **Rule:** `modularization/todo-fixme`
- **Timestamp:** 2025-12-30T02:12:40.958Z

**Code:**
```
| 'debug'     // Bug fixes
```

**Fix:**
Track in issue tracker and resolve or remove

```
Convert to GitHub issue or resolve the TODO
```

---

#### MOD-006: Magic number 32 - consider extracting to named constant

- **File:** `deca-extension/src/utils/crypto.ts:15`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.962Z

**Code:**
```
return crypto.createHash('sha256').update(content).digest('hex').slice(0, 32);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 32;
```

---

#### MOD-006: Magic number 32 - consider extracting to named constant

- **File:** `deca-extension/src/utils/crypto.ts:34`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.962Z

**Code:**
```
return crypto.createHmac('sha256', key).update(content).digest('hex').slice(0, 32);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 32;
```

---

#### MOD-006: Magic number 12 - consider extracting to named constant

- **File:** `deca-extension/src/utils/git.ts:103`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.972Z

**Code:**
```
return result.stdout.trim().slice(0, 12);
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 12;
```

---

#### MOD-006: Magic number 30 - consider extracting to named constant

- **File:** `deca-extension/src/utils/git.ts:112`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.972Z

**Code:**
```
export function getFileChangeCount(workspacePath: string, filePath: string, days: number = 30): number {
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 30;
```

---

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/analyze-codebase.ts:39`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:40.986Z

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
- **Timestamp:** 2025-12-30T02:12:41.000Z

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
- **Timestamp:** 2025-12-30T02:12:41.000Z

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
- **Timestamp:** 2025-12-30T02:12:41.000Z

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

- **File:** `scripts/deca-reconcile-full.ts:129`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.064Z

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

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `scripts/deca-reconcile-full.ts:152`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.064Z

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

- **File:** `scripts/deca-reconcile-full.ts:333`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.064Z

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
- **Timestamp:** 2025-12-30T02:12:41.077Z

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
- **Timestamp:** 2025-12-30T02:12:41.077Z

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
- **Timestamp:** 2025-12-30T02:12:41.077Z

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
- **Timestamp:** 2025-12-30T02:12:41.088Z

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
- **Timestamp:** 2025-12-30T02:12:41.088Z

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
- **Timestamp:** 2025-12-30T02:12:41.088Z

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

#### MOD-005: Default export - consider named export for better IDE support

- **File:** `scripts/deca-workflow.ts:846`
- **Rule:** `modularization/no-default-export`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
if (content.includes('useState') || content.includes('useEffect') || content.includes('export defaul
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

- **File:** `scripts/deca-workflow.ts:404`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
for (let i = startLine; i < Math.min(startLine + 15, lines.length); i++) {
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 15;
```

---

#### MOD-006: Magic number 15 - consider extracting to named constant

- **File:** `scripts/deca-workflow.ts:424`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
for (let i = startLine; i < Math.min(startLine + 15, lines.length); i++) {
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 15;
```

---

#### MOD-006: Magic number 60000 - consider extracting to named constant

- **File:** `scripts/deca-workflow.ts:522`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.104Z

**Code:**
```
{ cwd: workspacePath, stdio: 'pipe', timeout: 60000 }
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 60000;
```

---

#### OWASP-A09-002: Empty catch block - errors are silently ignored

- **File:** `scripts/deca-workflows.ts:508`
- **Rule:** `logging/no-error-handling`
- **Timestamp:** 2025-12-30T02:12:41.111Z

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

#### MOD-006: Magic number 39 - consider extracting to named constant

- **File:** `scripts/deca-workflows.ts:81`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.115Z

**Code:**
```
"'": '&#39;'
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 39;
```

---

#### MOD-006: Magic number 2196 - consider extracting to named constant

- **File:** `scripts/deca-workflows.ts:794`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.115Z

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

- **File:** `scripts/deca-workflows.ts:796`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.115Z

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

#### MOD-006: Magic number 42 - consider extracting to named constant

- **File:** `scripts/generate-ai-rules.ts:255`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.184Z

**Code:**
```
├── getUserByEmail() in src/auth/service.ts:42
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 42;
```

---

#### MOD-006: Magic number 18 - consider extracting to named constant

- **File:** `scripts/generate-ai-rules.ts:256`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.184Z

**Code:**
```
├── sendWelcomeEmail() in src/email/sender.ts:18
```

**Fix:**
Extract to a named constant

```
const MEANINGFUL_NAME = 18;
```

---

#### MOD-006: Magic number 31 - consider extracting to named constant

- **File:** `scripts/generate-ai-rules.ts:692`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.184Z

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

- **File:** `scripts/generate-ledger.ts:224`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.197Z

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

#### MOD-006: Magic number 50 - consider extracting to named constant

- **File:** `scripts/generate-ledger.ts:265`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.197Z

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

#### MOD-006: Magic number 16 - consider extracting to named constant

- **File:** `scripts/generate-ledger.ts:302`
- **Rule:** `modularization/magic-numbers`
- **Timestamp:** 2025-12-30T02:12:41.197Z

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
- **Timestamp:** 2025-12-30T02:12:41.204Z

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
- **Timestamp:** 2025-12-30T02:12:41.204Z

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
- **Timestamp:** 2025-12-30T02:12:41.328Z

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
- **Timestamp:** 2025-12-30T02:12:41.328Z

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
- **Timestamp:** 2025-12-30T02:12:41.357Z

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
- `command-injection/execSync-interpolation`
- `command-injection/exec-interpolation`
- `command-injection/shell-true`
- `path-traversal/join-user-input`
- `path-traversal/fs-user-input`
- `crypto/insecure-random`
- `data-exposure/hardcoded-secret`
- `data-exposure/console-sensitive`
- `prototype-pollution/object-merge`
- `deserialization/json-parse-unsafe`
- `redos/user-regex`
- `timing/string-compare-secret`
- `security/missing-helmet`
- `security/cors-wildcard`
- `security/missing-csp`
- `security/insecure-cookies`
- `security/clickjacking-vulnerable`
- `security/missing-rate-limiting`
- `security/exposed-server-info`
- `database/hardcoded-credentials`
- `database/missing-ssl`
- `database/credentials-in-logs`
- `database/missing-connection-pool`
- `database/exposed-error-details`
- `database/env-file-committed`
- `database/supabase-anon-key-exposure`
- `database/prisma-raw-query`

---
*Generated by DECA Audit v1.0.0*