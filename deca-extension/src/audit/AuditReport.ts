/**
 * DECA Audit Report Generator
 * 
 * Generates reports in multiple formats:
 * - Markdown (for human review)
 * - JSON (for CI/agents)
 * - Console (for CLI output)
 */

import * as fs from 'fs';
import * as path from 'path';
import { AuditReport, AuditFinding, AuditSeverity } from './types';

const SEVERITY_ICONS: Record<AuditSeverity, string> = {
  critical: '🔴',
  warning: '🟡',
  info: '🔵',
};

const SEVERITY_ORDER: Record<AuditSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

/** Default audit directory */
export const AUDIT_DIR = '.deca/audits';

/** Maximum number of audit reports to keep */
export const MAX_AUDIT_REPORTS = 5;

/**
 * Generate a timestamped filename for the report
 */
export function generateReportFilename(format: 'markdown' | 'json'): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 5).replace(':', ''); // HHMM
  
  const ext = format === 'markdown' ? 'md' : 'json';
  return `audit_${date}_${time}.${ext}`;
}

/**
 * Get full path for audit report (creates directory if needed)
 */
export function getAuditPath(workspacePath: string, filename: string): string {
  const auditDir = path.join(workspacePath, AUDIT_DIR);
  if (!fs.existsSync(auditDir)) {
    fs.mkdirSync(auditDir, { recursive: true });
  }
  return path.join(auditDir, filename);
}

/**
 * Cleanup old audit reports, keeping only the most recent N
 */
export function cleanupOldAudits(workspacePath: string, keepCount: number = MAX_AUDIT_REPORTS): number {
  const auditDir = path.join(workspacePath, AUDIT_DIR);
  if (!fs.existsSync(auditDir)) return 0;

  const files = fs.readdirSync(auditDir)
    .filter(f => f.startsWith('audit_') && (f.endsWith('.md') || f.endsWith('.json')))
    .map(f => ({
      name: f,
      path: path.join(auditDir, f),
      mtime: fs.statSync(path.join(auditDir, f)).mtime.getTime()
    }))
    .sort((a, b) => b.mtime - a.mtime); // newest first

  let deleted = 0;
  for (let i = keepCount; i < files.length; i++) {
    fs.unlinkSync(files[i].path);
    deleted++;
  }
  return deleted;
}

// ============================================================================
// Markdown Report Helper Functions
// ============================================================================

/**
 * Render the report header with metadata
 */
function renderHeader(report: AuditReport): string[] {
  return [
    `# DECA Audit Report`,
    '',
    `**Generated:** ${report.timestamp}`,
    `**Workspace:** \`${report.workspace}\``,
    `**Duration:** ${report.duration}ms`,
    ''
  ];
}

/**
 * Render the summary table with severity counts
 */
function renderSummaryTable(summary: AuditReport['summary']): string[] {
  return [
    '## Summary',
    '',
    `| Severity | Count |`,
    `|----------|-------|`,
    `| ${SEVERITY_ICONS.critical} Critical | ${summary.critical} |`,
    `| ${SEVERITY_ICONS.warning} Warning | ${summary.warning} |`,
    `| ${SEVERITY_ICONS.info} Info | ${summary.info} |`,
    `| **Total** | **${summary.total}** |`,
    ''
  ];
}

/**
 * Render the risk assessment section
 */
function renderRiskAssessment(summary: AuditReport['summary']): string[] {
  const riskIcon = summary.riskLevel === 'critical' ? '🔴' :
                   summary.riskLevel === 'high' ? '🟠' :
                   summary.riskLevel === 'medium' ? '🟡' : '🟢';
  
  return [
    `### Risk Assessment`,
    '',
    `| Metric | Value |`,
    `|--------|-------|`,
    `| Risk Score | **${summary.riskScore}/100** |`,
    `| Risk Level | ${riskIcon} **${summary.riskLevel.toUpperCase()}** |`,
    '',
    `- Files scanned: ${summary.filesScanned}`,
    `- Rules applied: ${summary.rulesApplied}`,
    ''
  ];
}

/**
 * Render a single finding in markdown format
 */
function renderFinding(finding: AuditFinding): string[] {
  const lines: string[] = [
    `#### ${finding.id}: ${finding.message}`,
    '',
    `- **File:** \`${finding.file}:${finding.line}\``,
    `- **Rule:** \`${finding.rule}\``,
    `- **Timestamp:** ${finding.timestamp}`,
    ''
  ];
  
  if (finding.code) {
    lines.push('**Code:**', '```', finding.code, '```', '');
  }
  
  if (finding.fix) {
    lines.push('**Fix:**', finding.fix.description);
    if (finding.fix.suggestion) {
      lines.push('', '```', finding.fix.suggestion, '```');
    }
    lines.push('');
  }
  
  lines.push('---', '');
  return lines;
}

/**
 * Render all findings grouped by severity
 */
function renderFindings(findings: AuditFinding[]): string[] {
  if (findings.length === 0) {
    return [
      '## ✅ No Issues Found',
      '',
      'Your codebase passed all audit checks!'
    ];
  }

  const lines: string[] = ['## Findings', ''];
  
  // Sort by severity, then by file
  const sortedFindings = [...findings].sort((a, b) => {
    const severityDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (severityDiff !== 0) return severityDiff;
    return a.file.localeCompare(b.file);
  });
  
  // Group by severity
  for (const severity of ['critical', 'warning', 'info'] as AuditSeverity[]) {
    const severityFindings = sortedFindings.filter(f => f.severity === severity);
    if (severityFindings.length === 0) continue;
    
    lines.push(`### ${SEVERITY_ICONS[severity]} ${severity.charAt(0).toUpperCase() + severity.slice(1)} (${severityFindings.length})`);
    lines.push('');
    
    for (const finding of severityFindings) {
      lines.push(...renderFinding(finding));
    }
  }
  
  return lines;
}

