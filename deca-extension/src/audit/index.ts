/**
 * DECA Audit Module
 * 
 * Isolated security and quality scanning for codebases.
 * Completely separate from core DECA verification.
 */

// Main audit engine
export { DecaAudit, default } from './DecaAudit';

// Types
export type {
  AuditSeverity,
  AuditCategory,
  AuditFinding,
  AuditRule,
  AuditSummary,
  AuditReport,
  AuditConfig,
  AuditOptions,
} from './types';

// Risk scoring utilities
export {
  SEVERITY_WEIGHTS,
  RISK_THRESHOLDS,
  calculateRiskScore,
  getRiskLevel,
} from './types';

// Rules
export {
  allRules,
  sqlInjectionRules,
  owaspRules,
  modularizationRules,
  enhancedSecurityRules,
  rulesByCategory,
  getRuleById,
  getRulesByName,
} from './rules';

// Report generation
export {
  generateMarkdownReport,
  generateJsonReport,
  generateConsoleOutput,
  generateReportFilename,
  saveReport,
  loadAuditConfig,
} from './AuditReport';
