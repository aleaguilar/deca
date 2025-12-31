/**
 * Baseline Data Types
 * Types for DECA_BASELINE.json structure
 */

import { DecaConfig } from './config';

// ============================================================================
// BASELINE MODULE DETAIL
// ============================================================================

export interface BaselineModuleDetail {
  path: string;
  type: string;
  exports?: {
    functions?: string[];
    components?: string[];
    hooks?: string[];
    types?: string[];
    constants?: string[];
  };
  dependencies?: {
    internal?: string[];
    external?: string[];
  };
  envVars?: string[];
  endpoints?: Array<{ method: string; path: string }>;
  database?: {
    tables?: string[];
    rpc?: string[];
  };
  externalApis?: string[];
}

// ============================================================================
// BASELINE DATA
// ============================================================================

export interface BaselineData {
  version: string;
  createdAt: string;
  config: DecaConfig;
  counts: {
    modules: number;
    issues: number;
    manifests: number;
    features?: number;
    orphans?: number;
    hotFiles?: number;
    exports?: number;
    envVars?: number;
    endpoints?: number;
  };
  findings: unknown[];
  modules: string[];
  moduleDetails?: Record<string, BaselineModuleDetail>;
  manifestHashes: Record<string, string>;
  manifestCoverage?: Record<string, string[]>;
  signature?: string;
  generatedAt?: string;
  importedBy?: Record<string, string[]>;
  hotFiles?: string[];
  toolsUsed?: string[];
}

