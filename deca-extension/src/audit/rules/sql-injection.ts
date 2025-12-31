/**
 * SQL Injection Detection Rules
 * 
 * Detects common SQL injection vulnerabilities:
 * - String concatenation in queries
 * - Template literals with variables in SQL
 * - Missing parameterized queries
 */

import { AuditRule } from '../types';

// Common exclusion pattern for test files and analysis code
// DECA is a code analysis tool - it does NOT connect to databases or execute SQL.
// These exclusions prevent false positives on error messages and detection patterns.
const TEST_FILE_EXCLUSIONS = [
  '**/*.test.ts',
  '**/*.test.js',
  '**/*.spec.ts',
  '**/*.spec.js',
  '**/__tests__/**',
  '**/audit/rules/**',   // Audit rules contain pattern examples
  '**/analyzer.ts',      // Code analyzer uses regex to DETECT SQL, not execute it
  '**/validator.ts',     // Validator generates error messages mentioning tables
  '**/verify-ai-work.ts', // Verification generates messages mentioning tables
  '**/deca-workflow*.ts', // Workflow analysis code
  '**/cli.ts',           // CLI generates log messages, not SQL
  '**/DecaEngine.ts'     // Engine contains error messages, not SQL
];

export const sqlInjectionRules: AuditRule[] = [
  {
    id: 'SQL-001',
    name: 'sql-injection/string-concat',
    severity: 'critical',
    category: 'security',
    description: 'SQL query built with string concatenation is vulnerable to injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: TEST_FILE_EXCLUSIONS,
    patterns: [
      {
        // String containing SQL keywords followed by concatenation
        // Matches: "SELECT * FROM users WHERE id = " + userId
        pattern: /['"`][^'"`]*(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|AND|OR)[^'"`]*['"`]\s*\+\s*\w+/gi,
        message: 'SQL query uses string concatenation with variable',
        fix: {
          description: 'Use parameterized queries instead of string concatenation',
          suggestion: `// Instead of:
const query = "SELECT * FROM users WHERE id = " + userId;

// Use parameterized query:
const query = "SELECT * FROM users WHERE id = ?";
db.execute(query, [userId]);`
        }
      },
      {
        // Variable + string containing SQL keyword
        pattern: /\w+\s*\+\s*['"`][^'"`]*(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|AND|OR)/gi,
        message: 'Variable concatenated with SQL query string',
        fix: {
          description: 'Use parameterized queries',
          suggestion: 'Use prepared statements or parameterized queries'
        }
      },
      {
        // Common pattern: db.query/execute with concatenation
        pattern: /\.(?:query|execute)\s*\(\s*['"`][^'"`]*(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|AND|OR)[^'"`]*['"`]\s*\+/gi,
        message: 'Database query with string concatenation',
        fix: {
          description: 'Use parameterized queries',
          suggestion: 'Use prepared statements with placeholders'
        }
      }
    ]
  },
  {
    id: 'SQL-002',
    name: 'sql-injection/template-literal',
    severity: 'critical',
    category: 'security',
    description: 'SQL query with template literal interpolation is vulnerable to injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: TEST_FILE_EXCLUSIONS,
    patterns: [
      {
        // Template literal with ${} in SQL context
        pattern: /(?:query|sql|execute|raw)\s*\(\s*`[^`]*\$\{[^}]+\}[^`]*`/gi,
        message: 'Template literal with variable interpolation in SQL query',
        fix: {
          description: 'Use parameterized queries instead of template literals',
          suggestion: `// Instead of:
db.query(\`SELECT * FROM users WHERE id = \${userId}\`);

// Use:
db.query('SELECT * FROM users WHERE id = $1', [userId]);`
        }
      },
      {
        // Backtick SQL with interpolation
        pattern: /`\s*(?:SELECT|INSERT|UPDATE|DELETE)\s+[^`]*\$\{[^}]+\}[^`]*`/gi,
        message: 'SQL statement in template literal with interpolation',
        fix: {
          description: 'Replace with parameterized query',
          suggestion: 'Use $1, $2, ? placeholders and pass values as array'
        }
      }
    ]
  },
  {
    id: 'SQL-003',
    name: 'sql-injection/raw-query',
    severity: 'warning',
    category: 'security',
    description: 'Raw SQL query detected - ensure parameterization',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: TEST_FILE_EXCLUSIONS,
    patterns: [
      {
        // .raw() or $queryRaw methods
        pattern: /\.\s*(?:raw|queryRaw|executeRaw)\s*\(/gi,
        message: 'Raw SQL method detected - verify parameterization',
        fix: {
          description: 'Ensure raw queries use parameterization',
          suggestion: `// For Prisma:
prisma.$queryRaw\`SELECT * FROM users WHERE id = \${Prisma.sql\`\${userId}\`}\`

// Or use tagged template:
prisma.$queryRaw(Prisma.sql\`SELECT * FROM users WHERE id = \${userId}\`)`
        }
      }
    ]
  },
  {
    id: 'SQL-004',
    name: 'sql-injection/dynamic-table',
    severity: 'critical',
    category: 'security',
    description: 'Dynamic table/column name in SQL is dangerous',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: TEST_FILE_EXCLUSIONS,
    patterns: [
      {
        // FROM ${tableName} or INTO ${table}
        pattern: /(?:FROM|INTO|UPDATE|TABLE)\s*[`'"]\s*\$\{[^}]+\}/gi,
        message: 'Dynamic table name in SQL - cannot be parameterized',
        fix: {
          description: 'Whitelist allowed table names',
          suggestion: `// Validate against whitelist:
const ALLOWED_TABLES = ['users', 'posts', 'comments'];
if (!ALLOWED_TABLES.includes(tableName)) {
  throw new Error('Invalid table name');
}`
        }
      }
    ]
  },
  {
    id: 'SQL-005',
    name: 'sql-injection/order-by',
    severity: 'warning',
    category: 'security',
    description: 'Dynamic ORDER BY clause can lead to injection',
    include: ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'],
    exclude: TEST_FILE_EXCLUSIONS,
    patterns: [
      {
        pattern: /ORDER\s+BY\s*[`'"]*\$\{[^}]+\}|ORDER\s+BY\s*['"`]\s*\+\s*\w+/gi,
        message: 'Dynamic ORDER BY clause - cannot use parameters',
        fix: {
          description: 'Whitelist allowed column names for sorting',
          suggestion: `const ALLOWED_SORT_COLUMNS = ['name', 'created_at', 'id'];
const ALLOWED_DIRECTIONS = ['ASC', 'DESC'];

if (!ALLOWED_SORT_COLUMNS.includes(sortColumn)) {
  throw new Error('Invalid sort column');
}`
        }
      }
    ]
  }
];

export default sqlInjectionRules;
