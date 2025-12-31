/**
 * DECA Audit Types
 * 
 * Isolated audit system for security and quality scanning.
 * Completely separate from core DECA reconciliation.
 */

export type AuditSeverity = 'critical' | 'warning' | 'info';
export type AuditCategory = 'security' | 'quality' | 'performance' | 'maintainability';

/**
 * A single audit finding
 */
export interface AuditFinding {
  /** Unique finding ID (e.g., "SQL-001") */
  id: string;
  /** Rule that triggered this finding */
  rule: string;
  /** Severity level */
  severity: AuditSeverity;
  /** Category */
  category: AuditCategory;
  /** File path relative to workspace */
  file: string;
  /** Line number (1-based) */
  line: number;
  /** Column number (1-based, optional) */
  column?: number;
  /** When this finding was detected */
  timestamp: string;
  /** Human-readable message */
  message: string;
  /** The problematic code snippet */
  code?: string;
  /** Suggested fix */
  fix?: {
    description: string;
    suggestion?: string;
  };
}

/**
 * Pattern definition for audit rules
 */
export interface PatternDef {
  /** Regex pattern to match */
  pattern: RegExp;
  /** Message to show when pattern matches */
  message: string;
  /** Suggested fix */
  fix?: {
    description: string;
    suggestion?: string;
  };
}

/**
 * Audit rule definition
 */
export interface AuditRule {
  /** Unique rule ID (e.g., "SQL-001") */
  id: string;
  /** Rule name (e.g., "sql-injection/string-concat") */
  name: string;
  /** Severity when triggered */
  severity: AuditSeverity;
  /** Category */
  category: AuditCategory;
  /** Human-readable description */
  description: string;
  /** File patterns to include (globs) */
  include?: string[];
  /** File patterns to exclude (globs) */
  exclude?: string[];
  /** Simple regex patterns to detect */
  patterns?: PatternDef[];
  /** Custom detector function for complex rules */
  detector?: (content: string, filePath: string) => Omit<AuditFinding, 'id' | 'rule' | 'severity' | 'category' | 'timestamp'>[];
}

/**
 * Audit report summary
 */
export interface AuditSummary {
  critical: number;
  warning: number;
  info: number;
  total: number;
  filesScanned: number;
  rulesApplied: number;
  /** Risk score (0-100) based on severity and count */
  riskScore: number;
  /** Risk level based on score */
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Severity score weights for risk calculation
 */
export const SEVERITY_WEIGHTS = {
  critical: 10,
  warning: 3,
  info: 1,
} as const;

/**
 * Risk level thresholds
 */
export const RISK_THRESHOLDS = {
  low: 10,
  medium: 30,
  high: 60,
  critical: 100,
} as const;

/**
 * Calculate risk score from findings
 */
export function calculateRiskScore(findings: { severity: AuditSeverity }[]): number {
  let score = 0;
  for (const finding of findings) {
    score += SEVERITY_WEIGHTS[finding.severity];
  }
  // Cap at 100
  return Math.min(100, score);
}

/**
 * Get risk level from score
 */
export function getRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
  if (score <= RISK_THRESHOLDS.low) return 'low';
  if (score <= RISK_THRESHOLDS.medium) return 'medium';
  if (score <= RISK_THRESHOLDS.high) return 'high';
  return 'critical';
}

/**
 * Complete audit report
 */
export interface AuditReport {
  /** Report version */
  version: string;
  /** When the audit was run */
  timestamp: string;
  /** Workspace path */
  workspace: string;
  /** Duration in milliseconds */
  duration: number;
  /** Summary counts */
  summary: AuditSummary;
  /** All findings */
  findings: AuditFinding[];
  /** Rules that were applied */
  rulesApplied: string[];
}

/**
 * Audit configuration
 */
export interface AuditConfig {
  /** Rules to enable (default: all) */
  enabledRules?: string[];
  /** Rules to disable */
  disabledRules?: string[];
  /** Categories to include */
  categories?: AuditCategory[];
  /** Minimum severity to report */
  minSeverity?: AuditSeverity;
  /** File patterns to include */
  include?: string[];
  /** File patterns to exclude */
  exclude?: string[];
  /** Custom rule configurations */
  ruleConfig?: Record<string, Record<string, unknown>>;
}

/**
 * Audit options for CLI
 */
export interface AuditOptions {
  /** Output format */
  format?: 'markdown' | 'json' | 'console';
  /** Output file path */
  output?: string;
  /** Specific rules to run */
  rules?: string[];
  /** Only run rules in these categories */
  categories?: AuditCategory[];
  /** Fail if findings exceed threshold */
  failOn?: AuditSeverity;
}
