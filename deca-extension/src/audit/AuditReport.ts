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

/**
 * Generate Markdown report
 */
export function generateMarkdownReport(report: AuditReport): string {
  const lines: string[] = [];
  
  // Header
  lines.push(`# DECA Audit Report`);
  lines.push('');
  lines.push(`**Generated:** ${report.timestamp}`);
  lines.push(`**Workspace:** \`${report.workspace}\``);
  lines.push(`**Duration:** ${report.duration}ms`);
  lines.push('');
  
  // Summary
  lines.push('## Summary');
  lines.push('');
  lines.push(`| Severity | Count |`);
  lines.push(`|----------|-------|`);
  lines.push(`| ${SEVERITY_ICONS.critical} Critical | ${report.summary.critical} |`);
  lines.push(`| ${SEVERITY_ICONS.warning} Warning | ${report.summary.warning} |`);
  lines.push(`| ${SEVERITY_ICONS.info} Info | ${report.summary.info} |`);
  lines.push(`| **Total** | **${report.summary.total}** |`);
  lines.push('');
  
  // Risk Assessment
  const riskIcon = report.summary.riskLevel === 'critical' ? '🔴' :
                   report.summary.riskLevel === 'high' ? '🟠' :
                   report.summary.riskLevel === 'medium' ? '🟡' : '🟢';
  lines.push(`### Risk Assessment`);
  lines.push('');
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Risk Score | **${report.summary.riskScore}/100** |`);
  lines.push(`| Risk Level | ${riskIcon} **${report.summary.riskLevel.toUpperCase()}** |`);
  lines.push('');
  
  lines.push(`- Files scanned: ${report.summary.filesScanned}`);
  lines.push(`- Rules applied: ${report.summary.rulesApplied}`);
  lines.push('');
  
  if (report.findings.length === 0) {
    lines.push('## ✅ No Issues Found');
    lines.push('');
    lines.push('Your codebase passed all audit checks!');
    return lines.join('\n');
  }
  
  // Findings
  lines.push('## Findings');
  lines.push('');
  
  // Sort by severity, then by file
  const sortedFindings = [...report.findings].sort((a, b) => {
    const severityDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (severityDiff !== 0) return severityDiff;
    return a.file.localeCompare(b.file);
  });
  
  // Group by severity
  for (const severity of ['critical', 'warning', 'info'] as AuditSeverity[]) {
    const findings = sortedFindings.filter(f => f.severity === severity);
    if (findings.length === 0) continue;
    
    lines.push(`### ${SEVERITY_ICONS[severity]} ${severity.charAt(0).toUpperCase() + severity.slice(1)} (${findings.length})`);
    lines.push('');
    
    for (const finding of findings) {
      lines.push(`#### ${finding.id}: ${finding.message}`);
      lines.push('');
      lines.push(`- **File:** \`${finding.file}:${finding.line}\``);
      lines.push(`- **Rule:** \`${finding.rule}\``);
      lines.push(`- **Timestamp:** ${finding.timestamp}`);
      lines.push('');
      
      if (finding.code) {
        lines.push('**Code:**');
        lines.push('```');
        lines.push(finding.code);
        lines.push('```');
        lines.push('');
      }
      
      if (finding.fix) {
        lines.push('**Fix:**');
        lines.push(finding.fix.description);
        if (finding.fix.suggestion) {
          lines.push('');
          lines.push('```');
          lines.push(finding.fix.suggestion);
          lines.push('```');
        }
        lines.push('');
      }
      
      lines.push('---');
      lines.push('');
    }
  }
  
  // Rules applied
  lines.push('## Rules Applied');
  lines.push('');
  for (const rule of report.rulesApplied) {
    lines.push(`- \`${rule}\``);
  }
  lines.push('');
  
  // Footer
  lines.push('---');
  lines.push(`*Generated by DECA Audit v${report.version}*`);
  
  return lines.join('\n');
}

/**
 * Generate JSON report
 */
export function generateJsonReport(report: AuditReport): string {
  return JSON.stringify(report, null, 2);
}

/**
 * Generate console output
 */
export function generateConsoleOutput(report: AuditReport): string {
  const lines: string[] = [];
  
  lines.push('');
  lines.push('╔════════════════════════════════════════════════════════════╗');
  lines.push('║                     DECA AUDIT REPORT                      ║');
  lines.push('╚════════════════════════════════════════════════════════════╝');
  lines.push('');
  
  // Summary
  lines.push('📊 Summary:');
  lines.push(`   ${SEVERITY_ICONS.critical} Critical: ${report.summary.critical}`);
  lines.push(`   ${SEVERITY_ICONS.warning} Warning:  ${report.summary.warning}`);
  lines.push(`   ${SEVERITY_ICONS.info} Info:     ${report.summary.info}`);
  lines.push(`   Files scanned: ${report.summary.filesScanned}`);
  lines.push('');
  
  if (report.findings.length === 0) {
    lines.push('✅ No issues found! Your code passed all audit checks.');
    lines.push('');
    return lines.join('\n');
  }
  
  // Show critical and warning findings
  const importantFindings = report.findings.filter(f => f.severity !== 'info');
  
  if (importantFindings.length > 0) {
    lines.push('📋 Findings:');
    lines.push('');
    
    for (const finding of importantFindings.slice(0, 10)) {
      const icon = SEVERITY_ICONS[finding.severity];
      lines.push(`${icon} ${finding.id}: ${finding.message}`);
      lines.push(`   File: ${finding.file}:${finding.line}`);
      if (finding.fix) {
        lines.push(`   Fix: ${finding.fix.description}`);
      }
      lines.push('');
    }
    
    if (importantFindings.length > 10) {
      lines.push(`... and ${importantFindings.length - 10} more findings`);
      lines.push('');
    }
  }
  
  const infoCount = report.findings.filter(f => f.severity === 'info').length;
  if (infoCount > 0) {
    lines.push(`ℹ️  ${infoCount} info-level findings (see full report)`);
    lines.push('');
  }
  
  lines.push(`📄 Full report: Run with --output to save detailed report`);
  lines.push('');
  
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
