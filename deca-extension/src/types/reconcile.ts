/**
 * Reconciliation and Verification Types
 * Types for DECA reconcile and verify operations
 */

import { SecurityLevel } from './config';

// ============================================================================
// MISMATCH TYPES
// ============================================================================

export type MismatchType = 
  // v0.4.0 - Core verification
  | 'undeclared_import'
  | 'unused_declaration'
  | 'missing_in_code'
  | 'manifest_tampered'
  | 'baseline_tampered'
  | 'uncovered_file'
  | 'boundary_violation'
  | 'dangerous_pattern'
  // v0.5.0 - Code intelligence
  | 'orphaned_file'
  | 'broken_import'
  | 'hot_file_modified'
  | 'stale_manifest'
  | 'ssot_violation'
  // v0.6.0 - Full metadata verification
  | 'export_mismatch'
  | 'undeclared_export'
  | 'undeclared_env_var'
  // v0.9.2 - Architecture enforcement
  | 'dip_violation';

export type MismatchSeverity = 'error' | 'warning';

// ============================================================================
// SEVERITY MAPPING
// ============================================================================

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
    case 'export_mismatch':
    case 'undeclared_export':
    case 'undeclared_env_var':
    case 'dip_violation':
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
  export_mismatch: 'Export Mismatch',
  undeclared_export: 'Undeclared Export',
  undeclared_env_var: 'Undeclared Env Var',
  dip_violation: 'DIP Violation'
};

// ============================================================================
// RESULT TYPES
// ============================================================================

export interface ReconcileOptions {
  securityLevel?: SecurityLevel;
}

export interface ReconcileResult {
  passed: boolean;
  mismatches: Array<{
    file: string;
    type: MismatchType;
    details: string;
  }>;
  warnings?: string[];
}

export interface VerifyResult {
  passed: boolean;
  newViolations: Array<{
    rule: string;
    file: string;
    message: string;
  }>;
  baselinedIssues: number;
}

