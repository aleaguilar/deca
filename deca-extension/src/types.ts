// ============================================================================
// DECA TYPES AND CONFIGURATION
// Version: 0.3.0
// ============================================================================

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
 * Result of manifest/code reconciliation
 */
export interface ReconcileResult {
  passed: boolean;
  mismatches: Array<{
    file: string;
    type: 'undeclared_import' | 'unused_declaration' | 'missing_in_code' | 'manifest_tampered';
    details: string;
  }>;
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
 * Baseline file format (v2.2.0)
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
}
