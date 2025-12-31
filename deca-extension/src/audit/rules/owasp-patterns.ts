/**
 * OWASP Security Pattern Detection Rules
 * 
 * Based on OWASP Top 10 (2021) and beyond:
 * - A01: Broken Access Control
 * - A02: Cryptographic Failures
 * - A03: Injection (see sql-injection.ts)
 * - A05: Security Misconfiguration
 * - A07: Identification and Authentication Failures
 * - A09: Security Logging and Monitoring Failures
 */

import { AuditRule, PatternDef } from '../types';

// ============================================================================
// CONSTANTS
// ============================================================================

/** Hash strength constants */
const HASH_MIN_BITS = 256;
const HASH_RECOMMENDED_BITS = 512;

/** Common file patterns */
const CODE_FILES = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];

/** Standard test file exclusions */
const TEST_EXCLUDES = [
  '**/*.test.ts',
  '**/*.test.js',
  '**/*.spec.ts',
  '**/*.spec.js',
  '**/__tests__/**'
];

/** Test + audit rule exclusions */
const TEST_AND_AUDIT_EXCLUDES = [...TEST_EXCLUDES, '**/audit/rules/**'];

// ============================================================================
// HELPER BUILDERS
// ============================================================================

/** Create a pattern definition */
function pat(
  pattern: RegExp,
  message: string,
  fixDesc: string,
  suggestion: string
): PatternDef {
  return { pattern, message, fix: { description: fixDesc, suggestion } };
}

/** Create an OWASP rule with common defaults */
function owaspRule(
  id: string,
  name: string,
  severity: 'critical' | 'warning' | 'info',
  description: string,
  patterns: PatternDef[],
  exclude: string[] = TEST_AND_AUDIT_EXCLUDES
): AuditRule {
  return {
    id,
    name,
    severity,
    category: 'security',
    description,
    include: CODE_FILES,
    exclude,
    patterns
  };
}

// ============================================================================
// FIX SUGGESTIONS
// ============================================================================

const FIXES = {
  useSha256: `// Instead of:
crypto.createHash('md5');

// Use SHA-${HASH_MIN_BITS} or SHA-${HASH_RECOMMENDED_BITS}:
crypto.createHash('sha256');`,

  useAesGcm: `// Use AES-256-GCM:
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);`,

  envSecrets: `// Instead of:
const apiKey = 'sk_live_abc123...';

// Use:
const apiKey = process.env.API_KEY;`,

  corsOrigins: `cors({
  origin: ['https://yourdomain.com', 'https://app.yourdomain.com'],
  credentials: true
})`,

  debugEnv: `debug: process.env.NODE_ENV !== 'production'`,

  stackServer: `// Log internally:
console.error(error.stack);
// Return to client:
res.status(500).json({ error: 'Internal server error' });`,

  bcryptCompare: `// Instead of:
if (password === storedPassword) { ... }

// Use:
const match = await bcrypt.compare(password, hashedPassword);`,

  jwtAlgorithms: `jwt.verify(token, secret, { algorithms: ['RS256'] })`,

  maskSensitive: `// Mask sensitive data:
console.log('User login:', { email: user.email, password: '***' });`,

  handleError: `catch (error) {
  console.error('Operation failed:', error);
  // Handle or rethrow
}`,

  sanitizeHtml: `import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />`,

  textContent: 'element.textContent = userInput; // Safe\n// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);',

  spawnArray: `// Instead of:
execSync(\`ls \${userInput}\`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });`,

  evalAlternatives: 'For JSON: JSON.parse(str)\nFor math: Use a math expression parser library'
};

// ============================================================================
// RULE DEFINITIONS
// ============================================================================

