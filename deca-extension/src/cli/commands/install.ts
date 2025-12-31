/**
 * deca install / update - Baseline management commands
 */

import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError } from '../utils';

const engine = new DecaEngine();

export async function runInstall(workspacePath: string): Promise<void> {
  log('\nRegenerating DECA baseline...', colors.cyan);
  
  try {
    await engine.install(workspacePath);
    logSuccess('Baseline regenerated successfully!');
  } catch (err: any) {
    logError(`Install failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runUpdate(workspacePath: string): Promise<void> {
  log('\nUpdating DECA baseline (incremental)...', colors.cyan);
  
  try {
    const result = await engine.update(workspacePath);
    
    if (result.added.length === 0 && result.removed.length === 0 && result.modified.length === 0) {
      log('  No changes detected — baseline is up to date', colors.green);
      return;
    }
    
    console.log('');
    log('📊 Changes detected:', colors.bright);
    
    if (result.added.length > 0) {
      log(`  ${colors.green}+ Added:${colors.reset} ${result.added.length} file(s)`, colors.reset);
      for (const file of result.added.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.added.length > 5) {
        log(`    ... and ${result.added.length - 5} more`, colors.dim);
      }
    }
    
    if (result.removed.length > 0) {
      log(`  ${colors.red}- Removed:${colors.reset} ${result.removed.length} file(s)`, colors.reset);
      for (const file of result.removed.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.removed.length > 5) {
        log(`    ... and ${result.removed.length - 5} more`, colors.dim);
      }
    }
    
    if (result.modified.length > 0) {
      log(`  ${colors.yellow}~ Modified:${colors.reset} ${result.modified.length} file(s)`, colors.reset);
      for (const file of result.modified.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.modified.length > 5) {
        log(`    ... and ${result.modified.length - 5} more`, colors.dim);
      }
    }
    
    log(`  ${colors.dim}○ Unchanged:${colors.reset} ${result.unchanged} file(s)`, colors.reset);
    
    console.log('');
    logSuccess('Baseline updated successfully!');
    
  } catch (err: any) {
    logError(`Update failed: ${err.message}`);
    
    if (err.message.includes('No baseline found')) {
      log('Run "deca init" to create a baseline first.', colors.dim);
    }
    process.exit(1);
  }
}

