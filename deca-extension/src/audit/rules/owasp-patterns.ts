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

import { AuditRule } from '../types';

export const owaspRules: AuditRule[] = [
  // ========================================================================
  // A02: Cryptographic Failures
  // ========================================================================
  {
    id: 'OWASP-A02-001',
    name: 'crypto/weak-hash',
    severity: 'critical',
    category: 'security',
    description: 'Weak cryptographic hash algorithm detected (MD5, SHA1)',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files and audit rules (which contain pattern examples/documentation)
    exclude: [
      '**/*.test.ts',
      '**/*.test.js',
      '**/*.spec.ts',
      '**/*.spec.js',
      '**/__tests__/**',
      '**/audit/rules/**'  // Audit rules contain documentation examples
    ],
    patterns: [
      {
        pattern: /crypto\.createHash\s*\(\s*['"`](md5|sha1)['"`]\s*\)/gi,
        message: 'Weak hash algorithm (MD5/SHA1) - use SHA-256 or better',
        fix: {
          description: 'Replace with SHA-256 or SHA-512',
          suggestion: `// Instead of:
crypto.createHash('md5');

// Use:
crypto.createHash('sha256');`
        }
      },
      {
        pattern: /\.(?:md5|sha1)\s*\(/gi,
        message: 'Weak hash function call detected',
        fix: {
          description: 'Use SHA-256 or bcrypt/argon2 for passwords',
          suggestion: 'For passwords, use bcrypt or argon2. For checksums, use SHA-256.'
        }
      }
    ]
  },
  {
    id: 'OWASP-A02-002',
    name: 'crypto/weak-cipher',
    severity: 'critical',
    category: 'security',
    description: 'Weak or deprecated encryption algorithm detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files and audit rules (which contain pattern examples)
    exclude: [
      '**/*.test.ts',
      '**/*.test.js',
      '**/*.spec.ts',
      '**/*.spec.js',
      '**/__tests__/**',
      '**/audit/rules/**'
    ],
    patterns: [
      {
        pattern: /crypto\.createCipher(?:iv)?\s*\(\s*['"`](des|des3|rc4|rc2|blowfish)['"`]/gi,
        message: 'Weak encryption algorithm - use AES-256-GCM',
        fix: {
          description: 'Replace with AES-256-GCM',
          suggestion: `// Use AES-256-GCM:
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);`
        }
      }
    ]
  },
  {
    id: 'OWASP-A02-003',
    name: 'crypto/hardcoded-key',
    severity: 'critical',
    category: 'security',
    description: 'Hardcoded cryptographic key or secret detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files and audit rules (which contain documentation examples)
    exclude: ['**/*.test.*', '**/*.spec.*', '**/test/**', '**/__tests__/**', '**/audit/rules/**'],
    patterns: [
      {
        pattern: /(?:secret|key|password|apiKey|api_key|token)\s*[:=]\s*['"`][A-Za-z0-9+/=]{16,}['"`]/gi,
        message: 'Possible hardcoded secret or API key',
        fix: {
          description: 'Move secrets to environment variables',
          suggestion: `// Instead of:
const apiKey = 'sk_live_abc123...';

// Use:
const apiKey = process.env.API_KEY;`
        }
      },
      {
        pattern: /['"`](?:sk_live|pk_live|ghp_|gho_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]+['"`]/g,
        message: 'Hardcoded API key pattern detected (Stripe, GitHub, Slack)',
        fix: {
          description: 'Remove from code and use environment variables',
          suggestion: 'Store in .env file and access via process.env'
        }
      }
    ]
  },

  // ========================================================================
  // A05: Security Misconfiguration
  // ========================================================================
  {
    id: 'OWASP-A05-001',
    name: 'config/cors-wildcard',
    severity: 'warning',
    category: 'security',
    description: 'CORS configured with wildcard origin',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    patterns: [
      {
        pattern: /cors\s*\(\s*\{[^}]*origin\s*:\s*['"`]\*['"`]/gi,
        message: 'CORS allows all origins - restrict to specific domains',
        fix: {
          description: 'Specify allowed origins explicitly',
          suggestion: `cors({
  origin: ['https://yourdomain.com', 'https://app.yourdomain.com'],
  credentials: true
})`
        }
      },
      {
        pattern: /Access-Control-Allow-Origin['"]\s*,\s*['"`]\*/g,
        message: 'CORS header allows all origins',
        fix: {
          description: 'Set specific origin or use request origin with validation',
          suggestion: 'Validate and echo the request origin if allowed'
        }
      }
    ]
  },
  {
    id: 'OWASP-A05-002',
    name: 'config/debug-enabled',
    severity: 'warning',
    category: 'security',
    description: 'Debug mode or verbose errors may be enabled',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: ['**/*.test.*', '**/*.spec.*', '**/test/**'],
    patterns: [
      {
        pattern: /debug\s*[:=]\s*true|DEBUG\s*[:=]\s*['"`]?true/gi,
        message: 'Debug mode enabled - disable in production',
        fix: {
          description: 'Use environment variable for debug setting',
          suggestion: `debug: process.env.NODE_ENV !== 'production'`
        }
      },
      {
        pattern: /stack\s*:\s*(?:err|error)\.stack/gi,
        message: 'Stack trace may be exposed to clients',
        fix: {
          description: 'Only log stack traces server-side, return generic error to client',
          suggestion: `// Log internally:
console.error(error.stack);
// Return to client:
res.status(500).json({ error: 'Internal server error' });`
        }
      }
    ]
  },

  // ========================================================================
  // A07: Identification and Authentication Failures
  // ========================================================================
  {
    id: 'OWASP-A07-001',
    name: 'auth/plaintext-password',
    severity: 'critical',
    category: 'security',
    description: 'Password comparison without hashing detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    patterns: [
      {
        pattern: /password\s*===?\s*['"`][^'"]+['"`]|['"`][^'"]+['"`]\s*===?\s*password/gi,
        message: 'Direct password comparison - use hashed comparison',
        fix: {
          description: 'Use bcrypt.compare() or similar',
          suggestion: `// Instead of:
if (password === storedPassword) { ... }

// Use:
const match = await bcrypt.compare(password, hashedPassword);`
        }
      },
      {
        pattern: /password\s*===?\s*\w+\.password|\w+\.password\s*===?\s*password/gi,
        message: 'Direct password field comparison detected',
        fix: {
          description: 'Use secure hash comparison',
          suggestion: 'Use bcrypt.compare() or argon2.verify()'
        }
      }
    ]
  },
  {
    id: 'OWASP-A07-002',
    name: 'auth/jwt-none-algorithm',
    severity: 'critical',
    category: 'security',
    description: 'JWT with "none" algorithm or weak configuration',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    patterns: [
      {
        pattern: /algorithm\s*:\s*['"`]none['"`]/gi,
        message: 'JWT "none" algorithm is insecure',
        fix: {
          description: 'Use RS256 or HS256 with strong secret',
          suggestion: `jwt.verify(token, secret, { algorithms: ['RS256'] })`
        }
      },
      {
        pattern: /jwt\.(?:sign|verify)\s*\([^)]*\{[^}]*algorithms\s*:\s*\[[^\]]*['"`]none['"`]/gi,
        message: 'JWT allows "none" algorithm',
        fix: {
          description: 'Explicitly specify allowed algorithms',
          suggestion: `{ algorithms: ['RS256', 'HS256'] }`
        }
      }
    ]
  },

  // ========================================================================
  // A09: Security Logging and Monitoring Failures
  // ========================================================================
  {
    id: 'OWASP-A09-001',
    name: 'logging/sensitive-data',
    severity: 'warning',
    category: 'security',
    description: 'Sensitive data may be logged',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude audit rules (contain documentation examples) and test files
    exclude: ['**/audit/rules/**', '**/*.test.ts', '**/*.spec.ts', '**/__tests__/**'],
    patterns: [
      {
        pattern: /console\.(?:log|info|debug|warn)\s*\([^)]*(?:password|secret|token|apiKey|api_key|creditCard|ssn)/gi,
        message: 'Sensitive data may be logged',
        fix: {
          description: 'Remove sensitive data from logs or mask it',
          suggestion: `// Mask sensitive data:
console.log('User login:', { email: user.email, password: '***' });`
        }
      },
      {
        pattern: /logger\.(?:info|debug|warn|error)\s*\([^)]*(?:password|secret|token)/gi,
        message: 'Logger may output sensitive data',
        fix: {
          description: 'Sanitize sensitive fields before logging',
          suggestion: 'Use a logging middleware that redacts sensitive fields'
        }
      }
    ]
  },
  {
    id: 'OWASP-A09-002',
    name: 'logging/no-error-handling',
    severity: 'info',
    category: 'security',
    description: 'Empty catch block - errors may be silently swallowed',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    patterns: [
      {
        pattern: /catch\s*\([^)]*\)\s*\{\s*\}/g,
        message: 'Empty catch block - errors are silently ignored',
        fix: {
          description: 'Log errors or handle appropriately',
          suggestion: `catch (error) {
  console.error('Operation failed:', error);
  // Handle or rethrow
}`
        }
      }
    ]
  },

  // ========================================================================
  // A03: Injection (XSS, Command)
  // ========================================================================
  {
    id: 'OWASP-A03-001',
    name: 'injection/dangerous-html',
    severity: 'critical',
    category: 'security',
    description: 'Dangerous HTML injection vector detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files, audit rules (documentation), and trusted Mermaid rendering
    exclude: [
      '**/*.test.ts',
      '**/*.test.js',
      '**/*.spec.ts', 
      '**/*.spec.js',
      '**/__tests__/**',
      '**/audit/rules/**',      // Audit rules contain documentation examples
      '**/deca-workflows.ts',   // Trusted Mermaid SVG rendering
      '**/extension.ts'         // Trusted Mermaid SVG rendering in VS Code extension
    ],
    patterns: [
      {
        pattern: /dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:/gi,
        message: 'dangerouslySetInnerHTML can lead to XSS',
        fix: {
          description: 'Sanitize HTML with DOMPurify or avoid raw HTML',
          suggestion: `import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) }} />`
        }
      },
      {
        pattern: /\.innerHTML\s*=\s*(?!\s*['"`])/g,
        message: 'Direct innerHTML assignment may cause XSS',
        fix: {
          description: 'Use textContent or sanitize with DOMPurify',
          suggestion: 'element.textContent = userInput; // Safe\n// Or sanitize: element.innerHTML = DOMPurify.sanitize(html);'
        }
      }
    ]
  },
  {
    id: 'OWASP-A03-002',
    name: 'injection/command-execution',
    severity: 'critical',
    category: 'security',
    description: 'Command injection vulnerability detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files which may contain test cases for detection
    exclude: [
      '**/*.test.ts',
      '**/*.test.js', 
      '**/*.spec.ts',
      '**/*.spec.js',
      '**/__tests__/**',
      '**/audit/rules/**'  // Audit rules contain pattern examples
    ],
    patterns: [
      {
        pattern: /(?:exec|execSync|spawn|spawnSync)\s*\(\s*(?:`[^`]*\$\{|['"][^'"]*['"]\s*\+)/gi,
        message: 'Command execution with user input - injection risk',
        fix: {
          description: 'Use array arguments instead of shell string',
          suggestion: `// Instead of:
execSync(\`ls \${userInput}\`);

// Use array form:
spawnSync('ls', [userInput], { shell: false });`
        }
      },
      {
        pattern: /child_process.*(?:exec|spawn)\s*\([^,)]*\+/gi,
        message: 'String concatenation in command execution',
        fix: {
          description: 'Use spawn with array arguments',
          suggestion: 'spawn(cmd, args, { shell: false })'
        }
      }
    ]
  },
  {
    id: 'OWASP-A03-003',
    name: 'injection/eval-usage',
    severity: 'critical',
    category: 'security',
    description: 'eval() or Function() constructor usage detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    // Exclude test files, audit rules (which contain detection patterns), and DecaEngine (which detects patterns)
    exclude: [
      '**/*.test.ts',
      '**/*.test.js',
      '**/*.spec.ts',
      '**/*.spec.js',
      '**/__tests__/**',
      '**/audit/rules/**',  // Audit rules contain pattern descriptions
      '**/DecaEngine.ts'     // Contains pattern detection code
    ],
    patterns: [
      {
        pattern: /\beval\s*\(/g,
        message: 'eval() is dangerous - can execute arbitrary code',
        fix: {
          description: 'Use safer alternatives like JSON.parse()',
          suggestion: 'For JSON: JSON.parse(str)\nFor math: Use a math expression parser library'
        }
      },
      {
        pattern: /new\s+Function\s*\(/g,
        message: 'Function constructor is similar to eval()',
        fix: {
          description: 'Avoid dynamic code generation from strings',
          suggestion: 'Use predefined functions or a sandboxed interpreter'
        }
      }
    ]
  }
];

export default owaspRules;
