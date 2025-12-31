/**
 * Taskmaster Integration Utilities
 * 
 * Version detection, status checking, and integration management
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { safeJsonParse } from '../../utils/errors';
import { taskmasterConfigsExist } from './config';

// ============================================================================
// VERSION DETECTION
// ============================================================================

/**
 * Minimum recommended Taskmaster version
 */
const MIN_TASKMASTER_VERSION = '0.40.0';

/**
 * Detect installed Taskmaster version
 */
export function detectTaskmasterVersion(workspacePath: string): string | null {
  // Try 1: Check node_modules
  const localPkgPath = path.join(workspacePath, 'node_modules', 'task-master-ai', 'package.json');
  if (fs.existsSync(localPkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(localPkgPath, 'utf-8'));
      if (pkg.version) return pkg.version;
    } catch {
      // Continue to next method
    }
  }
  
  // Try 2: Run npx task-master-ai --version
  try {
    const result = spawnSync('npx', ['-y', 'task-master-ai', '--version'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 10000
    });
    
    if (result.status === 0 && result.stdout) {
      // Extract version from output (e.g., "task-master-ai v0.40.1")
      const match = result.stdout.match(/v?(\d+\.\d+\.\d+)/);
      if (match) return match[1];
    }
  } catch {
    // Version detection failed
  }
  
  return null;
}

/**
 * Compare semver versions
 * Returns: 1 if a > b, -1 if a < b, 0 if equal
 */
function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10));
  const pb = b.split('.').map(n => parseInt(n, 10));
  
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  
  return 0;
}

/**
 * Check if Taskmaster version is outdated
 */
export function isTaskmasterOutdated(version: string | null): boolean {
  if (!version) return false; // Can't determine, assume OK
  return compareSemver(version, MIN_TASKMASTER_VERSION) < 0;
}

// ============================================================================
// STATUS CHECKING
// ============================================================================

export interface TaskmasterStatus {
  installed: boolean;
  version: string | null;
  outdated: boolean;
  minVersion: string;
  configExists: boolean;
  mcpExists: boolean;
  enabled: boolean;
  tasksCount: number;
}

/**
 * Get comprehensive Taskmaster status
 */
export function getTaskmasterStatus(workspacePath: string): TaskmasterStatus {
  const configs = taskmasterConfigsExist(workspacePath);
  const version = detectTaskmasterVersion(workspacePath);
  
  // Check if enabled in deca.config.json
  const decaConfigPath = path.join(workspacePath, 'deca.config.json');
  let enabled = false;
  if (fs.existsSync(decaConfigPath)) {
    const config = safeJsonParse<{ taskmaster?: { enabled?: boolean } }>(
      fs.readFileSync(decaConfigPath, 'utf-8'),
      {},
      'deca.config.json'
    );
    enabled = config.taskmaster?.enabled === true;
  }
  
  // Count tasks
  let tasksCount = 0;
  const tasksPath = path.join(workspacePath, '.taskmaster', 'tasks', 'tasks.json');
  if (fs.existsSync(tasksPath)) {
    const data = safeJsonParse<{ tasks?: any[] }>(
      fs.readFileSync(tasksPath, 'utf-8'),
      { tasks: [] },
      'tasks.json'
    );
    tasksCount = data.tasks?.length || 0;
  }
  
  return {
    installed: version !== null,
    version,
    outdated: isTaskmasterOutdated(version),
    minVersion: MIN_TASKMASTER_VERSION,
    configExists: configs.configExists,
    mcpExists: configs.mcpExists,
    enabled,
    tasksCount
  };
}

// ============================================================================
// TASKMASTER AVAILABILITY CHECK
// ============================================================================

/**
 * Check if Taskmaster CLI is available
 */
export function isTaskmasterAvailable(): boolean {
  try {
    const result = spawnSync('npx', ['-y', 'task-master-ai', '--help'], {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 10000
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

