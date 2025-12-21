// ============================================================================
// DECA TYPES AND CONFIGURATION
// Version: 0.5.0 - Code Intelligence Release
// ============================================================================

/**
 * Security level configuration
 */
export type SecurityLevel = 'legacy' | 'standard' | 'strict';

/**
 * Import extraction method
 */
export type ImportExtractionMethod = 'regex' | 'ast';

/**
 * Sandbox method for isolated AI development
 */
export type SandboxMethod = 'worktree' | 'copy';

/**
 * Orphan detection configuration (v0.5.0)
 */
export interface OrphanDetectionConfig {
  /** Enable orphan file detection */
  enabled: boolean;
  /** Glob patterns to exclude from orphan detection (entry points, etc.) */
  excludePatterns: string[];
  /** Treat orphans as errors instead of warnings */
  treatAsError: boolean;
}

/**
 * Database tracking configuration (v0.5.0)
 */
export interface DatabaseTrackingConfig {
  /** Enable database operation tracking */
  enabled: boolean;
  /** Regex patterns for extracting database operations */
  patterns: {
    /** Pattern for .rpc() calls - captures operation name */
    rpc: string;
    /** Pattern for .from() calls - captures table name */
    table: string;
    /** Pattern for .invoke() calls - captures function name */
    invoke: string;
  };
}

/**
 * External API pattern configuration (v0.5.0)
 */
export interface ExternalApiPattern {
  /** Name of the API (e.g., 'Stripe', 'OpenAI') */
  name: string;
  /** Regex pattern to match API calls */
  pattern: string;
}

/**
 * External API tracking configuration (v0.5.0)
 */
export interface ExternalApiTrackingConfig {
  /** Enable external API tracking */
  enabled: boolean;
  /** API patterns to detect */
  patterns: ExternalApiPattern[];
}

/**
 * Sandbox configuration (v0.5.0)
 */
export interface SandboxConfig {
  /** Enable sandbox mode for AI sessions */
  enabled: boolean;
  /** Sandbox creation method: 'worktree' (git) or 'copy' (directory) */
  method: SandboxMethod;
  /** Automatically cleanup sandbox on session end */
  autoCleanup: boolean;
}

/**
 * Configuration for DECA project scanning
 */
export interface DecaConfig {
  /** Directories to scan for source files. Supports simple paths. */
  sourceRoots: string[];
  
  /** Glob patterns to exclude from scanning */
  exclude: string[];
  
  /** Where to place CONTEXT.yaml files */
  manifestLocation: 'colocated' | 'centralized';
  
  /** Path for centralized manifests (if manifestLocation is 'centralized') */
  manifestPath?: string;
  
  /** Security level: 'legacy' (v0.3 behavior), 'standard' (default), 'strict' (fail on warnings) */
  securityLevel?: SecurityLevel;
  
  /** Import extraction method: 'regex' (fast) or 'ast' (accurate) */
  importExtraction?: ImportExtractionMethod;
  
  /** Require all source files to have manifest coverage */
  requireFullCoverage?: boolean;
  
  // ============================================================================
  // v0.5.0 Configuration Fields
  // ============================================================================
  
  /** Orphan detection settings - detect files never imported */
  orphanDetection?: OrphanDetectionConfig;
  
  /** Threshold for hot file detection (files with N+ dependents) */
  hotFileThreshold?: number;
  
  /** Maximum manifest age in hours before warning */
  maxManifestAge?: number;
  
  /** Database operation tracking (Supabase) */
  databaseTracking?: DatabaseTrackingConfig;
  
  /** External API tracking */
  externalApiTracking?: ExternalApiTrackingConfig;
  
  /** Sandbox mode for safe AI development */
  sandbox?: SandboxConfig;
}

/**
 * Default orphan detection configuration
 */
export const DEFAULT_ORPHAN_DETECTION: OrphanDetectionConfig = {
  enabled: true,
  excludePatterns: [
    '**/pages/**',      // Next.js pages are entry points
    '**/app/**',        // Next.js app router entry points
    '**/main.ts',       // Common entry points
    '**/main.tsx',
    '**/index.ts',      // Root index files
    '**/index.tsx',
    '**/App.tsx',       // React app entry
    '**/App.ts'
  ],
  treatAsError: false
};

/**
 * Default database tracking configuration (Supabase patterns)
 */
export const DEFAULT_DATABASE_TRACKING: DatabaseTrackingConfig = {
  enabled: false,
  patterns: {
    rpc: "\\.rpc\\(['\"`]([^'\"`]+)['\"`]",
    table: "\\.from\\(['\"`]([^'\"`]+)['\"`]",
    invoke: "\\.invoke\\(['\"`]([^'\"`]+)['\"`]"
  }
};

/**
 * Default external API tracking configuration
 */
