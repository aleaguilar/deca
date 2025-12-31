/**
 * deca uninstall - Remove DECA from project
 */

import * as fs from 'fs';
import * as path from 'path';
import { logDebug } from '../../utils/errors';
import { colors, log, logSuccess, logWarning } from '../utils';

export async function runUninstall(workspacePath: string): Promise<void> {
  log('\nUninstalling DECA...', colors.cyan);
  
  // DECA files to remove
  const decaFiles = [
    'DECA_BASELINE.json',
    '.deca_baseline.sha256',
    '.deca_audit.log',
    '.deca_audit.json',
    '.deca_session.json',
    '.deca_sessions.log',
    'deca.config.json',
    'DECA_SESSION_PROMPT.md',
  ];
  
  let removedCount = 0;
  
  // Remove DECA files from root
  for (const file of decaFiles) {
    const filePath = path.join(workspacePath, file);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
        log(`  Removed: ${file}`, colors.dim);
        removedCount++;
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logWarning(`  Failed to remove: ${file} (${errMsg})`);
      }
    }
  }
  
  // Find and remove CONTEXT.yaml files
  function findContextFiles(dir: string): string[] {
    const results: string[] = [];
    try {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        const fullPath = path.join(dir, item.name);
        if (item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules') {
          results.push(...findContextFiles(fullPath));
        } else if (item.name === 'CONTEXT.yaml') {
          results.push(fullPath);
        }
      }
    } catch (error) {
      logDebug(`Permission error scanning directory: ${dir}`, {
        error: error instanceof Error ? error.message : String(error)
      });
    }
    return results;
  }
  
  const contextFiles = findContextFiles(workspacePath);
  for (const file of contextFiles) {
    try {
      fs.unlinkSync(file);
      log(`  Removed: ${path.relative(workspacePath, file)}`, colors.dim);
      removedCount++;
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      logWarning(`  Failed to remove: ${path.relative(workspacePath, file)} (${errMsg})`);
    }
  }
  
  if (removedCount === 0) {
    logWarning('No DECA files found to remove');
  } else {
    logSuccess(`DECA uninstalled (${removedCount} files removed)`);
  }
  
  console.log('');
  log('📋 DECA has been removed from this project.', colors.dim);
  log('   Run "deca init" to reinstall.', colors.dim);
}

