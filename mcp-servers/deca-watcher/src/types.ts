/**
 * DECA Watcher Types and Configuration
 */

// ============================================================================
// TYPES
// ============================================================================

export interface MigrationInfo {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  tables: string[];
  timestamp: Date;
  impactAnalyzed: boolean;
}

export interface TableQuery {
  table: string;
  columns: string[];
  operation: 'read' | 'write';
  file: string;
  line: number;
  functionName: string;
}

export interface FieldImpact {
  field: string;
  readBy: Array<{ function: string; file: string; line: number }>;
  writtenBy: Array<{ function: string; file: string; line: number }>;
  affectedFiles: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export const WATCH_PATTERNS = [
  '**/migrations/**/*.{ts,js,sql}',
  '**/db/migrate/**/*.{ts,js,sql,rb}',
  '**/supabase/migrations/**/*.sql',
  '**/prisma/migrations/**/*.sql',
  '**/schema.prisma'
];

export const MIGRATION_KEYWORDS = [
  /ALTER\s+TABLE/i,
  /ADD\s+COLUMN/i,
  /DROP\s+COLUMN/i,
  /RENAME\s+COLUMN/i,
  /CREATE\s+TABLE/i,
  /DROP\s+TABLE/i,
  /createTable/,
  /dropTable/,
  /addColumn/,
  /removeColumn/
];

export const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
export const SOURCE_ROOTS = ['src', 'app', 'pages', 'lib', 'services'];
export const IGNORE_PATTERNS = ['node_modules', '.next', 'dist', '__tests__', '.test.', '.spec.'];

