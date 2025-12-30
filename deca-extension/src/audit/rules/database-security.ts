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

import { AuditRule } from '../types';

const CODE_FILES = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];
const EXCLUDE_PATTERNS = [
  '**/*.test.*', 
  '**/*.spec.*', 
  '**/__tests__/**', 
  '**/node_modules/**',
  '**/*.d.ts',
  '**/audit/rules/**'  // Don't flag our own detection patterns
];

export const databaseSecurityRules: AuditRule[] = [
  {
    id: 'DB-SEC-001',
    name: 'database/hardcoded-credentials',
    severity: 'critical',
    category: 'security',
    description: 'Hardcoded database credentials detected',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /(?:password|passwd|pwd)\s*[:=]\s*['"`][^'"`]{4,}['"`]/gi,
        message: 'Hardcoded password detected - use environment variables',
        fix: {
          description: 'Move credentials to environment variables',
          suggestion: `// Instead of hardcoded password:
// password: 'mysecretpassword'

// Use environment variables:
password: process.env.DB_PASSWORD

// And set in .env (add .env to .gitignore):
// DB_PASSWORD=mysecretpassword`
        }
      },
      {
        pattern: /(?:mongodb|postgres|mysql|redis):\/\/[^:]+:[^@]+@/gi,
        message: 'Database connection string with embedded credentials',
        fix: {
          description: 'Use environment variable for connection string',
          suggestion: `// Instead of hardcoded connection string:
// const uri = 'mongodb://user:password@host:27017/db';

// Use environment variable:
const uri = process.env.DATABASE_URL;

// Or construct from parts:
const uri = \`mongodb://\${process.env.DB_USER}:\${process.env.DB_PASSWORD}@\${process.env.DB_HOST}:\${process.env.DB_PORT}/\${process.env.DB_NAME}\`;`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-002',
    name: 'database/missing-ssl',
    severity: 'warning',
    category: 'security',
    description: 'Database connection without SSL/TLS',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /ssl\s*:\s*false/gi,
        message: 'SSL explicitly disabled for database connection',
        fix: {
          description: 'Enable SSL for database connections',
          suggestion: `// Enable SSL:
ssl: {
  rejectUnauthorized: process.env.NODE_ENV === 'production'
}

// Or for PostgreSQL:
ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false`
        }
      },
      {
        pattern: /sslmode\s*=\s*disable/gi,
        message: 'PostgreSQL SSL mode disabled',
        fix: {
          description: 'Enable SSL mode',
          suggestion: `// Use sslmode=require or sslmode=verify-full in production
sslmode=require`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-003',
    name: 'database/credentials-in-logs',
    severity: 'critical',
    category: 'security',
    description: 'Database credentials may be logged',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /console\.(log|debug|info|warn|error)\s*\([^)]*(?:password|credential|secret|connectionString|DATABASE_URL)/gi,
        message: 'Potential credential logging detected',
        fix: {
          description: 'Never log credentials',
          suggestion: `// Instead of logging the full config:
// console.log('DB config:', config);

// Log sanitized version:
console.log('DB config:', {
  host: config.host,
  port: config.port,
  database: config.database,
  // Never log: password, connectionString
});`
        }
      },
      {
        pattern: /logger\.(log|debug|info|warn|error)\s*\([^)]*(?:password|credential|secret|connectionString)/gi,
        message: 'Potential credential logging via logger',
        fix: {
          description: 'Sanitize logs before output',
          suggestion: `// Create a sanitizer for database configs:
function sanitizeDbConfig(config) {
  const { password, ...safe } = config;
  return { ...safe, password: '***' };
}

logger.info('DB config:', sanitizeDbConfig(config));`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-004',
    name: 'database/missing-connection-pool',
    severity: 'info',
    category: 'security',
    description: 'Database connection without pooling configuration',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /new\s+(?:Pool|Client)\s*\(\s*\{[^}]*\}\s*\)/gi,
        message: 'Database client - ensure connection pooling is configured',
        fix: {
          description: 'Configure connection pooling',
          suggestion: `// PostgreSQL with pg:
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
});`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-005',
    name: 'database/exposed-error-details',
    severity: 'warning',
    category: 'security',
    description: 'Database error details may be exposed to clients',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /res\.(?:json|send)\s*\(\s*(?:err|error)\s*\)/gi,
        message: 'Raw error object sent to client - may expose database details',
        fix: {
          description: 'Send sanitized error messages',
          suggestion: `// Instead of sending raw errors:
// res.json(err);

// Send sanitized error:
if (process.env.NODE_ENV === 'production') {
  res.status(500).json({ error: 'Internal server error' });
} else {
  res.status(500).json({ error: err.message });
}

// Log full error server-side:
console.error('Database error:', err);`
        }
      },
      {
        pattern: /throw\s+new\s+Error\s*\(\s*(?:err|error)\.message\s*\)/gi,
        message: 'Re-throwing database error message - may leak details',
        fix: {
          description: 'Use generic error messages for clients',
          suggestion: `// Don't expose database errors:
// throw new Error(err.message);

// Use generic message:
console.error('Database operation failed:', err);
throw new Error('Operation failed');`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-006',
    name: 'database/env-file-committed',
    severity: 'critical',
    category: 'security',
    description: '.env file should not be committed (check .gitignore)',
    include: ['**/.gitignore'],
    exclude: [],
    detector: (content: string, filePath: string) => {
      // Check if .env is in gitignore
      const hasEnvIgnore = content.includes('.env') || 
                          content.includes('*.env') ||
                          content.includes('.env.*');
      
      if (!hasEnvIgnore) {
        return [{
          file: filePath,
          line: 1,
          message: '.env not in .gitignore - database credentials may be committed',
          fix: {
            description: 'Add .env to .gitignore',
            suggestion: `# Add to .gitignore:
.env
.env.*
.env.local
.env.*.local`
          }
        }];
      }
      return [];
    }
  },
  {
    id: 'DB-SEC-007',
    name: 'database/supabase-anon-key-exposure',
    severity: 'warning',
    category: 'security',
    description: 'Supabase anon key used in client-side code',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /SUPABASE_(?:ANON_)?KEY.*=.*['"`]eyJ/gi,
        message: 'Supabase key may be exposed - ensure RLS is enabled',
        fix: {
          description: 'Enable Row Level Security (RLS)',
          suggestion: `// Supabase anon key is meant to be public, BUT:
// 1. ALWAYS enable Row Level Security (RLS) on tables
// 2. Never expose service_role key
// 3. Use RLS policies to restrict access

// Example RLS policy:
-- Enable RLS
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

-- Allow users to read only their own posts
CREATE POLICY "Users can read own posts"
ON posts FOR SELECT
USING (auth.uid() = user_id);`
        }
      }
    ]
  },
  {
    id: 'DB-SEC-008',
    name: 'database/prisma-raw-query',
    severity: 'warning',
    category: 'security',
    description: 'Prisma raw query - ensure proper parameterization',
    include: CODE_FILES,
    exclude: EXCLUDE_PATTERNS,
    patterns: [
      {
        pattern: /\$queryRaw\s*`[^`]*\$\{/gi,
        message: 'Prisma raw query with template literal - verify parameterization',
        fix: {
          description: 'Use Prisma.sql for parameterized queries',
          suggestion: `// Instead of string interpolation:
// prisma.$queryRaw\`SELECT * FROM users WHERE id = \${userId}\`

// Use Prisma.sql for safe parameterization:
import { Prisma } from '@prisma/client';
await prisma.$queryRaw(
  Prisma.sql\`SELECT * FROM users WHERE id = \${userId}\`
);

// This properly escapes the parameter`
        }
      },
      {
        pattern: /\$executeRaw\s*`[^`]*\$\{/gi,
        message: 'Prisma raw execute with template literal - verify parameterization',
        fix: {
          description: 'Use Prisma.sql for safe queries',
          suggestion: `// Use Prisma.sql for safe parameterization:
await prisma.$executeRaw(
  Prisma.sql\`UPDATE users SET name = \${name} WHERE id = \${id}\`
);`
        }
      }
    ]
  }
];

export default databaseSecurityRules;