/**
 * Render the rules applied section
 */
function renderRulesApplied(rulesApplied: string[]): string[] {
  return [
    '## Rules Applied',
    '',
    ...rulesApplied.map(rule => `- \`${rule}\``),
    ''
  ];
}

/**
 * Render the report footer
 */
function renderFooter(version: string): string[] {
  return [
    '---',
    `*Generated by DECA Audit v${version}*`
  ];
}

// ============================================================================
// Main Report Generator
// ============================================================================

/**
 * Generate Markdown report
 * Composed from smaller helper functions for maintainability
 */
export function generateMarkdownReport(report: AuditReport): string {
  // Handle no-findings case early
  if (report.findings.length === 0) {
    return [
      ...renderHeader(report),
      ...renderSummaryTable(report.summary),
      ...renderRiskAssessment(report.summary),
      ...renderFindings(report.findings)
    ].join('\n');
  }

  // Full report with all sections
  return [
    ...renderHeader(report),
    ...renderSummaryTable(report.summary),
    ...renderRiskAssessment(report.summary),
    ...renderFindings(report.findings),
    ...renderRulesApplied(report.rulesApplied),
    ...renderFooter(report.version)
  ].join('\n');
}

/**
 * Generate JSON report
 */
export function generateJsonReport(report: AuditReport): string {
  return JSON.stringify(report, null, 2);
}

// ============================================================================
// Console Output Helper Functions
// ============================================================================

/** Maximum findings to show in console output */
const CONSOLE_FINDINGS_LIMIT = 10;

/**
 * Render console banner
 */
function renderConsoleBanner(): string[] {
  return [
    '',
    '╔════════════════════════════════════════════════════════════╗',
    '║                     DECA AUDIT REPORT                      ║',
    '╚════════════════════════════════════════════════════════════╝',
    ''
  ];
}

/**
 * Render console summary section
 */
function renderConsoleSummary(summary: AuditReport['summary']): string[] {
  return [
    '📊 Summary:',
    `   ${SEVERITY_ICONS.critical} Critical: ${summary.critical}`,
    `   ${SEVERITY_ICONS.warning} Warning:  ${summary.warning}`,
    `   ${SEVERITY_ICONS.info} Info:     ${summary.info}`,
    `   Files scanned: ${summary.filesScanned}`,
    ''
  ];
}

/**
 * Render a single finding for console output
 */
function renderConsoleFinding(finding: AuditFinding): string[] {
  const icon = SEVERITY_ICONS[finding.severity];
  const lines = [
    `${icon} ${finding.id}: ${finding.message}`,
    `   File: ${finding.file}:${finding.line}`
  ];
  
  if (finding.fix) {
    lines.push(`   Fix: ${finding.fix.description}`);
  }
  lines.push('');
  
  return lines;
}

/**
 * Render important findings section for console
 */
function renderConsoleFindings(findings: AuditFinding[]): string[] {
  const importantFindings = findings.filter(f => f.severity !== 'info');
  
  if (importantFindings.length === 0) return [];
  
  const lines: string[] = ['📋 Findings:', ''];
  
  for (const finding of importantFindings.slice(0, CONSOLE_FINDINGS_LIMIT)) {
    lines.push(...renderConsoleFinding(finding));
  }
  
  if (importantFindings.length > CONSOLE_FINDINGS_LIMIT) {
    lines.push(`... and ${importantFindings.length - CONSOLE_FINDINGS_LIMIT} more findings`);
    lines.push('');
  }
  
  return lines;
}

/**
 * Render console footer with info count and help
 */
function renderConsoleFooter(findings: AuditFinding[]): string[] {
  const lines: string[] = [];
  
  const infoCount = findings.filter(f => f.severity === 'info').length;
  if (infoCount > 0) {
    lines.push(`ℹ️  ${infoCount} info-level findings (see full report)`);
    lines.push('');
  }
  
  lines.push(`📄 Full report: Run with --output to save detailed report`);
  lines.push('');
  
  return lines;
}

// ============================================================================
// Main Console Output Generator
// ============================================================================

/**
 * Generate console output
 * Composed from smaller helper functions for maintainability
 */
export function generateConsoleOutput(report: AuditReport): string {
  const lines: string[] = [
    ...renderConsoleBanner(),
    ...renderConsoleSummary(report.summary)
  ];
  
  // Early return for clean reports
  if (report.findings.length === 0) {
    lines.push('✅ No issues found! Your code passed all audit checks.');
    lines.push('');
    return lines.join('\n');
  }
  
  // Add findings and footer
  lines.push(
    ...renderConsoleFindings(report.findings),
    ...renderConsoleFooter(report.findings)
  );
  
  return lines.join('\n');
}

/**
 * Save report to file
 */
export function saveReport(
  report: AuditReport,
  outputPath: string,
  format: 'markdown' | 'json'
): void {
  const content = format === 'markdown'
    ? generateMarkdownReport(report)
    : generateJsonReport(report);
  
  fs.writeFileSync(outputPath, content, 'utf-8');
}

/**
 * Load audit config from workspace
 */
export function loadAuditConfig(workspacePath: string): Record<string, unknown> {
  const configPath = path.join(workspacePath, 'deca.audit.json');
  
  if (fs.existsSync(configPath)) {
    try {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    } catch {
      return {};
    }
  }
  
  return {};
}
