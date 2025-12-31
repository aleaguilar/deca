/**
 * Database Security Audit Rules
 * 
 * Detects database security issues including:
 * - Hardcoded credentials
 * - Missing SSL/TLS
 * - Exposed connection strings
 * - Missing connection pooling
 * - Credentials in logs
 */

import { AuditRule, PatternDef } from '../types';

// ============================================================================
// CONSTANTS
// ============================================================================

const CODE_FILES = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];
const EXCLUDE_PATTERNS = [
  '**/*.test.*', 
  '**/*.spec.*', 
  '**/__tests__/**', 
  '**/node_modules/**',
  '**/*.d.ts',
  '**/audit/rules/**'  // Don't flag our own detection patterns
];

// ============================================================================
// HELPER BUILDERS
// ============================================================================

/** Create a pattern definition with fix suggestion */
function createPattern(
  pattern: RegExp,
  message: string,
  fixDescription: string,
  suggestion: string
): PatternDef {
  return {
    pattern,
    message,
    fix: { description: fixDescription, suggestion }
  };
}

/** Create a database security rule with common defaults */
function createDbRule(
  id: string,
  name: string,
  severity: 'critical' | 'warning' | 'info',
  description: string,
  patterns: PatternDef[]
): AuditRule {
  return {
    id,
    name: `database/${name}`,
    severity,
    category: 'security',
    description,
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns
  };
}

// ============================================================================
// FIX SUGGESTIONS (extracted to reduce nesting in rule definitions)
// ============================================================================

const FIXES = {
  envPassword: `// Instead of hardcoded password:
// password: 'mysecretpassword'

// Use environment variables:
password: process.env.DB_PASSWORD

// And set in .env (add .env to .gitignore):
// DB_PASSWORD=mysecretpassword`,

  envConnectionString: `// Instead of hardcoded connection string:
// const uri = 'mongodb://user:password@host:27017/db';

// Use environment variable:
const uri = process.env.DATABASE_URL;

// Or construct from parts:
const uri = \`mongodb://\${process.env.DB_USER}:\${process.env.DB_PASSWORD}@\${process.env.DB_HOST}:\${process.env.DB_PORT}/\${process.env.DB_NAME}\`;`,

  enableSsl: `// Enable SSL:
ssl: {
  rejectUnauthorized: process.env.NODE_ENV === 'production'
}

// Or for PostgreSQL:
ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false`,

  sslModeRequire: `// Use sslmode=require or sslmode=verify-full in production
sslmode=require`,

  sanitizeDbConfig: `// Instead of logging the full config:
// console.log('DB config:', config);

// Log sanitized version:
console.log('DB config:', {
  host: config.host,
  port: config.port,
  database: config.database,
  // Never log: password, connectionString
});`,

  sanitizeLogger: `// Create a sanitizer for database configs:
function sanitizeDbConfig(config) {
  const { password, ...safe } = config;
  return { ...safe, password: '***' };
}

logger.info('DB config:', sanitizeDbConfig(config));`,

  connectionPooling: `// PostgreSQL with pg:
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,                    // Maximum pool size
  idleTimeoutMillis: 30000,   // Close idle connections after 30s
  connectionTimeoutMillis: 2000, // Fail fast if can't connect
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false
});

// Handle pool errors
pool.on('error', (err) => {
  console.error('Unexpected pool error', err);
});`,

  sanitizeError: `// Instead of sending raw errors:
// res.json(err);

// Send sanitized error:
if (process.env.NODE_ENV === 'production') {
  res.status(500).json({ error: 'Internal server error' });
} else {
  res.status(500).json({ error: err.message });
}

// Log full error server-side:
console.error('Database error:', err);`,

  genericError: `// Don't expose database errors:
// throw new Error(err.message);

// Use generic message:
console.error('Database operation failed:', err);
throw new Error('Operation failed');`,

  gitignoreEnv: `# Add to .gitignore:
.env
.env.*
.env.local
.env.*.local`,

  supabaseRls: `// Supabase anon key is meant to be public, BUT:
// 1. ALWAYS enable Row Level Security (RLS) on tables
// 2. Never expose service_role key
// 3. Use RLS policies to restrict access

// Example RLS policy:
-- Enable RLS
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

-- Allow users to read only their own posts
CREATE POLICY "Users can read own posts"
ON posts FOR SELECT
USING (auth.uid() = user_id);`,

  prismaQueryRaw: `// Instead of string interpolation:
// prisma.$queryRaw\`SELECT * FROM users WHERE id = \${userId}\`

// Use Prisma.sql for safe parameterization:
import { Prisma } from '@prisma/client';
await prisma.$queryRaw(
  Prisma.sql\`SELECT * FROM users WHERE id = \${userId}\`
);

// This properly escapes the parameter`,

  prismaExecuteRaw: `// Use Prisma.sql for safe parameterization:
await prisma.$executeRaw(
  Prisma.sql\`UPDATE users SET name = \${name} WHERE id = \${id}\`
);`
};

// ============================================================================
// RULE DEFINITIONS (using helper builders for conciseness)
// ============================================================================

