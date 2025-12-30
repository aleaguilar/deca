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
 * Framework detection for auto-detecting entry points (v0.5.1)
 */
export interface FrameworkPattern {
  /** Framework name */
  name: string;
  /** Entry point patterns (files loaded by framework, not imported) */
  entryPatterns: string[];
  /** Detection file (if exists, framework is detected) */
  detectFile?: string;
}

/**
 * Hot file risk scoring configuration (v0.5.1)
 */
export interface HotFileRiskConfig {
  /** Consider git change frequency in risk score */
  useChangeFrequency: boolean;
  /** Days to look back for change frequency */
  changeWindowDays: number;
  /** Weight for importer count in risk score (0-1) */
  importerWeight: number;
  /** Weight for change frequency in risk score (0-1) */
  changeWeight: number;
}

/**
 * SSOT ownership declaration - declares who "owns" a resource (v0.5.1)
 */
export interface OwnershipDeclaration {
  /** File path that owns these resources (glob pattern) */
  owner: string;
  /** Tables this owner is allowed to access exclusively */
  tables?: string[];
  /** RPC functions this owner is allowed to call exclusively */
  rpc?: string[];
  /** External APIs this owner is allowed to use exclusively */
  apis?: string[];
}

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
  /** Explicit entry points (files that start execution, never imported) */
  entryPoints?: string[];
  /** Auto-detect framework entry points (Next.js, Express, etc.) */
  detectFrameworks?: boolean;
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
  
  // ============================================================================
  // v0.5.1 Configuration Fields - Smarter Detection
  // ============================================================================
  
  /** Hot file risk scoring configuration */
  hotFileRisk?: HotFileRiskConfig;
  
  /** SSOT ownership declarations - who owns what resources */
  ownership?: OwnershipDeclaration[];
}

/**
 * Known framework patterns for auto-detecting entry points
 */
export const FRAMEWORK_PATTERNS: FrameworkPattern[] = [
  {
    name: 'Next.js (App Router)',
    entryPatterns: ['**/app/**/page.{ts,tsx}', '**/app/**/layout.{ts,tsx}', '**/app/**/route.{ts,tsx}'],
    detectFile: 'next.config.js'
  },
  {
    name: 'Next.js (Pages Router)',
    entryPatterns: ['**/pages/**/*.{ts,tsx}', '!**/pages/_*.{ts,tsx}'],
    detectFile: 'next.config.js'
  },
  {
    name: 'Express/Node',
    entryPatterns: ['**/server.{ts,js}', '**/index.{ts,js}', '**/app.{ts,js}'],
    detectFile: undefined  // No single detect file
  },
  {
    name: 'Vite',
    entryPatterns: ['**/main.{ts,tsx}', '**/index.html'],
    detectFile: 'vite.config.ts'
  },
  {
    name: 'React Scripts (CRA)',
    entryPatterns: ['**/index.{ts,tsx}', '**/App.{ts,tsx}'],
    detectFile: undefined
  }
];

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
  treatAsError: false,
  entryPoints: [],        // User can add explicit entry points
  detectFrameworks: true  // Auto-detect framework entry points
};

/**
 * Default hot file risk configuration
 */
