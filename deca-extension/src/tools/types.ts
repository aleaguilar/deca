/**
 * Tool Integration Types
 * Shared types for external tool outputs
 */
import { ModuleInfo, ModuleExports } from '../types';

// ============================================================================
// DEPENDENCY CRUISER TYPES
// ============================================================================

export interface DepCruiserModule {
  source: string;
  dependencies: Array<{
    resolved: string;
    module: string;
    moduleSystem: string;
    dynamic: boolean;
  }>;
  orphan?: boolean;
  valid?: boolean;
}

export interface DepCruiserOutput {
  modules: DepCruiserModule[];
  summary: {
    violations: Array<{
      type: string;
      from: string;
      to: string;
      rule: { name: string; severity: string };
    }>;
    totalCruised: number;
    totalDependenciesCruised: number;
  };
}

// ============================================================================
// MADGE TYPES
// ============================================================================

export interface MadgeOutput {
  [file: string]: string[];
}

// ============================================================================
// KNIP TYPES
// ============================================================================

export interface KnipIssue {
  type: 'file' | 'export' | 'dependency';
  filePath?: string;
  symbol?: string;
  line?: number;
}

export interface KnipOutput {
  files: string[];
  issues: KnipIssue[];
}

// ============================================================================
// TS-PRUNE TYPES
// ============================================================================

export interface TsPruneOutput {
  file: string;
  export: string;
  line: number;
}

// ============================================================================
// ANALYSIS RESULT TYPES
// ============================================================================

export interface AnalysisResult {
  imports: Map<string, string[]>;
  exports: Map<string, ModuleExports>;
  orphans: string[];
  circular: string[][];
  unusedExports: Map<string, string[]>;
  violations: Array<{ from: string; to: string; rule: string }>;
}

