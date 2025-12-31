/**
 * Manifest Types
 * Types for CONTEXT.yaml manifest structure
 */

import { ManifestScope, DatabaseOperations, ExternalApiCall } from './module';

// ============================================================================
// PARSED MANIFEST
// ============================================================================

export interface ParsedManifest {
  // Legacy single-module format
  module?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;
    files?: string[];
  };
  
  // v0.5.2: Directory-level metadata
  directory?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;
  };
  
  // v0.5.2: Per-file modules array
  modules?: Array<{
    path: string;
    type?: string;
    dependencies?: {
      internal?: string[];
      external?: string[];
    };
  }>;
  
  // Legacy aggregate dependencies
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
  imported_by?: string[];
  database_operations?: Record<string, DatabaseOperations>;
  external_api_calls?: Record<string, ExternalApiCall[]>;
}

// ============================================================================
// MANIFEST COVERAGE
// ============================================================================

export interface ManifestCoverage {
  manifestPath: string;
  scope: ManifestScope;
  coveredFiles: string[];
}