export const DEFAULT_EXTERNAL_API_TRACKING: ExternalApiTrackingConfig = {
  enabled: false,
  patterns: [
    { name: 'Stripe', pattern: 'api\\.stripe\\.com' },
    { name: 'OpenAI', pattern: 'api\\.openai\\.com' }
  ]
};

/**
 * Default sandbox configuration
 */
export const DEFAULT_SANDBOX: SandboxConfig = {
  enabled: false,
  method: 'worktree',
  autoCleanup: true
};

/**
 * Default configuration used when no deca.config.json exists
 */
export const DEFAULT_CONFIG: DecaConfig = {
  sourceRoots: ['src'],
  exclude: [
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
    '**/__tests__/**',
    '**/__mocks__/**',
    '**/*.d.ts',
    '**/*.stories.ts',
    '**/*.stories.tsx'
  ],
  manifestLocation: 'colocated',
  // v0.5.0 defaults
  orphanDetection: DEFAULT_ORPHAN_DETECTION,
  hotFileThreshold: 5,
  maxManifestAge: 24,
  databaseTracking: DEFAULT_DATABASE_TRACKING,
  externalApiTracking: DEFAULT_EXTERNAL_API_TRACKING,
  sandbox: DEFAULT_SANDBOX
};

/**
 * Common source root directories to auto-detect
 * Checked in order; all existing directories are included
 */
export const AUTO_DETECT_ROOTS = [
  'src',        // Standard React/Vue/Node
  'app',        // Next.js app router
  'lib',        // Common utilities
  'pages',      // Next.js pages router
  'components', // Component libraries
  'features',   // Feature-based architecture
  'modules',    // Module-based architecture
  'packages'    // Monorepo packages (basic support)
];

/**
 * Version constants for DECA
 */
export const DECA_VERSION = '0.5.0';
export const BASELINE_VERSION_CURRENT = '2.4.0';
export const BASELINE_VERSION_MIN_SUPPORTED = '2.0.0';

/**
 * Manifest scope - determines what the manifest covers
 */
export type ManifestScope = 'file' | 'directory';

/**
 * Information about a scanned module
 */
export interface ModuleInfo {
  path: string;
  imports: string[];
  exports: string[];
  type: 'page' | 'component' | 'hook' | 'utility' | 'store' | 'service' | 'module' | 'feature';
}

/**
 * Database operations extracted from a file (v0.5.0)
 */
export interface DatabaseOperations {
  /** RPC function calls */
  rpc: string[];
  /** Table accesses (from queries) */
  table: string[];
  /** Edge function invocations */
  invoke: string[];
}

/**
 * External API call detected in a file (v0.5.0)
 */
export interface ExternalApiCall {
  /** Name of the API (e.g., 'Stripe') */
  name: string;
  /** Matched strings/endpoints */
  matches: string[];
}

/**
 * Parsed manifest structure (v0.5.0)
 */
export interface ParsedManifest {
  module?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;
    files?: string[];
  };
  dependencies?: {
    internal?: string[];
    external?: string[];
  };
  permissions?: {
    allowed_to_modify?: string[];
    requires_approval?: string[];
  };
  constraints?: {
    max_imports?: number;
    max_files?: number;
    forbidden_imports?: string[];
  };
  // v0.5.0 fields
  /** Files that import this module (reverse dependencies) */
  imported_by?: string[];
  /** Database operations per file in this module */
  database_operations?: Record<string, DatabaseOperations>;
  /** External API calls per file in this module */
  external_api_calls?: Record<string, ExternalApiCall[]>;
}

/**
 * Manifest coverage info (for reconciliation)
 */
export interface ManifestCoverage {
  manifestPath: string;
  scope: ManifestScope;
  coveredFiles: string[];
}

/**
 * Mismatch types for reconciliation
 */
export type MismatchType = 
  // v0.4.0 - Core verification
  | 'undeclared_import'      // Import in code not declared in manifest
  | 'unused_declaration'     // Declaration in manifest not used in code
  | 'missing_in_code'        // File declared in manifest doesn't exist
  | 'manifest_tampered'      // Manifest hash changed during session
  | 'baseline_tampered'      // Baseline file was modified outside DECA
  | 'uncovered_file'         // Source file has no manifest coverage
  | 'boundary_violation'     // File modified outside allowed_to_modify
  | 'dangerous_pattern'      // Dangerous runtime pattern detected
  // v0.5.0 - Code intelligence
  | 'orphaned_file'          // File not imported by any other file (dead code)
  | 'broken_import'          // Import references non-existent file
  | 'hot_file_modified'      // High-coupling file was modified
  | 'stale_manifest'         // Manifest references files that no longer exist
  | 'ssot_violation';        // Duplicate database/API operations across files

/**
 * Severity level for mismatches
 */
export type MismatchSeverity = 'error' | 'warning';

/**
 * Get the default severity for a mismatch type
 */
