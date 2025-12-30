# DECA Security Best Practices Guide

## Overview

This guide covers security best practices for both:
1. **DECA Development** - Contributing to DECA itself
2. **Projects Using DECA** - Codebases audited by DECA

---

## 🔴 Critical Vulnerabilities

### 1. Command Injection

**Risk Level:** CRITICAL  
**DECA Rule:** `OWASP-A03-002`, `SEC-010`

#### ❌ Vulnerable Pattern
```typescript
import { execSync } from 'child_process';

// NEVER interpolate user input into shell commands
const result = execSync(`git clone ${userProvidedUrl}`);
const files = execSync(`ls ${userPath}`);
```

#### ✅ Secure Pattern
```typescript
import { spawnSync } from 'child_process';

// Use array arguments - each element is a separate argument
const result = spawnSync('git', ['clone', userProvidedUrl]);
const files = spawnSync('ls', [userPath]);
```

#### Why It Matters
An attacker can inject commands:
```
userPath = ".; rm -rf /"  // Deletes everything!
```

---

### 2. SQL Injection

**Risk Level:** CRITICAL  
**DECA Rules:** `SQL-001` through `SQL-005`

#### ❌ Vulnerable Pattern
```typescript
// String concatenation
const query = "SELECT * FROM users WHERE id = " + userId;

// Template literal interpolation
const query = `SELECT * FROM users WHERE email = '${email}'`;
```

#### ✅ Secure Pattern
```typescript
// Parameterized queries (PostgreSQL/pg)
const query = 'SELECT * FROM users WHERE id = $1';
await client.query(query, [userId]);

// Prisma ORM
const user = await prisma.user.findUnique({
  where: { id: userId }
});

// Drizzle ORM
const users = await db.select().from(users).where(eq(users.id, userId));
```

---

### 3. Cross-Site Scripting (XSS)

**Risk Level:** CRITICAL  
**DECA Rule:** `OWASP-A03-001`

#### ❌ Vulnerable Pattern
```typescript
// Direct innerHTML assignment
element.innerHTML = userInput;

// React dangerouslySetInnerHTML
<div dangerouslySetInnerHTML={{ __html: userContent }} />
```

#### ✅ Secure Pattern
```typescript
// Escape HTML entities
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

element.innerHTML = escapeHtml(userInput);

// Or use textContent (auto-escapes)
element.textContent = userInput;

// React: Use DOMPurify for HTML
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />
```

---

### 4. Hardcoded Credentials

**Risk Level:** CRITICAL  
**DECA Rule:** `DB-SEC-001`

#### ❌ Vulnerable Pattern
```typescript
const dbConfig = {
  password: 'mysecretpassword',
  apiKey: 'sk-1234567890abcdef'
};

const connectionString = 'postgresql://user:password@host:5432/db';
```

#### ✅ Secure Pattern
```typescript
// Use environment variables
const dbConfig = {
  password: process.env.DB_PASSWORD,
  apiKey: process.env.API_KEY
};

const connectionString = process.env.DATABASE_URL;

// Validate required env vars at startup
const requiredEnvVars = ['DB_PASSWORD', 'API_KEY', 'DATABASE_URL'];
for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}
```

---

## 🟠 High Priority Warnings

### 5. CORS Configuration

**Risk Level:** HIGH  
**DECA Rule:** `SEC-HDR-002`

#### ❌ Vulnerable Pattern
```typescript
// Wildcard allows ANY domain
app.use(cors({ origin: '*' }));
```

#### ✅ Secure Pattern
```typescript
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
```

---

### 6. Missing Security Headers

**Risk Level:** HIGH  
**DECA Rule:** `SEC-HDR-001`

#### ✅ Add Security Headers
```typescript
import helmet from 'helmet';

const app = express();
app.use(helmet()); // Adds all security headers

// Or manually:
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
```

---

### 7. Insecure Cookies

**Risk Level:** HIGH  
**DECA Rule:** `SEC-HDR-004`

#### ✅ Secure Cookie Settings
```typescript
res.cookie('session', sessionId, {
  httpOnly: true,     // Prevents XSS access
  secure: true,       // HTTPS only
  sameSite: 'strict', // Prevents CSRF
  maxAge: 3600000     // 1 hour
});
```

---

### 8. SSL/TLS for Database

**Risk Level:** HIGH  
**DECA Rule:** `DB-SEC-002`

#### ✅ Enable SSL
```typescript
// PostgreSQL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' 
    ? { rejectUnauthorized: true } 
    : false
});

// MongoDB
mongoose.connect(process.env.MONGODB_URL, {
  ssl: true,
  sslValidate: true
});
```

---

## 🟡 Medium Priority

### 9. Rate Limiting

**DECA Rule:** `SEC-HDR-006`

```typescript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,                  // 100 requests per window
  standardHeaders: true,
  message: 'Too many requests, please try again later'
});

app.use('/api/', limiter);
```

---

### 10. Error Handling

**DECA Rule:** `DB-SEC-005`

#### ❌ Vulnerable Pattern
```typescript
// Exposes internal details
res.status(500).json(error);
```

#### ✅ Secure Pattern
```typescript
// Log internally, return generic message
console.error('Database error:', error);

res.status(500).json({
  error: process.env.NODE_ENV === 'production' 
    ? 'Internal server error' 
    : error.message
});
```

---

## Security Checklist

### Before Committing Code

- [ ] No hardcoded credentials (use env vars)
- [ ] No `execSync` with string interpolation
- [ ] No SQL string concatenation
- [ ] No raw `innerHTML` without escaping
- [ ] CORS not set to `*` in production
- [ ] Cookies have security flags

### Before Deployment

- [ ] SSL enabled for database connections
- [ ] Security headers configured (helmet.js)
- [ ] Rate limiting on API endpoints
- [ ] Environment variables validated
- [ ] `.env` in `.gitignore`
- [ ] Run `deca audit` with no critical findings

### Regular Maintenance

- [ ] Run `npm audit` weekly
- [ ] Update dependencies monthly
- [ ] Review access logs for anomalies
- [ ] Rotate credentials quarterly

---

## DECA Audit Integration

### Run Security Audit
```bash
# Full audit
deca audit

# Critical issues only
deca audit --severity critical

# JSON output for CI
deca audit --format json --output report.json
```

### Interpret Results

| Risk Level | Action Required |
|------------|-----------------|
| **CRITICAL** | 🚨 Fix immediately, block deployment |
| **HIGH** | 🔴 Fix before next deployment |
| **MEDIUM** | 🟡 Address within sprint |
| **LOW** | 🟢 Track and plan |

### CI/CD Integration
```yaml
# In your CI pipeline
- name: Security Audit
  run: |
    deca audit --severity critical
    if [ $? -ne 0 ]; then
      echo "Critical vulnerabilities found!"
      exit 1
    fi
```

---

## Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Node.js Security Checklist](https://blog.risingstack.com/node-js-security-checklist/)
- [CWE - Common Weakness Enumeration](https://cwe.mitre.org/)
- [DECA Audit Rules Reference](./AUDIT_RULES.md)