export const databaseSecurityRules: AuditRule[] = [
  // DB-SEC-001: Hardcoded credentials
  createDbRule('DB-SEC-001', 'hardcoded-credentials', 'critical',
    'Hardcoded database credentials detected', [
      createPattern(
        /(?:password|passwd|pwd)\s*[:=]\s*['"`][^'"`]{4,}['"`]/gi,
        'Hardcoded password detected - use environment variables',
        'Move credentials to environment variables',
        FIXES.envPassword
      ),
      createPattern(
        /(?:mongodb|postgres|mysql|redis):\/\/[^:]+:[^@]+@/gi,
        'Database connection string with embedded credentials',
        'Use environment variable for connection string',
        FIXES.envConnectionString
      )
    ]
  ),

  // DB-SEC-002: Missing SSL
  createDbRule('DB-SEC-002', 'missing-ssl', 'warning',
    'Database connection without SSL/TLS', [
      createPattern(
        /ssl\s*:\s*false/gi,
        'SSL explicitly disabled for database connection',
        'Enable SSL for database connections',
        FIXES.enableSsl
      ),
      createPattern(
        /sslmode\s*=\s*disable/gi,
        'PostgreSQL SSL mode disabled',
        'Enable SSL mode',
        FIXES.sslModeRequire
      )
    ]
  ),

  // DB-SEC-003: Credentials in logs
  createDbRule('DB-SEC-003', 'credentials-in-logs', 'critical',
    'Database credentials may be logged', [
      createPattern(
        /console\.(log|debug|info|warn|error)\s*\([^)]*(?:password|credential|secret|connectionString|DATABASE_URL)/gi,
        'Potential credential logging detected',
        'Never log credentials',
        FIXES.sanitizeDbConfig
      ),
      createPattern(
        /logger\.(log|debug|info|warn|error)\s*\([^)]*(?:password|credential|secret|connectionString)/gi,
        'Potential credential logging via logger',
        'Sanitize logs before output',
        FIXES.sanitizeLogger
      )
    ]
  ),

  // DB-SEC-004: Missing connection pool
  createDbRule('DB-SEC-004', 'missing-connection-pool', 'info',
    'Database connection without pooling configuration', [
      createPattern(
        /new\s+(?:Pool|Client)\s*\(\s*\{[^}]*\}\s*\)/gi,
        'Database client - ensure connection pooling is configured',
        'Configure connection pooling',
        FIXES.connectionPooling
      )
    ]
  ),

  // DB-SEC-005: Exposed error details
  createDbRule('DB-SEC-005', 'exposed-error-details', 'warning',
    'Database error details may be exposed to clients', [
      createPattern(
        /res\.(?:json|send)\s*\(\s*(?:err|error)\s*\)/gi,
        'Raw error object sent to client - may expose database details',
        'Send sanitized error messages',
        FIXES.sanitizeError
      ),
      createPattern(
        /throw\s+new\s+Error\s*\(\s*(?:err|error)\.message\s*\)/gi,
        'Re-throwing database error message - may leak details',
        'Use generic error messages for clients',
        FIXES.genericError
      )
    ]
  ),

  // DB-SEC-006: .env file committed (custom detector)
  {
    id: 'DB-SEC-006',
    name: 'database/env-file-committed',
    severity: 'critical',
    category: 'security',
    description: '.env file should not be committed (check .gitignore)',
    include: ['**/.gitignore'],
    exclude: [],
    detector: (content: string, filePath: string) => {
      const hasEnvIgnore = content.includes('.env') || 
                          content.includes('*.env') ||
                          content.includes('.env.*');
      
      if (!hasEnvIgnore) {
        return [{
          file: filePath,
          line: 1,
          message: '.env not in .gitignore - database credentials may be committed',
          fix: { description: 'Add .env to .gitignore', suggestion: FIXES.gitignoreEnv }
        }];
      }
      return [];
    }
  },

  // DB-SEC-007: Supabase anon key exposure
  createDbRule('DB-SEC-007', 'supabase-anon-key-exposure', 'warning',
    'Supabase anon key used in client-side code', [
      createPattern(
        /SUPABASE_(?:ANON_)?KEY.*=.*['"`]eyJ/gi,
        'Supabase key may be exposed - ensure RLS is enabled',
        'Enable Row Level Security (RLS)',
        FIXES.supabaseRls
      )
    ]
  ),

  // DB-SEC-008: Prisma raw query
  createDbRule('DB-SEC-008', 'prisma-raw-query', 'warning',
    'Prisma raw query - ensure proper parameterization', [
      createPattern(
        /\$queryRaw\s*`[^`]*\$\{/gi,
        'Prisma raw query with template literal - verify parameterization',
        'Use Prisma.sql for parameterized queries',
        FIXES.prismaQueryRaw
      ),
      createPattern(
        /\$executeRaw\s*`[^`]*\$\{/gi,
        'Prisma raw execute with template literal - verify parameterization',
        'Use Prisma.sql for safe queries',
        FIXES.prismaExecuteRaw
      )
    ]
  )
];

export default databaseSecurityRules;

