/**
 * deca status / reconcile - Verification commands
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { printBanner } from '../help';

const engine = new DecaEngine();

export async function runReconcile(workspacePath: string, strict: boolean): Promise<void> {
  log('\nReconciling...', colors.cyan);
  
  try {
    // Pass strict mode as an option instead of modifying config file
    const options = strict ? { securityLevel: 'strict' as const } : undefined;
    
    const result = await engine.reconcile(workspacePath, options);
    
    console.log('');
    
    if (result.passed) {
      logSuccess('RECONCILIATION PASSED');
      log(`\n  Modules verified: ${result.mismatches.length === 0 ? 'All' : 'Some'}`, colors.dim);
    } else {
      logError('RECONCILIATION FAILED');
      
      console.log('\nMismatches found:');
      for (const mismatch of result.mismatches) {
        log(`  • ${mismatch.file}: ${mismatch.type}`, colors.red);
        log(`    ${mismatch.details}`, colors.dim);
      }
    }
    
    if (result.warnings && result.warnings.length > 0) {
      console.log('\nWarnings:');
      for (const warning of result.warnings) {
        logWarning(`  ${warning}`);
      }
    }
    
    if (!result.passed) {
      process.exit(1);
    }
  } catch (err: any) {
    logError(`Reconcile failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runStatus(workspacePath: string): Promise<void> {
  try {
    const status = await engine.getStatus(workspacePath);
    
    printBanner();
    
    log('Project Status:', colors.bright);
    console.log('');
    
    if (status.installed) {
      logSuccess(`DECA installed`);
    } else {
      logWarning(`DECA not installed (run "deca init")`);
      return;
    }
    
    if (status.hasBaseline) {
      logSuccess(`Baseline exists`);
    } else {
      logWarning(`No baseline (run "deca install")`);
    }
    
    if (status.hasSession) {
      logInfo(`Active session: ${status.sessionId}`);
    } else {
      log(`  No active session`, colors.dim);
    }
    
    console.log('');
    log(`  Modules: ${status.moduleCount}`, colors.dim);
    log(`  Manifests: ${status.manifestCount}`, colors.dim);
    log(`  Issues: ${status.issueCount}`, colors.dim);
    
    // Show session history
    const historyPath = path.join(workspacePath, '.deca_sessions.log');
    if (fs.existsSync(historyPath)) {
      const history = fs.readFileSync(historyPath, 'utf-8').trim().split('\n');
      const recent = history.slice(-5);
      
      console.log('');
      log('Recent sessions:', colors.bright);
      for (const entry of recent) {
        log(`  ${entry}`, colors.dim);
      }
    }
  } catch (err: any) {
    logError(`Status check failed: ${err.message}`);
    process.exit(1);
  }
}