export const DEFAULT_HOT_FILE_RISK: HotFileRiskConfig = {
  useChangeFrequency: true,
  changeWindowDays: 30,
  importerWeight: 0.4,
  changeWeight: 0.6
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
  // Auto-detected: src, app, lib, pages, components, features, modules, packages
  sourceRoots: ['src'],
  exclude: [
    // Test files - verify code, don't affect production
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
    '**/__tests__/**',
    '**/__mocks__/**',
    
    // Type definitions - meta, no runtime impact
    '**/*.d.ts',
    
    // Storybook - documentation, not production
    '**/*.stories.ts',
    '**/*.stories.tsx',
    
    // Config files - tooling, not app code
    '**/*.config.ts',
    '**/*.config.js',
    
    // Scripts folder - developer tools, not production
    '**/scripts/**',
    
    // Build output - generated, not source
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/out/**',
    
    // Dependencies - external code
    '**/node_modules/**',
    
    // Hidden directories - git, IDE, etc.
    '**/.*/**',
    
    // Examples/templates - demos, not production
    '**/examples/**',
    '**/templates/**',
    
    // Documentation
    '**/docs/**'
  ],
  manifestLocation: 'colocated',
  // v0.5.0 defaults
  orphanDetection: DEFAULT_ORPHAN_DETECTION,
  hotFileThreshold: 5,
  maxManifestAge: 24,
  databaseTracking: DEFAULT_DATABASE_TRACKING,
  externalApiTracking: DEFAULT_EXTERNAL_API_TRACKING,
  sandbox: DEFAULT_SANDBOX,
  // v0.5.1 - Smarter detection
  hotFileRisk: DEFAULT_HOT_FILE_RISK,
  ownership: []  // User declares ownership in config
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
export const DECA_VERSION = '0.7.0';
export const BASELINE_VERSION_CURRENT = '2.7.0';
export const BASELINE_VERSION_MIN_SUPPORTED = '2.0.0';
export const DEVLOG_VERSION = '1.0.0';

/**
 * Manifest scope - determines what the manifest covers
 */
export type ManifestScope = 'file' | 'directory';

/**
 * Exported function information (v0.5.3)
 */
export interface ExportedFunction {
  name: string;
  async: boolean;
  /** Parameters with types if available */
  params?: string[];
  /** Return type if available */
  returnType?: string;
}

/**
 * Exported component information (v0.5.3)
 */
export interface ExportedComponent {
  name: string;
  /** Props interface name or inline props */
  props?: string[];
  /** Whether it's a default export */
  isDefault?: boolean;
}

/**
 * Exported hook information (v0.5.3)
 */
export interface ExportedHook {
  name: string;
  /** Parameters */
  params?: string[];
  /** Return values/type */
  returns?: string;
}

/**
 * Exported type/interface information (v0.5.3)
 */
export interface ExportedType {
  name: string;
  kind: 'type' | 'interface' | 'enum' | 'class';
}

/**
 * API endpoint information (v0.5.3)
 */
export interface EndpointInfo {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'ALL';
  path: string;
  handler?: string;
}

/**
 * Enhanced exports structure (v0.5.3)
 */
export interface ModuleExports {
  /** Exported functions */
  functions: ExportedFunction[];
  /** Exported React/Vue components */
  components: ExportedComponent[];
  /** Exported custom hooks (use*) */
  hooks: ExportedHook[];
  /** Exported types/interfaces */
  types: ExportedType[];
  /** Exported constants */
  constants: string[];
  /** Raw export names (fallback) */
  raw: string[];
}

/**
 * Database usage in a module (v0.5.3)
 */
export interface ModuleDatabaseUsage {
  /** Tables accessed */
  tables: string[];
  /** RPC functions called */
  rpc: string[];
  /** Operations performed */
  operations: Array<{
    type: 'select' | 'insert' | 'update' | 'delete' | 'upsert' | 'rpc' | 'invoke';
    target: string;
  }>;
}

/**
 * Environment variables used in a module (v0.5.3)
 */
export interface EnvVarUsage {
  name: string;
  /** Whether it's required (no fallback) */
  required: boolean;
}

/**
 * Information about a scanned module (enhanced v0.5.3)
 */
export interface ModuleInfo {
  path: string;
  imports: string[];
  /** Legacy simple exports list */
  exports: string[];
  type: 'page' | 'component' | 'hook' | 'utility' | 'store' | 'service' | 'module' | 'feature' | 'api';
  
  // v0.5.3: Enhanced metadata
  /** Detailed export information */
  exportDetails?: ModuleExports;
  /** API endpoints defined (for route files) */
  endpoints?: EndpointInfo[];
  /** Database operations */
  database?: ModuleDatabaseUsage;
  /** Environment variables used */
  envVars?: EnvVarUsage[];
  /** External API calls made */
  externalApis?: Array<{
    api: string;
    endpoints: string[];
  }>;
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
  // Legacy single-module format
  module?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;
    files?: string[];
  };
  
  // v0.5.2: New directory-level metadata
  directory?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;
  };
  
  // v0.5.2: Per-file modules array (for precise traceability)
  modules?: Array<{
    path: string;
    type?: string;
    dependencies?: {
      internal?: string[];
      external?: string[];
    };
  }>;
  
  // Legacy aggregate dependencies (for old format)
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
  | 'ssot_violation'         // Duplicate database/API operations across files
  // v0.6.0 - Full metadata verification
  | 'export_mismatch'        // Export declared in manifest but not in code
  | 'undeclared_export'      // Export in code but not declared in manifest
  | 'undeclared_env_var';    // Env var used but not declared in manifest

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
    case 'export_mismatch':      // v0.6.0
    case 'undeclared_export':    // v0.6.0
    case 'undeclared_env_var':   // v0.6.0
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
  ssot_violation: 'SSOT Violation',
  // v0.6.0
  export_mismatch: 'Export Mismatch',
  undeclared_export: 'Undeclared Export',
  undeclared_env_var: 'Undeclared Env Var'
};