export function getMismatchSeverity(type: MismatchType, strictMode: boolean = false): MismatchSeverity {
  switch (type) {
    // Always errors
    case 'undeclared_import':
    case 'baseline_tampered':
    case 'manifest_tampered':
    case 'broken_import':
      return 'error';
    
    // Errors in strict mode, warnings otherwise
    case 'orphaned_file':
    case 'uncovered_file':
    case 'dangerous_pattern':
    case 'ssot_violation':
      return strictMode ? 'error' : 'warning';
    
    // Usually warnings
    case 'unused_declaration':
    case 'missing_in_code':
    case 'boundary_violation':
    case 'hot_file_modified':
    case 'stale_manifest':
      return 'warning';
    
    default:
      return 'warning';
  }
}

/**
 * Human-readable labels for mismatch types
 */
export const MISMATCH_LABELS: Record<MismatchType, string> = {
  undeclared_import: 'Undeclared Import',
  unused_declaration: 'Unused Declaration',
  missing_in_code: 'Missing in Code',
  manifest_tampered: 'Manifest Tampered',
  baseline_tampered: 'Baseline Tampered',
  uncovered_file: 'Uncovered File',
  boundary_violation: 'Boundary Violation',
  dangerous_pattern: 'Dangerous Pattern',
  orphaned_file: 'Orphaned File',
  broken_import: 'Broken Import',
  hot_file_modified: 'Hot File Modified',
  stale_manifest: 'Stale Manifest',
  ssot_violation: 'SSOT Violation'
};

/**
 * Result of manifest/code reconciliation
 */
export interface ReconcileResult {
  passed: boolean;
  mismatches: Array<{
    file: string;
    type: MismatchType;
    details: string;
  }>;
  warnings?: string[];
}

/**
 * Result of architecture verification
 */
export interface VerifyResult {
  passed: boolean;
  newViolations: Array<{
    rule: string;
    file: string;
    message: string;
  }>;
  baselinedIssues: number;
}

/**
 * Session information
 */
export interface SessionInfo {
  id: string;
  startedAt: string;
  prompt: string;
}

/**
 * Complete session state snapshot for tamper detection
 */
export interface SessionSnapshot {
  id: string;
  startedAt: string;
  manifestHashes: Record<string, string>;
  fileHashes: Record<string, string>;
  importGraph: Record<string, string[]>;
  manifestPermissions?: Array<{ path: string; mode: number }>;
}

/**
 * Result of ending a session
 */
export interface SessionEndResult {
  id: string;
  startedAt: string;
  endedAt: string;
  modifiedFiles: string[];
  violations: string[];
  passed: boolean;
}

/**
 * Sandbox session state (v0.5.0)
 */
export interface SandboxState {
  /** Path to sandbox directory */
  path: string;
  /** Method used to create sandbox */
  method: 'worktree' | 'copy';
  /** Branch name (if worktree method) */
  branch?: string;
  /** Whether sandbox is active */
  active: boolean;
  /** Timestamp when sandbox was created */
  createdAt: string;
}

/**
 * Sandbox diff result
 */
export interface SandboxDiff {
  /** List of changed files */
  changedFiles: string[];
  /** Diff content (git diff format or custom) */
  diff: string;
  /** Summary statistics */
  stats: {
    filesChanged: number;
    insertions: number;
    deletions: number;
  };
}

/**
 * Audit log entry for forensics
 */
export interface AuditLogEntry {
  timestamp: string;
  operation: 'install' | 'reconcile' | 'verify' | 'session_start' | 'session_end' | 'baseline_update' | 'sandbox_create' | 'sandbox_merge' | 'sandbox_discard';
  sessionId?: string;
  result: 'pass' | 'fail' | 'warning';
  details: any;
  violations?: string[];
}

/**
 * Current DECA status in a workspace
 */
export interface StatusInfo {
  installed: boolean;
  hasBaseline: boolean;
  hasSession: boolean;
  sessionId?: string;
  moduleCount: number;
  issueCount: number;
  manifestCount: number;
}

/**
 * Workflow diagram data
 */
export interface WorkflowData {
  mermaid: string;
  nodeContexts: Record<string, any>;
}

/**
 * Baseline file format (v2.4.0 - with code intelligence fields)
 */
export interface BaselineData {
  version: string;
  createdAt: string;
  config: DecaConfig;
  counts: {
    modules: number;
    issues: number;
    manifests: number;
    features?: number;  // Count of directory-scoped manifests
    // v0.5.0 counts
    orphans?: number;   // Count of orphaned files
    hotFiles?: number;  // Count of hot files (high coupling)
  };
  findings: any[];
  modules: string[];
  manifestHashes: Record<string, string>;
  manifestCoverage?: Record<string, string[]>;  // manifest path → covered files
  signature?: string;  // HMAC signature for tamper detection
  // v0.5.0 fields
  /** Timestamp when baseline was last generated (ISO 8601) */
  generatedAt?: string;
  /** Reverse dependency graph: file → files that import it */
  importedBy?: Record<string, string[]>;
  /** Files identified as hot (high coupling) */
  hotFiles?: string[];
}
