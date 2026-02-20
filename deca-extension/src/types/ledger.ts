/**
 * DECA Evidence Ledger Types (v0.9.0)
 *
 * This defines the machine-checkable "process ledger" for a work item.
 * The goal is deterministic verification of workflow completion:
 * "Did required steps run, and do their artifacts exist and match the binding?"
 */

export type LedgerWorkItemType = 'prd' | 'minor_fix';
export type LedgerWorkItemStatus =
  | 'draft'
  | 'ready'
  | 'running'
  | 'blocked'
  | 'ready_for_pr'
  | 'pr_created'
  | 'ci_pending'
  | 'ci_blocked'
  | 'merge_ready'
  | 'merged'
  | 'deploy_pending'
  | 'deployed'
  | 'deferred'
  | 'done';

export type LedgerStepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'blocked' | 'skipped' | 'deferred';

export interface LedgerRepoRef {
  provider: 'github' | 'git' | 'unknown';
  owner?: string;
  name: string;
}

export interface LedgerBinding {
  /** Optional git branch name */
  branch?: string;
  /** Optional commit SHA (CI binds strongly; local may not have one yet) */
  commitSha?: string;
  /**
   * Optional hash representing the staged diff or other input set used to generate artifacts.
   * Recommend sha256 of `git diff --cached` output in user projects.
   */
  stagedDiffHash?: string;
}

export interface LedgerTags {
  feature: string[];
  area: string[];
  module: string[];
}

export interface LedgerWorkItem {
  id: string; // e.g. WI-00042
  type: LedgerWorkItemType;
  status: LedgerWorkItemStatus;
  title: string;
  createdAt: string; // ISO
  deferred: boolean;
  deferReason?: string | null;
  tags: LedgerTags;
}

export interface LedgerArtifactRef {
  type: string; // e.g. "prd", "ai-review", "deploy-log"
  path: string; // relative to workspace root
  sha256?: string;
}

export interface LedgerStep {
  id: string; // stable id: step-01-prd
  name: string; // "PRD"
  required: boolean;
  status: LedgerStepStatus;
  artifacts: LedgerArtifactRef[];
  lastRunAt?: string | null;
  notes?: string | null;
}

export interface LedgerClassification {
  prdRequired: boolean;
  reason: string[];
  highRiskCategories: string[];
}

export interface LedgerRunHistoryEntry {
  runId: string;
  startedAt: string;
  endedAt?: string;
  result: 'success' | 'failed';
  failedStepId?: string;
}

export interface EvidenceLedger {
  schemaVersion: '0.9.0';
  orgId?: string;
  repo: LedgerRepoRef;
  session: {
    id: string;
    startedAt: string;
  };
  workItem: LedgerWorkItem;
  binding: LedgerBinding;
  classification: LedgerClassification;
  steps: LedgerStep[];
  runHistory: LedgerRunHistoryEntry[];
}

// -----------------------------------------------------------------------------
// Standardized findings model (CLI/CI)
// -----------------------------------------------------------------------------

export enum Severity {
  info = 'info',
  warn = 'warn',
  error = 'error',
}

export enum Confidence {
  low = 'low',
  medium = 'medium',
  high = 'high',
}

export type FindingSource = 'depcruise' | 'knip' | 'madge' | 'manifest' | 'doctor';

export interface FindingLocation {
  line?: number;
  column?: number;
}

export interface FindingReference {
  type: 'command' | 'path' | 'url';
  value: string;
}

export interface Finding {
  id: string;
  source: FindingSource;
  severity: Severity;
  confidence: Confidence;
  summary: string;
  message: string;
  rootCause?: string;
  suggestion?: string;
  verifyHint?: string;
  file?: string;
  location?: FindingLocation;
  references?: FindingReference[];
  raw?: unknown;
}

export interface Report {
  summary: { total: number; bySeverity: Record<Severity, number> };
  items: Finding[];
}

export const severityRank: Record<Severity, number> = {
  [Severity.error]: 0,
  [Severity.warn]: 1,
  [Severity.info]: 2,
};

export const confidenceRank: Record<Confidence, number> = {
  [Confidence.high]: 0,
  [Confidence.medium]: 1,
  [Confidence.low]: 2,
};