/**
 * Options for reconcile operation (allows overrides without modifying config file)
 */
export interface ReconcileOptions {
  /** Override security level for this reconcile run only */
  securityLevel?: SecurityLevel;
}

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
  /** Unique session ID in format: YYYYMMDD_HHMMSS_XXXX (like migrations) */
  id: string;
  /** Sequence number for this day (001, 002, etc.) */
  sequence?: number;
  /** ISO timestamp when session started */
  startedAt: string;
  /** Human-readable description of what was worked on */
  description?: string;
  /** Git branch at session start */
  branch?: string;
  /** Git commit hash at session start */
  baseCommit?: string;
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
  operation: 'install' | 'update' | 'reconcile' | 'verify' | 'session_start' | 'session_end' | 'baseline_update' | 'sandbox_create' | 'sandbox_merge' | 'sandbox_discard';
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
/**
 * Detailed module metadata stored in baseline (v0.6.0)
 * Mirrors what's declared in CONTEXT.yaml for verification
 */
export interface BaselineModuleDetail {
  path: string;
  type: string;
  /** Exports declared by this module */
  exports?: {
    functions?: string[];
    components?: string[];
    hooks?: string[];
    types?: string[];
    constants?: string[];
  };
  /** Dependencies (imports) */
  dependencies?: {
    internal?: string[];
    external?: string[];
  };
  /** Environment variables used */
  envVars?: string[];
  /** API endpoints defined */
  endpoints?: Array<{ method: string; path: string }>;
  /** Database tables/RPCs accessed */
  database?: {
    tables?: string[];
    rpc?: string[];
  };
  /** External APIs called */
  externalApis?: string[];
}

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
    // v0.6.0 counts
    exports?: number;   // Total exports across all modules
    envVars?: number;   // Total env vars used
    endpoints?: number; // Total API endpoints
  };
  findings: any[];
  modules: string[];
  /** v0.6.0: Detailed module metadata for full verification */
  moduleDetails?: Record<string, BaselineModuleDetail>;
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
  // v0.6.0 fields
  /** Analysis tools used for manifest generation */
  toolsUsed?: string[];
}

// ============================================================================
// WORKFLOW TYPES (v0.7.0 - Data Lineage & Workflow Tracing)
// ============================================================================

/**
 * Layer in the application stack (bottom to top)
 */
export type WorkflowLayer = 'table' | 'view' | 'api' | 'function' | 'input';

/**
 * Column-level field reference
 */
export interface FieldReference {
  /** Table name */
  table: string;
  /** Column names */
  columns: string[];
}

/**
 * Return type shape for a function
 */
export interface ReturnShape {
  /** TypeScript type name */
  type: string;
  /** Fields in the returned object */
  fields: Record<string, string>;
}

/**
 * Data contract for a workflow step
 */
export interface StepDataContract {
  /** Fields read from database */
  reads: FieldReference[];
  /** What this step receives from previous steps */
  receives?: string[];
  /** What this step returns */
  returns: ReturnShape;
  /** Fields written to database */
  writes: FieldReference[];
}

/**
 * A single step in a workflow
 */
export interface WorkflowStep {
  /** Execution order (1-based) */
  order: number;
  /** Function name */
  function: string;
  /** Human-readable label */
  label: string;
  /** Description of what this step does */
  description?: string;
  /** File path where function is defined */
  file?: string;
  /** Line number in file */
  line?: number;
  /** Whether this is a critical/key function */
  isCritical?: boolean;
  /** Data contract */
  data: StepDataContract;
  /** Functions this step calls */
  calls?: string[];
}

/**
 * Workflow trigger (how the workflow is initiated)
 */
export interface WorkflowTrigger {
  /** Type of trigger */
  type: 'page' | 'api' | 'webhook' | 'job' | 'event';
  /** Route or endpoint */
  route?: string;
  /** File path */
  file?: string;
  /** Action/handler name */
  action?: string;
}

/**
 * Workflow result (output to user or system)
 */
export interface WorkflowResult {
  /** Type of result */
  type: 'render' | 'response' | 'event' | 'write';
  /** Component or handler */
  component?: string;
  /** File path */
  file?: string;
  /** Fields displayed/returned */
  displays?: string[];
}

/**
 * Complete workflow definition
 */
