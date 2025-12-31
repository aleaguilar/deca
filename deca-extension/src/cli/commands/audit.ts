/**
 * deca audit - Security & Quality Audit commands
 */

import * as path from 'path';
import { DecaAudit } from '../../audit';
import { colors, log, logSuccess, logError, logInfo, severityColors } from '../utils';

export async function runAudit(
  workspacePath: string,
  options: {
    rules?: string[];
    output?: string;
    format?: 'markdown' | 'json' | 'console';
    category?: string;
    failOn?: string;
    cleanup?: boolean;
    noSave?: boolean;
  }
): Promise<void> {
  // Handle cleanup command
  if (options.cleanup) {
    const { cleanupOldAudits, AUDIT_DIR, MAX_AUDIT_REPORTS } = await import('../../audit/AuditReport');
    const deleted = cleanupOldAudits(workspacePath);
    if (deleted > 0) {
      logSuccess(`Cleaned up ${deleted} old audit report(s)`);
    } else {
      logInfo(`No old reports to clean (keeping last ${MAX_AUDIT_REPORTS} in ${AUDIT_DIR}/)`);
    }
    return;
  }

  log('\nRunning DECA Security & Quality Audit...', colors.cyan);
  log('(This is isolated from core DECA verification)', colors.dim);
  console.log('');
  
  try {
    const audit = new DecaAudit(workspacePath);
    
    // Parse options
    const auditOptions: Parameters<typeof audit.run>[0] = {};
    
    if (options.rules && options.rules.length > 0) {
      auditOptions.rules = options.rules;
    }
    
    if (options.category) {
      auditOptions.categories = [options.category as any];
    }
    
    if (options.failOn) {
      auditOptions.failOn = options.failOn as any;
    }
    
    // Run audit
    const report = await audit.run(auditOptions);
    
    // Console output (always show summary)
    console.log(audit.formatReport(report, 'console'));
    
    // Save report unless --no-save specified
    if (!options.noSave) {
      const { generateReportFilename, saveReport, getAuditPath, cleanupOldAudits, AUDIT_DIR } = await import('../../audit/AuditReport');
      
      if (options.output) {
        // Custom output path
        const ext = options.output.endsWith('.json') ? 'json' : 'markdown';
        const outputPath = path.resolve(workspacePath, options.output);
        saveReport(report, outputPath, ext as any);
        log(`📄 Report saved: ${outputPath}`, colors.green);
      } else if (report.findings.length > 0) {
        // Auto-save to .deca/audits/
        const saveFormat = options.format === 'json' ? 'json' : 'markdown';
        const filename = generateReportFilename(saveFormat);
        const outputPath = getAuditPath(workspacePath, filename);
        saveReport(report, outputPath, saveFormat);
        log(`📄 Report saved: ${AUDIT_DIR}/${filename}`, colors.green);
        
        // Auto-cleanup old reports
        const deleted = cleanupOldAudits(workspacePath);
        if (deleted > 0) {
          log(`🧹 Cleaned up ${deleted} old report(s)`, colors.dim);
        }
      }
    }
    
    // Exit code based on severity threshold
    const failOn = options.failOn || 'critical';
    if (!audit.passes(report, failOn as any)) {
      process.exit(1);
    }
    
  } catch (err: any) {
    logError(`Audit failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runAuditRules(): Promise<void> {
  log('\nAvailable Audit Rules:', colors.cyan);
  console.log('');
  
  const audit = new DecaAudit(process.cwd());
  const rules = audit.listRules();
  
  // Group by category
  const byCategory = new Map<string, typeof rules>();
  for (const rule of rules) {
    const cat = rule.category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(rule);
  }
  
  for (const [category, catRules] of byCategory) {
    log(`📁 ${category.toUpperCase()}`, colors.bright);
    for (const rule of catRules) {
      const color = severityColors[rule.severity] || colors.reset;
      log(`  ${color}[${rule.severity.toUpperCase().padEnd(8)}]${colors.reset} ${rule.id}: ${rule.name}`);
    }
    console.log('');
  }
  
  log(`Total: ${rules.length} rules`, colors.dim);
}

