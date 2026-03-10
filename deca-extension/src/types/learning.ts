/**
 * DECA Learning Types (v0.9.1)
 *
 * Types for the self-learning system that extracts lessons from
 * session failures and writes them back to agent instruction files.
 */

// ============================================================================
// LESSON TYPES
// ============================================================================

export type LessonCategory =
  | 'import'        // Import resolution failures
  | 'test'          // Test failures or regressions
  | 'manifest'      // CONTEXT.yaml mismatches
  | 'architecture'  // Coupling, DIP violations, hot-file issues
  | 'deploy'        // Deployment failures
  | 'style'         // Linting, formatting issues
  | 'workflow'       // Workflow/process mistakes
  | 'general';       // Other lessons

export type LessonSeverity = 'info' | 'warn' | 'critical';

export interface Lesson {
  /** Unique ID: L-00001 */
  id: string;
  /** When the lesson was created */
  createdAt: string;
  /** Session that spawned this lesson */
  sessionId: string;
  /** Category for filtering */
  category: LessonCategory;
  /** What went wrong (deterministic signal) */
  trigger: string;
  /** What to do instead (the actual lesson) */
  lesson: string;
  /** Files affected (relative to workspace root) */
  files: string[];
  /** How important */
  severity: LessonSeverity;
  /** Has this been written to agent files? */
  applied: boolean;
  /** Which agent files it was written to */
  appliedTo: string[];
}

// ============================================================================
// LESSONS DATABASE
// ============================================================================

export interface LessonsDatabase {
  schemaVersion: '0.9.1';
  lessons: Lesson[];
  /** Next lesson ID counter */
  nextId: number;
  /** Last time agent files were regenerated */
  lastApplied?: string;
}

// ============================================================================
// LEARNING EXTRACTION
// ============================================================================

export interface LessonExtraction {
  /** Lessons extracted from the session */
  lessons: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[];
  /** Summary of what signals were analyzed */
  signalsAnalyzed: string[];
}

// ============================================================================
// AGENT FILE TARGETS
// ============================================================================

export type AgentFileTarget =
  | 'CLAUDE.md'
  | '.cursorrules'
  | '.cursor/rules/lessons.mdc';

export interface AgentFileUpdate {
  target: AgentFileTarget;
  lessonsWritten: number;
  path: string;
}