export interface WorkflowDefinition {
  /** Unique workflow ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Description of what this workflow does */
  description?: string;
  /** Entry function name */
  entryFunction: string;
  /** How the workflow is triggered */
  trigger?: WorkflowTrigger;
  /** Ordered execution steps */
  steps: WorkflowStep[];
  /** Workflow output */
  result?: WorkflowResult;
}

/**
 * Field-level lineage tracking
 */
export interface FieldLineage {
  /** Field identifier (table.column) */
  field: string;
  /** Functions that read this field */
  readBy: string[];
  /** Functions that write this field */
  writtenBy: string[];
  /** Fields this flows into */
  flowsTo: string[];
  /** Workflows that use this field */
  workflows: string[];
}

/**
 * Impact analysis result
 */
export interface ImpactAnalysis {
  /** Target being analyzed */
  target: string;
  /** Type of target */
  targetType: 'table' | 'field' | 'function' | 'file' | 'workflow';
  /** Feature path (workflow hierarchy) */
  featurePath?: string[];
  /** Upstream dependencies (what depends on this) */
  upstream: {
    files: string[];
    functions: string[];
    workflows: string[];
  };
  /** Downstream dependencies (what this depends on) */
  downstream: {
    files: string[];
    tables: string[];
    fields: string[];
    apis: string[];
  };
  /** Risk assessment */
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  /** Number of affected items */
  affectedCount: number;
}

/**
 * Workflow graph node for visualization
 */
export interface WorkflowGraphNode {
  /** Unique node ID */
  id: string;
  /** Layer in the stack */
  layer: WorkflowLayer;
  /** Display name */
  name: string;
  /** File path (for agent view) */
  file?: string;
  /** Whether this is a critical node */
  isCritical?: boolean;
  /** Node metadata */
  metadata?: Record<string, any>;
}

/**
 * Workflow graph edge
 */
export interface WorkflowGraphEdge {
  /** Source node ID */
  from: string;
  /** Target node ID */
  to: string;
  /** Edge label */
  label?: string;
  /** Data being passed */
  data?: string[];
  /** Edge type */
  type: 'navigation' | 'call' | 'read' | 'write' | 'flow';
}

/**
 * Complete workflow graph
 */
export interface WorkflowGraph {
  /** All nodes in the graph */
  nodes: Map<string, WorkflowGraphNode>;
  /** All edges in the graph */
  edges: WorkflowGraphEdge[];
  /** Entry point node ID */
  entryPoint?: string;
}

/**
 * Workflow CONTEXT.yaml extension
 */
export interface WorkflowManifest {
  /** Workflow definitions in this module */
  workflows?: WorkflowDefinition[];
  /** Function-level data access declarations */
  dataAccess?: Record<string, {
    description?: string;
    reads?: FieldReference[];
    returns?: ReturnShape;
    writes?: FieldReference[];
  }>;
}

/**
 * Extended ParsedManifest with workflow support
 */
export interface ParsedManifestWithWorkflows extends ParsedManifest {
  /** Workflow definitions */
  workflows?: WorkflowDefinition[];
  /** Function data access declarations */
  dataAccess?: Record<string, {
    description?: string;
    reads?: FieldReference[];
    returns?: ReturnShape;
    writes?: FieldReference[];
  }>;
}

/**
 * Workflow generation options
 */
export interface WorkflowGenerateOptions {
  /** Output directory */
  outputDir?: string;
  /** Starting point for trace */
  startFrom?: string;
  /** Direction of trace */
  direction?: 'up' | 'down' | 'both';
  /** Output format */
  format?: 'user' | 'agent' | 'both';
  /** Include Mermaid diagrams */
  includeDiagrams?: boolean;
}

/**
 * Workflow output files
 */
export interface WorkflowOutput {
  /** User-friendly markdown */
  userMd: string;
  /** Technical YAML for AI agents */
  agentYaml: string;
  /** Mermaid diagram source */
  mermaid: string;
}

// ============================================================================
// DEV_LOG TYPES (v0.7.0 - Session Continuity)
// ============================================================================

/**
 * Session category - what type of work is being done
 */
export type SessionCategory = 
  | 'feature'   // New functionality
  | 'upgrade'   // Improvements to existing code
  | 'debug'     // Bug fixes
  | 'refactor'  // Code restructuring
  | 'fix'       // Quick patches
  | 'plan'      // Architecture planning
  | 'docs';     // Documentation

/**
 * PRD (Product Requirements Document) generated at session start
 */
