/**
 * Enhanced Security Rules
 * 
 * Comprehensive security scanning to prevent regression of fixed vulnerabilities.
 * These rules detect patterns that were identified and fixed in the DECA audit.
 * 
 * Categories covered:
 * - Command Injection (execSync with user input)
 * - Path Traversal
 * - Insecure Randomness
 * - Sensitive Data Exposure
 * - Prototype Pollution
 * - Unsafe Deserialization
 */

import { AuditRule } from '../types';

// Common exclusions for test files and audit rules themselves
const STANDARD_EXCLUSIONS = [
  '**/*.test.ts',
  '**/*.test.js',
  '**/*.spec.ts',
  '**/*.spec.js',
  '**/__tests__/**',
  '**/audit/rules/**',
  '**/*.d.ts',
];

export const enhancedSecurityRules: AuditRule[] = [
  // ============================================================================
  // COMMAND INJECTION RULES
  // ============================================================================
  {
    id: 'SEC-001',
    name: 'command-injection/execSync-interpolation',
    severity: 'critical',
    category: 'security',
    description: 'execSync with template literal or string concatenation is vulnerable to command injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /execSync\s*\(\s*`[^`]*\$\{/gi,
        message: 'execSync with template literal interpolation - use spawnSync with array arguments instead',
        fix: {
          description: 'Replace execSync with spawnSync and pass arguments as an array',
          suggestion: `// Instead of:
execSync(\`command \${userInput}\`);

// Use:
spawnSync('command', [userInput], { encoding: 'utf-8' });`
        }
      },
      {
        pattern: /execSync\s*\(\s*['"]\s*\+|execSync\s*\([^)]*\+\s*['"]/gi,
        message: 'execSync with string concatenation - use spawnSync with array arguments instead',
        fix: {
          description: 'Replace execSync with spawnSync and pass arguments as an array',
          suggestion: `// Instead of:
execSync('command ' + userInput);

// Use:
spawnSync('command', [userInput], { encoding: 'utf-8' });`
        }
      }
    ]
  },
  {
    id: 'SEC-002',
    name: 'command-injection/exec-interpolation',
    severity: 'critical',
    category: 'security',
    description: 'exec with dynamic command string is vulnerable to command injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /\bexec\s*\(\s*`[^`]*\$\{/gi,
        message: 'exec with template literal - use execFile or spawn with array arguments',
        fix: {
          description: 'Use execFile or spawn with arguments array',
          suggestion: `// Instead of:
exec(\`command \${userInput}\`, callback);

// Use:
execFile('command', [userInput], callback);`
        }
      }
    ]
  },
  {
    id: 'SEC-003',
    name: 'command-injection/shell-true',
    severity: 'warning',
    category: 'security',
    description: 'spawn/spawnSync with shell:true can be vulnerable to injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /spawn(?:Sync)?\s*\([^)]*shell\s*:\s*true/gi,
        message: 'spawn with shell:true - ensure arguments are properly sanitized',
        fix: {
          description: 'Avoid shell:true when possible, or validate all inputs',
          suggestion: `// Preferred: Don't use shell:true
spawnSync('command', ['arg1', 'arg2'], { encoding: 'utf-8' });

// If shell:true is needed, validate inputs strictly`
        }
      }
    ]
  },

  // ============================================================================
  // PATH TRAVERSAL RULES
  // ============================================================================
  {
    id: 'SEC-010',
    name: 'path-traversal/join-user-input',
    severity: 'critical',
    category: 'security',
    description: 'path.join with user input may allow directory traversal',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /path\.join\s*\([^)]*(?:req\.|request\.|params\.|query\.|body\.)/gi,
        message: 'path.join with request data - validate path does not escape base directory',
        fix: {
          description: 'Validate the resolved path stays within the expected directory',
          suggestion: `// Validate path traversal:
const safePath = path.join(baseDir, userInput);
if (!safePath.startsWith(path.resolve(baseDir))) {
  throw new Error('Path traversal attempt detected');
}`
        }
      }
    ]
  },
  {
    id: 'SEC-011',
    name: 'path-traversal/fs-user-input',
    severity: 'warning',
    category: 'security',
    description: 'File system operation with potentially user-controlled path',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /fs\.(?:read|write|unlink|rmdir|mkdir|access|stat|exists)(?:Sync|File|FileSync)?\s*\(\s*`[^`]*\$\{/gi,
        message: 'File operation with interpolated path - ensure path is validated',
        fix: {
          description: 'Validate paths before file operations',
          suggestion: `// Validate the path:
const normalizedPath = path.normalize(userPath);
if (normalizedPath.includes('..')) {
  throw new Error('Invalid path');
}`
        }
      }
    ]
  },

  // ============================================================================
  // INSECURE RANDOMNESS
  // ============================================================================
  {
    id: 'SEC-020',
    name: 'crypto/insecure-random',
    severity: 'warning',
    category: 'security',
    description: 'Math.random() should not be used for security-sensitive operations',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /(?:token|secret|key|password|session|auth|jwt|csrf)\s*[=:]\s*.*Math\.random\(\)/gi,
        message: 'Math.random() used for security-sensitive value',
        fix: {
          description: 'Use crypto.randomBytes() for security-sensitive randomness',
          suggestion: `import crypto from 'crypto';

// For tokens:
const token = crypto.randomBytes(32).toString('hex');

// For UUIDs:
const uuid = crypto.randomUUID();`
        }
      }
    ]
  },

  // ============================================================================
  // SENSITIVE DATA EXPOSURE
  // ============================================================================
  {
    id: 'SEC-030',
    name: 'data-exposure/hardcoded-secret',
    severity: 'critical',
    category: 'security',
    description: 'Potential hardcoded secret or API key detected',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: [...STANDARD_EXCLUSIONS, '**/*.example.*', '**/example*'],
    patterns: [
      {
        pattern: /(?:api_?key|apikey|secret_?key|secretkey|auth_?token|access_?token)\s*[=:]\s*['"][a-zA-Z0-9]{20,}['"]/gi,
        message: 'Potential hardcoded API key or secret detected',
        fix: {
          description: 'Use environment variables for secrets',
          suggestion: `// Use environment variables:
const apiKey = process.env.API_KEY;

// Or use a secrets manager like AWS Secrets Manager, HashiCorp Vault`
        }
      },
      {
        pattern: /(?:password|passwd|pwd)\s*[=:]\s*['"][^'"]{8,}['"]/gi,
        message: 'Potential hardcoded password detected',
        fix: {
          description: 'Use environment variables or secrets manager',
          suggestion: `const password = process.env.DB_PASSWORD;`
        }
      }
    ]
  },
  {
    id: 'SEC-031',
    name: 'data-exposure/console-sensitive',
    severity: 'warning',
    category: 'security',
    description: 'Sensitive data may be logged to console',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /console\.(?:log|info|debug|warn)\s*\([^)]*(?:password|secret|token|key|auth)[^)]*\)/gi,
        message: 'Potentially logging sensitive data - ensure secrets are not exposed in logs',
        fix: {
          description: 'Remove sensitive data from logs or use redaction',
          suggestion: `// Redact sensitive fields:
console.log({ ...user, password: '[REDACTED]' });`
        }
      }
    ]
  },

  // ============================================================================
  // PROTOTYPE POLLUTION
  // ============================================================================
  {
    id: 'SEC-040',
    name: 'prototype-pollution/object-merge',
    severity: 'warning',
    category: 'security',
    description: 'Object merge/extend may be vulnerable to prototype pollution',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /Object\.assign\s*\(\s*\{\s*\}\s*,\s*(?:req\.|request\.|body|params|query)/gi,
        message: 'Object.assign with user input may allow prototype pollution',
        fix: {
          description: 'Validate object keys before merging user input',
          suggestion: `// Filter dangerous keys:
const safeInput = Object.fromEntries(
  Object.entries(userInput).filter(([key]) => 
    !['__proto__', 'constructor', 'prototype'].includes(key)
  )
);`
        }
      }
    ]
  },

  // ============================================================================
  // UNSAFE DESERIALIZATION
  // ============================================================================
  {
    id: 'SEC-050',
    name: 'deserialization/json-parse-unsafe',
    severity: 'warning',
    category: 'security',
    description: 'JSON.parse without error handling can crash the application',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    detector: (content: string, filePath: string) => {
      const findings: Array<{ file: string; line: number; message: string; code?: string }> = [];
      const lines = content.split('\n');
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        
        // Check for JSON.parse outside of try block
        if (/JSON\.parse\s*\(/.test(line)) {
          // Look back up to 5 lines for a try block
          let inTryBlock = false;
          for (let j = Math.max(0, i - 5); j < i; j++) {
            if (/\btry\s*\{/.test(lines[j])) {
              inTryBlock = true;
              break;
            }
          }
          
          if (!inTryBlock) {
            findings.push({
              file: filePath,
              line: i + 1,
              message: 'JSON.parse without try/catch - malformed JSON will crash the application',
              code: line.trim().substring(0, 100),
            });
          }
        }
      }
      
      return findings;
    }
  },

  // ============================================================================
  // REGEX DENIAL OF SERVICE (ReDoS)
  // ============================================================================
  {
    id: 'SEC-060',
    name: 'redos/user-regex',
    severity: 'critical',
    category: 'security',
    description: 'User-controlled regex can cause ReDoS attacks',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /new\s+RegExp\s*\(\s*(?:req\.|request\.|params\.|query\.|body\.)/gi,
        message: 'User input used to construct RegExp - vulnerable to ReDoS',
        fix: {
          description: 'Escape regex special characters or use a safe regex library',
          suggestion: `// Escape user input before using in RegExp:
function escapeRegex(str) {
  return str.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
}
const safeRegex = new RegExp(escapeRegex(userInput));

// Or use a ReDoS-safe library like 'safe-regex' or 're2'`
        }
      }
    ]
  },

  // ============================================================================
  // TIMING ATTACKS
  // ============================================================================
  {
    id: 'SEC-070',
    name: 'timing/string-compare-secret',
    severity: 'warning',
    category: 'security',
    description: 'String comparison of secrets may be vulnerable to timing attacks',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: STANDARD_EXCLUSIONS,
    patterns: [
      {
        pattern: /(?:token|secret|key|password|hash)\s*===?\s*(?:req\.|request\.|body\.|params\.)/gi,
        message: 'Direct string comparison of secrets - use timing-safe comparison',
        fix: {
          description: 'Use crypto.timingSafeEqual for constant-time comparison',
          suggestion: `import crypto from 'crypto';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}`
        }
      }
    ]
  },
];

export default enhancedSecurityRules;

