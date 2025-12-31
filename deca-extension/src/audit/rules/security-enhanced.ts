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

import { AuditRule, PatternDef } from '../types';

// ============================================================================
// CONSTANTS
// ============================================================================

const CODE_FILES = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];

const STANDARD_EXCLUSIONS = [
  '**/*.test.ts', '**/*.test.js', '**/*.spec.ts', '**/*.spec.js',
  '**/__tests__/**', '**/audit/rules/**', '**/*.d.ts'
];

/** Lines to look back for try block detection */
const TRY_BLOCK_LOOKBACK = 5;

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

/** Create a security rule with common defaults */
function secRule(
  id: string,
  name: string,
  severity: 'critical' | 'warning' | 'info',
  description: string,
  patterns: PatternDef[],
  exclude: string[] = STANDARD_EXCLUSIONS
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

/** Check if a line is within a try block by looking back */
function hasTryBlockNearby(lines: string[], idx: number, lookback: number = TRY_BLOCK_LOOKBACK): boolean {
  for (let j = Math.max(0, idx - lookback); j < idx; j++) {
    if (/\btry\s*\{/.test(lines[j])) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// FIX SUGGESTIONS
// ============================================================================

const FIXES = {
  spawnSyncTemplate: `// Instead of:
execSync(\`command \${userInput}\`);

// Use:
spawnSync('command', [userInput], { encoding: 'utf-8' });`,

  spawnSyncConcat: `// Instead of:
execSync('command ' + userInput);

// Use:
spawnSync('command', [userInput], { encoding: 'utf-8' });`,

  execFile: `// Instead of:
exec(\`command \${userInput}\`, callback);

// Use:
execFile('command', [userInput], callback);`,

  spawnNoShell: `// Preferred: Don't use shell:true
spawnSync('command', ['arg1', 'arg2'], { encoding: 'utf-8' });

// If shell:true is needed, validate inputs strictly`,

  pathTraversal: `// Validate path traversal:
const safePath = path.join(baseDir, userInput);
if (!safePath.startsWith(path.resolve(baseDir))) {
  throw new Error('Path traversal attempt detected');
}`,

  pathNormalize: `// Validate the path:
const normalizedPath = path.normalize(userPath);
if (normalizedPath.includes('..')) {
  throw new Error('Invalid path');
}`,

  cryptoRandom: `import crypto from 'crypto';

// For tokens:
const token = crypto.randomBytes(32).toString('hex');

// For UUIDs:
const uuid = crypto.randomUUID();`,

  envSecrets: `// Use environment variables:
const apiKey = process.env.API_KEY;

// Or use a secrets manager like AWS Secrets Manager, HashiCorp Vault`,

  redactLogs: `// Redact sensitive fields:
console.log({ ...user, password: '[REDACTED]' });`,

  filterProto: `// Filter dangerous keys:
const safeInput = Object.fromEntries(
  Object.entries(userInput).filter(([key]) => 
    !['__proto__', 'constructor', 'prototype'].includes(key)
  )
);`,

  escapeRegex: `// Escape user input before using in RegExp:
function escapeRegex(str) {
  return str.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
}
const safeRegex = new RegExp(escapeRegex(userInput));

// Or use a ReDoS-safe library like 'safe-regex' or 're2'`,

  timingSafeEqual: `import crypto from 'crypto';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}`
};

// ============================================================================
// RULE DEFINITIONS
// ============================================================================

export const enhancedSecurityRules: AuditRule[] = [
  // ========================================================================
  // COMMAND INJECTION RULES
  // ========================================================================
  secRule('SEC-001', 'command-injection/execSync-interpolation', 'critical',
    'execSync with template literal or string concatenation is vulnerable to command injection', [
      pat(/execSync\s*\(\s*`[^`]*\$\{/gi,
        'execSync with template literal interpolation - use spawnSync with array arguments instead',
        'Replace execSync with spawnSync and pass arguments as an array',
        FIXES.spawnSyncTemplate),
      pat(/execSync\s*\(\s*['"]\s*\+|execSync\s*\([^)]*\+\s*['"]/gi,
        'execSync with string concatenation - use spawnSync with array arguments instead',
        'Replace execSync with spawnSync and pass arguments as an array',
        FIXES.spawnSyncConcat)
    ]
  ),

  secRule('SEC-002', 'command-injection/exec-interpolation', 'critical',
    'exec with dynamic command string is vulnerable to command injection', [
      pat(/\bexec\s*\(\s*`[^`]*\$\{/gi,
        'exec with template literal - use execFile or spawn with array arguments',
        'Use execFile or spawn with arguments array',
        FIXES.execFile)
    ]
  ),

  secRule('SEC-003', 'command-injection/shell-true', 'warning',
    'spawn/spawnSync with shell:true can be vulnerable to injection', [
      pat(/spawn(?:Sync)?\s*\([^)]*shell\s*:\s*true/gi,
        'spawn with shell:true - ensure arguments are properly sanitized',
        'Avoid shell:true when possible, or validate all inputs',
        FIXES.spawnNoShell)
    ]
  ),

  // ========================================================================
  // PATH TRAVERSAL RULES
  // ========================================================================
  secRule('SEC-010', 'path-traversal/join-user-input', 'critical',
    'path.join with user input may allow directory traversal', [
      pat(/path\.join\s*\([^)]*(?:req\.|request\.|params\.|query\.|body\.)/gi,
        'path.join with request data - validate path does not escape base directory',
        'Validate the resolved path stays within the expected directory',
        FIXES.pathTraversal)
    ]
  ),

  secRule('SEC-011', 'path-traversal/fs-user-input', 'warning',
    'File system operation with potentially user-controlled path', [
      pat(/fs\.(?:read|write|unlink|rmdir|mkdir|access|stat|exists)(?:Sync|File|FileSync)?\s*\(\s*`[^`]*\$\{/gi,
        'File operation with interpolated path - ensure path is validated',
        'Validate paths before file operations',
        FIXES.pathNormalize)
    ]
  ),

  // ========================================================================
  // INSECURE RANDOMNESS
  // ========================================================================
  secRule('SEC-020', 'crypto/insecure-random', 'warning',
    'Math.random() should not be used for security-sensitive operations', [
      pat(/(?:token|secret|key|password|session|auth|jwt|csrf)\s*[=:]\s*.*Math\.random\(\)/gi,
        'Math.random() used for security-sensitive value',
        'Use crypto.randomBytes() for security-sensitive randomness',
        FIXES.cryptoRandom)
    ]
  ),

  // ========================================================================
  // SENSITIVE DATA EXPOSURE
  // ========================================================================
  secRule('SEC-030', 'data-exposure/hardcoded-secret', 'critical',
    'Potential hardcoded secret or API key detected', [
      pat(/(?:api_?key|apikey|secret_?key|secretkey|auth_?token|access_?token)\s*[=:]\s*['"][a-zA-Z0-9]{20,}['"]/gi,
        'Potential hardcoded API key or secret detected',
        'Use environment variables for secrets',
        FIXES.envSecrets),
      pat(/(?:password|passwd|pwd)\s*[=:]\s*['"][^'"]{8,}['"]/gi,
        'Potential hardcoded password detected',
        'Use environment variables or secrets manager',
        'const password = process.env.DB_PASSWORD;')
    ],
    [...STANDARD_EXCLUSIONS, '**/*.example.*', '**/example*']
  ),

  secRule('SEC-031', 'data-exposure/console-sensitive', 'warning',
    'Sensitive data may be logged to console', [
      pat(/console\.(?:log|info|debug|warn)\s*\([^)]*(?:password|secret|token|key|auth)[^)]*\)/gi,
        'Potentially logging sensitive data - ensure secrets are not exposed in logs',
        'Remove sensitive data from logs or use redaction',
        FIXES.redactLogs)
    ]
  ),

  // ========================================================================
  // PROTOTYPE POLLUTION
  // ========================================================================
  secRule('SEC-040', 'prototype-pollution/object-merge', 'warning',
    'Object merge/extend may be vulnerable to prototype pollution', [
      pat(/Object\.assign\s*\(\s*\{\s*\}\s*,\s*(?:req\.|request\.|body|params|query)/gi,
        'Object.assign with user input may allow prototype pollution',
        'Validate object keys before merging user input',
        FIXES.filterProto)
    ]
  ),

  // ========================================================================
  // UNSAFE DESERIALIZATION (custom detector)
  // ========================================================================
  {
    id: 'SEC-050',
    name: 'deserialization/json-parse-unsafe',
    severity: 'warning',
    category: 'security',
    description: 'JSON.parse without error handling can crash the application',
    include: CODE_FILES,
    exclude: STANDARD_EXCLUSIONS,
    detector: (content: string, filePath: string) => {
      const findings: Array<{ file: string; line: number; message: string; code?: string }> = [];
      const lines = content.split('\n');
      
      for (let i = 0; i < lines.length; i++) {
        if (/JSON\.parse\s*\(/.test(lines[i]) && !hasTryBlockNearby(lines, i)) {
          findings.push({
            file: filePath,
            line: i + 1,
            message: 'JSON.parse without try/catch - malformed JSON will crash the application',
            code: lines[i].trim().substring(0, 100),
          });
        }
      }
      
      return findings;
    }
  },

  // ========================================================================
  // REGEX DENIAL OF SERVICE (ReDoS)
  // ========================================================================
  secRule('SEC-060', 'redos/user-regex', 'critical',
    'User-controlled regex can cause ReDoS attacks', [
      pat(/new\s+RegExp\s*\(\s*(?:req\.|request\.|params\.|query\.|body\.)/gi,
        'User input used to construct RegExp - vulnerable to ReDoS',
        'Escape regex special characters or use a safe regex library',
        FIXES.escapeRegex)
    ]
  ),

  // ========================================================================
  // TIMING ATTACKS
  // ========================================================================
  secRule('SEC-070', 'timing/string-compare-secret', 'warning',
    'String comparison of secrets may be vulnerable to timing attacks', [
      pat(/(?:token|secret|key|password|hash)\s*===?\s*(?:req\.|request\.|body\.|params\.)/gi,
        'Direct string comparison of secrets - use timing-safe comparison',
        'Use crypto.timingSafeEqual for constant-time comparison',
        FIXES.timingSafeEqual)
    ]
  )
];

export default enhancedSecurityRules;