export const owaspRules: AuditRule[] = [
  // ========================================================================
  // A02: Cryptographic Failures
  // ========================================================================
  owaspRule('OWASP-A02-001', 'crypto/weak-hash', 'critical',
    'Weak cryptographic hash algorithm detected (MD5, SHA1)', [
      pat(/crypto\.createHash\s*\(\s*['"`](md5|sha1)['"`]\s*\)/gi,
        `Weak hash algorithm (MD5/SHA1) - use SHA-${HASH_MIN_BITS} or better`,
        `Replace with SHA-${HASH_MIN_BITS} or SHA-${HASH_RECOMMENDED_BITS}`,
        FIXES.useSha256),
      pat(/\.(?:md5|sha1)\s*\(/gi,
        'Weak hash function call detected',
        `Use SHA-${HASH_MIN_BITS} or bcrypt/argon2 for passwords`,
        `For passwords, use bcrypt or argon2. For checksums, use SHA-${HASH_MIN_BITS}.`)
    ]
  ),

  owaspRule('OWASP-A02-002', 'crypto/weak-cipher', 'critical',
    'Weak or deprecated encryption algorithm detected', [
      pat(/crypto\.createCipher(?:iv)?\s*\(\s*['"`](des|des3|rc4|rc2|blowfish)['"`]/gi,
        'Weak encryption algorithm - use AES-256-GCM',
        'Replace with AES-256-GCM',
        FIXES.useAesGcm)
    ]
  ),

  owaspRule('OWASP-A02-003', 'crypto/hardcoded-key', 'critical',
    'Hardcoded cryptographic key or secret detected', [
      pat(/(?:secret|key|password|apiKey|api_key|token)\s*[:=]\s*['"`][A-Za-z0-9+/=]{16,}['"`]/gi,
        'Possible hardcoded secret or API key',
        'Move secrets to environment variables',
        FIXES.envSecrets),
      pat(/['"`](?:sk_live|pk_live|ghp_|gho_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]+['"`]/g,
        'Hardcoded API key pattern detected (Stripe, GitHub, Slack)',
        'Remove from code and use environment variables',
        'Store in .env file and access via process.env')
    ],
    ['**/*.test.*', '**/*.spec.*', '**/test/**', '**/__tests__/**', '**/audit/rules/**']
  ),

  // ========================================================================
  // A05: Security Misconfiguration
  // ========================================================================
  owaspRule('OWASP-A05-001', 'config/cors-wildcard', 'warning',
    'CORS configured with wildcard origin', [
      pat(/cors\s*\(\s*\{[^}]*origin\s*:\s*['"`]\*['"`]/gi,
        'CORS allows all origins - restrict to specific domains',
        'Specify allowed origins explicitly',
        FIXES.corsOrigins),
      pat(/Access-Control-Allow-Origin['"]\s*,\s*['"`]\*/g,
        'CORS header allows all origins',
        'Set specific origin or use request origin with validation',
        'Validate and echo the request origin if allowed')
    ],
    [] // No excludes for this rule
  ),

  owaspRule('OWASP-A05-002', 'config/debug-enabled', 'warning',
    'Debug mode or verbose errors may be enabled', [
      pat(/debug\s*[:=]\s*true|DEBUG\s*[:=]\s*['"`]?true/gi,
        'Debug mode enabled - disable in production',
        'Use environment variable for debug setting',
        FIXES.debugEnv),
      pat(/stack\s*:\s*(?:err|error)\.stack/gi,
        'Stack trace may be exposed to clients',
        'Only log stack traces server-side, return generic error to client',
        FIXES.stackServer)
    ],
    ['**/*.test.*', '**/*.spec.*', '**/test/**']
  ),

  // ========================================================================
  // A07: Identification and Authentication Failures
  // ========================================================================
  owaspRule('OWASP-A07-001', 'auth/plaintext-password', 'critical',
    'Password comparison without hashing detected', [
      pat(/password\s*===?\s*['"`][^'"]+['"`]|['"`][^'"]+['"`]\s*===?\s*password/gi,
        'Direct password comparison - use hashed comparison',
        'Use bcrypt.compare() or similar',
        FIXES.bcryptCompare),
      pat(/password\s*===?\s*\w+\.password|\w+\.password\s*===?\s*password/gi,
        'Direct password field comparison detected',
        'Use secure hash comparison',
        'Use bcrypt.compare() or argon2.verify()')
    ],
    [] // No excludes
  ),

  owaspRule('OWASP-A07-002', 'auth/jwt-none-algorithm', 'critical',
    'JWT with "none" algorithm or weak configuration', [
      pat(/algorithm\s*:\s*['"`]none['"`]/gi,
        'JWT "none" algorithm is insecure',
        'Use RS256 or HS256 with strong secret',
        FIXES.jwtAlgorithms),
      pat(/jwt\.(?:sign|verify)\s*\([^)]*\{[^}]*algorithms\s*:\s*\[[^\]]*['"`]none['"`]/gi,
        'JWT allows "none" algorithm',
        'Explicitly specify allowed algorithms',
        `{ algorithms: ['RS256', 'HS256'] }`)
    ],
    [] // No excludes
  ),

  // ========================================================================
  // A09: Security Logging and Monitoring Failures
  // ========================================================================
  owaspRule('OWASP-A09-001', 'logging/sensitive-data', 'warning',
    'Sensitive data may be logged', [
      pat(/console\.(?:log|info|debug|warn)\s*\([^)]*(?:password|secret|token|apiKey|api_key|creditCard|ssn)/gi,
        'Sensitive data may be logged',
        'Remove sensitive data from logs or mask it',
        FIXES.maskSensitive),
      pat(/logger\.(?:info|debug|warn|error)\s*\([^)]*(?:password|secret|token)/gi,
        'Logger may output sensitive data',
        'Sanitize sensitive fields before logging',
        'Use a logging middleware that redacts sensitive fields')
    ],
    ['**/audit/rules/**', '**/*.test.ts', '**/*.spec.ts', '**/__tests__/**']
  ),

  owaspRule('OWASP-A09-002', 'logging/no-error-handling', 'info',
    'Empty catch block - errors may be silently swallowed', [
      pat(/catch\s*\([^)]*\)\s*\{\s*\}/g,
        'Empty catch block - errors are silently ignored',
        'Log errors or handle appropriately',
        FIXES.handleError)
    ],
    [] // No excludes
  ),

  // ========================================================================
  // A03: Injection (XSS, Command)
  // ========================================================================
  owaspRule('OWASP-A03-001', 'injection/dangerous-html', 'critical',
    'Dangerous HTML injection vector detected', [
      pat(/dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:/gi,
        'dangerouslySetInnerHTML can lead to XSS',
        'Sanitize HTML with DOMPurify or avoid raw HTML',
        FIXES.sanitizeHtml),
      pat(/\.innerHTML\s*=\s*(?!\s*['"`])/g,
        'Direct innerHTML assignment may cause XSS',
        'Use textContent or sanitize with DOMPurify',
        FIXES.textContent)
    ],
    [...TEST_AND_AUDIT_EXCLUDES, '**/deca-workflows.ts', '**/extension.ts']
  ),

  owaspRule('OWASP-A03-002', 'injection/command-execution', 'critical',
    'Command injection vulnerability detected', [
      pat(/(?:exec|execSync|spawn|spawnSync)\s*\(\s*(?:`[^`]*\$\{|['"][^'"]*['"]\s*\+)/gi,
        'Command execution with user input - injection risk',
        'Use array arguments instead of shell string',
        FIXES.spawnArray),
      pat(/child_process.*(?:exec|spawn)\s*\([^,)]*\+/gi,
        'String concatenation in command execution',
        'Use spawn with array arguments',
        'spawn(cmd, args, { shell: false })')
    ]
  ),

  owaspRule('OWASP-A03-003', 'injection/eval-usage', 'critical',
    'eval() or Function() constructor usage detected', [
      pat(/\beval\s*\(/g,
        'eval() is dangerous - can execute arbitrary code',
        'Use safer alternatives like JSON.parse()',
        FIXES.evalAlternatives),
      pat(/new\s+Function\s*\(/g,
        'Function constructor is similar to eval()',
        'Avoid dynamic code generation from strings',
        'Use predefined functions or a sandboxed interpreter')
    ],
    [...TEST_AND_AUDIT_EXCLUDES, '**/DecaEngine.ts']
  )
];

export default owaspRules;
