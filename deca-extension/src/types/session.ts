/**
 * Session and Sandbox Types
 * Types for DECA session management
 */

// ============================================================================
// SESSION TYPES
// ============================================================================

export interface SessionInfo {
  id: string;
  startedAt: string;
  prompt: string;
}

export interface SessionSnapshot {
  id: string;
  sequence?: number;
  startedAt: string;
  description?: string;
  branch?: string;
  baseCommit?: string;
  manifestHashes: Record<string, string>;
  fileHashes: Record<string, string>;
  importGraph: Record<string, string[]>;
  manifestPermissions?: Array<{ path: string; mode: number }>;
}

export interface SessionEndResult {
  id: string;
  startedAt: string;
  endedAt: string;
  modifiedFiles: string[];
  violations: string[];
  passed: boolean;
}

// ============================================================================
// SANDBOX TYPES
// ============================================================================

export interface SandboxState {
  path: string;
  method: 'worktree' | 'copy';
  branch?: string;
  active: boolean;
  createdAt: string;
}

export interface SandboxDiff {
  changedFiles: string[];
  diff: string;
  stats: {
    filesChanged: number;
    insertions: number;
    deletions: number;
  };
}

// ============================================================================
// AUDIT LOG
// ============================================================================

export interface AuditLogEntry {
  timestamp: string;
  operation: 
    | 'install' | 'update' | 'reconcile' | 'verify' 
    | 'session_start' | 'session_end' | 'baseline_update' 
    | 'sandbox_create' | 'sandbox_merge' | 'sandbox_discard';
  sessionId?: string;
  result: 'pass' | 'fail' | 'warning';
  details: unknown;
  violations?: string[];
}

// ============================================================================
// STATUS INFO
// ============================================================================

export interface StatusInfo {
  installed: boolean;
  hasBaseline: boolean;
  hasSession: boolean;
  sessionId?: string;
  moduleCount: number;
  issueCount: number;
  manifestCount: number;
}

export interface WorkflowData {
  mermaid: string;
  nodeContexts: Record<string, unknown>;
}

