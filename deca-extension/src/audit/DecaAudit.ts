/**
 * DECA Audit Engine
 * 
 * Isolated security and quality scanner.
 * Completely separate from core DECA reconciliation.
 * 
 * Usage:
 *   const audit = new DecaAudit(workspacePath);
 *   const report = await audit.run();
 */

import * as fs from 'fs';
import * as path from 'path';
import picomatch from 'picomatch';
import { safeReadJsonFile, logDebug } from '../utils/errors';
import {
  AuditRule,
  AuditFinding,
  AuditReport,
  AuditSummary,
  AuditOptions,
  AuditCategory,
  AuditSeverity,
  calculateRiskScore,
  getRiskLevel,
} from './types';
import { allRules, getRulesByName } from './rules';
import {
  generateMarkdownReport,
  generateJsonReport,
  generateConsoleOutput,
  generateReportFilename,
  saveReport,
} from './AuditReport';

const AUDIT_VERSION = '1.0.0';

// Default file patterns to scan
const DEFAULT_INCLUDE = ['**/*.ts', '**/*.js', '**/*.tsx', '**/*.jsx'];
const DEFAULT_EXCLUDE = [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/.next/**',
  '**/coverage/**',
  '**/*.min.js',
  '**/*.d.ts',
];

export class DecaAudit {
  private workspacePath: string;
  private rules: AuditRule[];

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
    this.rules = [...allRules];
  }

  /**
   * Run audit with given options
   */
  async run(options: AuditOptions = {}): Promise<AuditReport> {
    const startTime = Date.now();
    const timestamp = new Date().toISOString();
    
    // Filter rules based on options
    let rulesToRun = this.rules;
    
    if (options.rules && options.rules.length > 0) {
      rulesToRun = [];
      for (const rulePattern of options.rules) {
        rulesToRun.push(...getRulesByName(rulePattern));
      }
    }
    
    if (options.categories && options.categories.length > 0) {
      rulesToRun = rulesToRun.filter(r => options.categories!.includes(r.category));
    }
    
    // Collect all files to scan
    const files = this.collectFiles();
    
    // Run rules against all files using extracted helper methods
    const findings: AuditFinding[] = [];
    
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      findings.push(...this.scanFileWithRules(file, content, rulesToRun));
    }
    
    // Build summary with risk scoring
    const riskScore = calculateRiskScore(findings);
    const summary: AuditSummary = {
      critical: findings.filter(f => f.severity === 'critical').length,
      warning: findings.filter(f => f.severity === 'warning').length,
      info: findings.filter(f => f.severity === 'info').length,
      total: findings.length,
      filesScanned: files.length,
      rulesApplied: rulesToRun.length,
      riskScore,
      riskLevel: getRiskLevel(riskScore),
    };
    
    const report: AuditReport = {
      version: AUDIT_VERSION,
      timestamp,
      workspace: this.workspacePath,
      duration: Date.now() - startTime,
      summary,
      findings,
      rulesApplied: rulesToRun.map(r => r.name),
    };
    
    return report;
  }

  /**
   * Run audit and save report
   */
  async runAndSave(options: AuditOptions = {}): Promise<{
    report: AuditReport;
    outputPath?: string;
  }> {
    const report = await this.run(options);
    
    if (options.output) {
      const format = options.format === 'json' ? 'json' : 'markdown';
      saveReport(report, options.output, format);
      return { report, outputPath: options.output };
    }
    
    // Auto-save to workspace if there are findings
    if (report.findings.length > 0) {
      const format = options.format === 'json' ? 'json' : 'markdown';
      const filename = generateReportFilename(format);
      const outputPath = path.join(this.workspacePath, filename);
      saveReport(report, outputPath, format);
      return { report, outputPath };
    }
    
    return { report };
  }

  /**
   * Get formatted output
   */
  formatReport(report: AuditReport, format: 'markdown' | 'json' | 'console' = 'console'): string {
    switch (format) {
      case 'markdown':
        return generateMarkdownReport(report);
      case 'json':
        return generateJsonReport(report);
      case 'console':
      default:
        return generateConsoleOutput(report);
    }
  }

  /**
   * Check if audit passes based on severity threshold
   */
  passes(report: AuditReport, failOn: AuditSeverity = 'critical'): boolean {
    switch (failOn) {
      case 'critical':
        return report.summary.critical === 0;
      case 'warning':
        return report.summary.critical === 0 && report.summary.warning === 0;
      case 'info':
        return report.summary.total === 0;
      default:
        return report.summary.critical === 0;
    }
  }

  /**
   * Get CI/CD exit code based on audit results
   * Returns:
   * - 0: No issues or only info-level findings
   * - 1: Warning-level findings present
   * - 2: Critical-level findings present
   */
  getExitCode(report: AuditReport, failOn: AuditSeverity = 'critical'): number {
    if (report.summary.critical > 0 && ['critical', 'warning', 'info'].includes(failOn)) {
      return 2;
    }
    if (report.summary.warning > 0 && ['warning', 'info'].includes(failOn)) {
      return 1;
    }
    if (report.summary.info > 0 && failOn === 'info') {
      return 1;
    }
    return 0;
  }

  /**
   * Generate CI/CD status badge data
   */
  getBadgeData(report: AuditReport): { label: string; message: string; color: string } {
    const { riskLevel, riskScore } = report.summary;
    
    const colors: Record<string, string> = {
      low: 'brightgreen',
      medium: 'yellow',
      high: 'orange',
      critical: 'red',
    };
    
    // Normalize riskLevel to handle missing or unexpected values
    const normalizedRiskLevel = (riskLevel || '').toLowerCase();
    const color = colors[normalizedRiskLevel] || 'lightgrey';
    const displayLevel = normalizedRiskLevel || 'unknown';
    
    return {
      label: 'DECA Security',
      message: `${displayLevel.toUpperCase()} (${riskScore ?? 0})`,
      color,
    };
  }

  /**
   * Generate GitHub Actions annotation format
   */
  getGitHubAnnotations(report: AuditReport): string[] {
    return report.findings.map(f => {
      const level = f.severity === 'critical' ? 'error' : f.severity === 'warning' ? 'warning' : 'notice';
      return `::${level} file=${f.file},line=${f.line}::${f.message}`;
    });
  }

  /**
   * Check if report exceeds risk threshold
   */
  exceedsRiskThreshold(report: AuditReport, maxRiskScore: number): boolean {
    return report.summary.riskScore > maxRiskScore;
  }

  /**
   * Add custom rule
   */
  addRule(rule: AuditRule): void {
    this.rules.push(rule);
  }

  /**
   * Remove rule by ID
   */
  removeRule(id: string): void {
    this.rules = this.rules.filter(r => r.id !== id);
  }

  /**
   * List available rules
   */
  listRules(): Array<{ id: string; name: string; severity: AuditSeverity; category: AuditCategory }> {
    return this.rules.map(r => ({
      id: r.id,
      name: r.name,
      severity: r.severity,
      category: r.category,
    }));
  }

  // ========================================================================
  // PRIVATE METHODS - Scanning Helpers
  // ========================================================================

  /**
   * Scan a single file against all applicable rules
   */
  private scanFileWithRules(
    file: string,
    content: string,
    rules: AuditRule[]
  ): AuditFinding[] {
    const relativePath = path.relative(this.workspacePath, file);
    const findings: AuditFinding[] = [];
    
    for (const rule of rules) {
      if (!this.ruleAppliesToFile(rule, relativePath)) continue;
      findings.push(...this.scanFileWithRule(content, relativePath, rule));
    }
    
    return findings;
  }

  /**
   * Scan file content against a single rule
   */
  private scanFileWithRule(
    content: string,
    relativePath: string,
    rule: AuditRule
  ): AuditFinding[] {
    const findings: AuditFinding[] = [];
    
    // Pattern-based detection
    if (rule.patterns?.length) {
      findings.push(...this.matchPatternsInContent(content, relativePath, rule));
    }
    
    // Custom detector
    if (rule.detector) {
      findings.push(...this.runCustomDetector(content, relativePath, rule));
    }
    
    return findings;
  }

  /**
   * Match all patterns in a rule against file content
   */
  private matchPatternsInContent(
    content: string,
    relativePath: string,
    rule: AuditRule
  ): AuditFinding[] {
    const findings: AuditFinding[] = [];
    const lines = content.split('\n');
    
    for (const patternDef of rule.patterns!) {
      for (let lineNum = 0; lineNum < lines.length; lineNum++) {
        const line = lines[lineNum];
        patternDef.pattern.lastIndex = 0; // Reset regex state
        
        if (!patternDef.pattern.test(line)) continue;
        
        findings.push(this.buildFinding(rule, patternDef, relativePath, lineNum + 1, line));
      }
    }
    
    return findings;
  }

  /**
   * Build a finding object from rule match data
   */
  private buildFinding(
    rule: AuditRule,
    patternDef: { message: string; fix?: { description: string; suggestion?: string } },
    file: string,
    line: number,
    code: string
  ): AuditFinding {
    return {
      id: rule.id,
      rule: rule.name,
      severity: rule.severity,
      category: rule.category,
      file,
      line,
      timestamp: new Date().toISOString(),
      message: patternDef.message,
      code: code.trim().substring(0, 100),
      fix: patternDef.fix,
    };
  }

  /**
   * Run custom detector function for a rule
   */
  private runCustomDetector(
    content: string,
    relativePath: string,
    rule: AuditRule
  ): AuditFinding[] {
    if (!rule.detector) return [];
    
    try {
      const detectorFindings = rule.detector(content, relativePath);
      return detectorFindings.map(finding => ({
        id: rule.id,
        rule: rule.name,
        severity: rule.severity,
        category: rule.category,
        timestamp: new Date().toISOString(),
        ...finding,
      }));
    } catch (err) {
      console.warn(`Warning: Rule ${rule.id} detector failed on ${relativePath}`);
      return [];
    }
  }

  // ========================================================================
  // PRIVATE METHODS - File Collection
  // ========================================================================

  /**
   * Collect all source files to scan
   */
  private collectFiles(): string[] {
    const files: string[] = [];
    
    // Load config for custom patterns
    const configPath = path.join(this.workspacePath, 'deca.config.json');
    let include = DEFAULT_INCLUDE;
    let exclude = DEFAULT_EXCLUDE;
    
    const config = safeReadJsonFile<{ audit?: { include?: string[]; exclude?: string[] } }>(configPath, {});
    if (config.audit?.include) include = config.audit.include;
    if (config.audit?.exclude) exclude = [...DEFAULT_EXCLUDE, ...config.audit.exclude];
    
    const isIncluded = picomatch(include);
    const isExcluded = picomatch(exclude);
    
    this.walkDir(this.workspacePath, (filePath) => {
      const relativePath = path.relative(this.workspacePath, filePath);
      
      if (isExcluded(relativePath)) return;
      if (!isIncluded(relativePath)) return;
      
      files.push(filePath);
    });
    
    return files;
  }

  /**
   * Walk directory recursively
   */
  private walkDir(dir: string, callback: (filePath: string) => void): void {
    if (!fs.existsSync(dir)) return;
    
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        // Skip common non-source directories
        if (['node_modules', '.git', 'dist', 'build', '.next', 'coverage'].includes(entry.name)) {
          continue;
        }
        this.walkDir(fullPath, callback);
      } else if (entry.isFile()) {
        callback(fullPath);
      }
    }
  }

  /**
   * Check if a rule applies to a given file
   */
  private ruleAppliesToFile(rule: AuditRule, relativePath: string): boolean {
    // Check include patterns
    if (rule.include && rule.include.length > 0) {
      const isIncluded = picomatch(rule.include);
      if (!isIncluded(relativePath)) {
        return false;
      }
    }
    
    // Check exclude patterns
    if (rule.exclude && rule.exclude.length > 0) {
      const isExcluded = picomatch(rule.exclude);
      if (isExcluded(relativePath)) {
        return false;
      }
    }
    
    return true;
  }
}

export default DecaAudit;