export const normalizeSeverity = (input: string): Severity => {
  const normalized = String(input ?? '').trim().toLowerCase();

  switch (normalized) {
    case 'error':
    case 'err':
    case 'fatal':
    case 'critical':
    case 'fail':
      return Severity.error;
    case 'warn':
    case 'warning':
      return Severity.warn;
    case 'info':
    case 'information':
    case 'note':
    case 'hint':
      return Severity.info;
    default:
      return Severity.warn;
  }
};

export const computeSummary = (items: Finding[]): Report['summary'] => {
  const bySeverity: Record<Severity, number> = {
    [Severity.info]: 0,
    [Severity.warn]: 0,
    [Severity.error]: 0,
  };

  for (const item of items) {
    bySeverity[item.severity] += 1;
  }

  return {
    total: items.length,
    bySeverity,
  };
};

export const sortAndPrioritize = (items: Finding[]): Finding[] => {
  return items.slice().sort((a, b) => {
    const severityDiff = severityRank[a.severity] - severityRank[b.severity];
    if (severityDiff !== 0) {
      return severityDiff;
    }

    const confidenceDiff = confidenceRank[a.confidence] - confidenceRank[b.confidence];
    if (confidenceDiff !== 0) {
      return confidenceDiff;
    }

    const fileDiff = (a.file || '').localeCompare(b.file || '');
    if (fileDiff !== 0) {
      return fileDiff;
    }

    const summaryDiff = a.summary.localeCompare(b.summary);
    if (summaryDiff !== 0) {
      return summaryDiff;
    }

    return a.id.localeCompare(b.id);
  });
};

// -----------------------------------------------------------------------------
// AI Review (minimal schema)
// -----------------------------------------------------------------------------

export type ReviewToolName = 'cursor-bot' | 'coderabbit' | 'sourcery' | 'sentry' | 'unknown';
export type ReviewResult = 'pass' | 'fail' | 'warn' | 'skipped';

export interface AiReviewToolRun {
  name: ReviewToolName;
  runAt: string;
  result: ReviewResult;
  reportPath?: string;
}

export type AiReviewFindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface AiReviewFinding {
  id: string;
  source: ReviewToolName;
  severity: AiReviewFindingSeverity;
  title: string;
  file?: string;
  line?: number;
  status: 'open' | 'resolved' | 'accepted';
  linear?: {
    issueId: string;
    status: string;
    url?: string;
  };
}

export interface AiReviewPolicy {
  requiresAllResolved: boolean;
  allowAcceptedRisk: boolean;
}

export interface AiReviewSummary {
  openFindings: number;
  criticalFindings: number;
  blocking: boolean;
}

export interface AiReviewReport {
  schemaVersion: '0.9.0';
  binding: LedgerBinding;
  tools: AiReviewToolRun[];
  findings: AiReviewFinding[];
  policy: AiReviewPolicy;
  summary: AiReviewSummary;
}

// -----------------------------------------------------------------------------
// Deploy log (minimal schema)
// -----------------------------------------------------------------------------

export type DeployResult = 'pass' | 'fail';

export interface DeployTarget {
  provider: 'hetzner' | 'aws' | 'gcp' | 'azure' | 'vercel' | 'unknown';
  host?: string;
  method: string; // e.g. ssh+docker-compose
  composePath?: string;
  service?: string;
}

export interface DeployAction {
  type: string;
  result: DeployResult;
  detail?: string;
}

export interface DeployHealthCheck {
  type: 'http' | 'tcp' | 'command' | 'unknown';
  url?: string;
  expectedStatus?: number;
  result: DeployResult;
  responseMs?: number;
  detail?: string;
}

export interface DeployRollbackInfo {
  available: boolean;
  strategy?: string;
  performed: boolean;
  detail?: string;
}

export interface DeployLog {
  schemaVersion: '0.9.0';
  binding: {
    repo?: string;
    commitSha?: string;
    environment: string;
  };
  target: DeployTarget;
  timeline: {
    startedAt: string;
    endedAt: string;
    result: DeployResult;
  };
  actions: DeployAction[];
  healthChecks: DeployHealthCheck[];
  rollback: DeployRollbackInfo;
}

