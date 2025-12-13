// ============================================================================
// DECA TYPES AND CONFIGURATION
// Version: 0.4.0 - Security Hardening Release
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
}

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
  manifestLocation: 'colocated'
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
export const DECA_VERSION = '0.4.0';
export const BASELINE_VERSION_CURRENT = '2.3.0';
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
 * Parsed manifest structure (v0.3.0)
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
  | 'undeclared_import'      // Import in code not declared in manifest
  | 'unused_declaration'     // Declaration in manifest not used in code
  | 'missing_in_code'        // File declared in manifest doesn't exist
  | 'manifest_tampered'      // Manifest hash changed during session
  | 'baseline_tampered'      // Baseline file was modified outside DECA
  | 'uncovered_file'         // Source file has no manifest coverage
  | 'boundary_violation'     // File modified outside allowed_to_modify
  | 'dangerous_pattern';     // Dangerous runtime pattern detected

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
 * Audit log entry for forensics
 */
export interface AuditLogEntry {
  timestamp: string;
  operation: 'install' | 'reconcile' | 'verify' | 'session_start' | 'session_end' | 'baseline_update';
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
 * Baseline file format (v2.3.0 - with integrity protection)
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
  };
  findings: any[];
  modules: string[];
  manifestHashes: Record<string, string>;
  manifestCoverage?: Record<string, string[]>;  // manifest path → covered files
  signature?: string;  // HMAC signature for tamper detection
}
