/**
 * DEV_LOG Types
 * Types for development log and session continuity (v0.7.0)
 */

// ============================================================================
// SESSION TYPES
// ============================================================================

export type SessionCategory = 
  | 'feature'
  | 'upgrade'
  | 'debug'
  | 'refactor'
  | 'fix'
  | 'plan'
  | 'docs';

export interface DevLogPRD {
  goal: string;
  acceptance_criteria: string[];
  affected_modules: string[];
  constraints?: string[];
}

export interface DevLogTask {
  id: string;
  title: string;
  status: 'pending' | 'in-progress' | 'complete' | 'blocked';
  files_changed?: string[];
  blocked_by?: string;
}

export interface DevLogSession {
  id: string;
  date: string;
  category: SessionCategory;
  description: string;
  agent?: string;
  prd?: DevLogPRD;
  tasks?: DevLogTask[];
  reasoning?: string;
  handoff_notes?: string;
  outcome?: {
    reconcile_passed: boolean;
    files_added: number;
    files_modified: number;
    tests_passing?: boolean;
  };
}

// ============================================================================
// DECISIONS & DEBT
// ============================================================================

export interface DevLogDecision {
  date: string;
  decision: string;
  rationale: string;
  alternatives_considered?: string[];
  session_id?: string;
}

export interface DevLogDebt {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  added_session: string;
  suggested_fix?: string;
  resolved_session?: string;
}

export interface DevLogRoadmapItem {
  priority: 'high' | 'medium' | 'low';
  feature: string;
  notes?: string;
  category?: SessionCategory;
}

// ============================================================================
// MODULE STATE
// ============================================================================

export interface DevLogModuleState {
  status: 'stable' | 'in-progress' | 'needs-review' | 'deprecated';
  version?: string;
  last_updated: string;
  description: string;
}

// ============================================================================
// COMPLETE DEV_LOG
// ============================================================================

export interface DevLog {
  module: {
    path: string;
    name: string;
    owner?: string;
  };
  current_state: DevLogModuleState;
  sessions: DevLogSession[];
  decisions?: DevLogDecision[];
  known_issues?: DevLogDebt[];
  roadmap?: DevLogRoadmapItem[];
}

// ============================================================================
// SESSION OPTIONS & CONTEXT
// ============================================================================

export interface DevLogSessionOptions {
  description?: string;
  category?: SessionCategory;
  sandbox?: boolean;
  agent?: string;
}

export interface DevLogContext {
  handoff_notes?: string;
  known_issues: DevLogDebt[];
  roadmap: DevLogRoadmapItem[];
  recent_decisions: DevLogDecision[];
  session_count: number;
}