export interface DevLogPRD {
  /** High-level goal for this session */
  goal: string;
  /** Specific criteria that must be met */
  acceptance_criteria: string[];
  /** Modules that will be affected */
  affected_modules: string[];
  /** Optional constraints or limitations */
  constraints?: string[];
}

/**
 * Task created from PRD via taskmaster
 */
export interface DevLogTask {
  /** Unique task ID (format: TASK-XXXXXX) */
  id: string;
  /** Task description */
  title: string;
  /** Current status */
  status: 'pending' | 'in-progress' | 'complete' | 'blocked';
  /** Files that were changed for this task */
  files_changed?: string[];
  /** If blocked, which task ID blocks this */
  blocked_by?: string;
}

/**
 * A single coding session entry
 */
export interface DevLogSession {
  /** Session ID (format: YYYYMMDD_HHMMSS_XXXX) */
  id: string;
  /** Date of session (YYYY-MM-DD) */
  date: string;
  /** Type of work */
  category: SessionCategory;
  /** Brief description of what was worked on */
  description: string;
  /** Which AI agent worked on this (optional) */
  agent?: string;
  
  /** PRD generated at session start */
  prd?: DevLogPRD;
  
  /** Tasks broken down from PRD */
  tasks?: DevLogTask[];
  
  /** Agent's reasoning and observations during the session */
  reasoning?: string;
  
  /** Notes for the next session/agent */
  handoff_notes?: string;
  
  /** Session outcome */
  outcome?: {
    /** Did reconcile pass at session end */
    reconcile_passed: boolean;
    /** Number of files added */
    files_added: number;
    /** Number of files modified */
    files_modified: number;
    /** Were tests passing (if applicable) */
    tests_passing?: boolean;
  };
}

/**
 * Architecture decision record
 */
export interface DevLogDecision {
  /** When the decision was made */
  date: string;
  /** The decision that was made */
  decision: string;
  /** Why this decision was made */
  rationale: string;
  /** Other options that were considered */
  alternatives_considered?: string[];
  /** Session ID where decision was made (optional) */
  session_id?: string;
}

/**
 * Technical debt / known issue
 */
export interface DevLogDebt {
  /** Unique ID (format: DEBT-XXX) */
  id: string;
  /** How critical is this */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** Description of the issue */
  description: string;
  /** Session where this was identified */
  added_session: string;
  /** Suggested way to fix */
  suggested_fix?: string;
  /** Session where this was resolved (if resolved) */
  resolved_session?: string;
}

/**
 * Roadmap item for future work
 */
export interface DevLogRoadmapItem {
  /** Priority level */
  priority: 'high' | 'medium' | 'low';
  /** Feature or improvement to add */
  feature: string;
  /** Additional notes */
  notes?: string;
  /** Target session category */
  category?: SessionCategory;
}

/**
 * Module state in DEV_LOG
 */
export interface DevLogModuleState {
  /** Current development status */
  status: 'stable' | 'in-progress' | 'needs-review' | 'deprecated';
  /** Semantic version (optional) */
  version?: string;
  /** Last updated timestamp (ISO 8601) */
  last_updated: string;
  /** Human-readable description of current state */
  description: string;
}

/**
 * Complete DEV_LOG structure
 */
export interface DevLog {
  /** Module identification */
  module: {
    /** Path to the module directory */
    path: string;
    /** Human-readable name */
    name: string;
    /** Team or person who owns this module */
    owner?: string;
  };
  
  /** Current state of the module */
  current_state: DevLogModuleState;
  
  /** Session history (append-only) */
  sessions: DevLogSession[];
  
  /** Architecture decisions */
  decisions?: DevLogDecision[];
  
  /** Known issues and tech debt */
  known_issues?: DevLogDebt[];
  
  /** Future plans */
  roadmap?: DevLogRoadmapItem[];
}

/**
 * Options for starting a session with DEV_LOG integration
 */
export interface DevLogSessionOptions {
  /** Session description */
  description?: string;
  /** Session category */
  category?: SessionCategory;
  /** Use sandbox mode */
  sandbox?: boolean;
  /** Agent name (for tracking) */
  agent?: string;
}

/**
 * Result of reading DEV_LOG for session context
 */
export interface DevLogContext {
  /** Last session's handoff notes */
  handoff_notes?: string;
  /** Known issues to be aware of */
  known_issues: DevLogDebt[];
  /** Roadmap items (prioritized) */
  roadmap: DevLogRoadmapItem[];
  /** Recent decisions for context */
  recent_decisions: DevLogDecision[];
  /** Number of previous sessions */
  session_count: number;
}
