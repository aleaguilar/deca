/**
 * Madge Integration
 * Run madge for circular dependencies and orphan detection
 */
import { spawnSync } from 'child_process';
import { safeJsonParse } from '../utils/errors';

// ============================================================================
// MADGE RUNNERS
// ============================================================================

/**
 * Run madge for circular dependencies
 */
export function runMadgeCircular(
  workspacePath: string,
  sourceRoot: string
): string[][] | null {
  try {
    const result = spawnSync('npx', ['madge', '--circular', '--json', sourceRoot], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.stdout) {
      return safeJsonParse<string[][] | null>(result.stdout, null, 'madge circular');
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Run madge for orphan detection
 */
export function runMadgeOrphans(
  workspacePath: string,
  sourceRoot: string
): string[] | null {
  try {
    const result = spawnSync('npx', ['madge', '--orphans', '--json', sourceRoot], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.stdout) {
      return safeJsonParse<string[] | null>(result.stdout, null, 'madge orphans');
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Run madge to find what imports a given file (reverse deps)
 */
export function runMadgeDepends(
  workspacePath: string,
  filePath: string,
  sourceRoot: string
): string[] | null {
  try {
    const result = spawnSync('npx', ['madge', '--depends', filePath, '--json', sourceRoot], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    if (result.stdout) {
      return safeJsonParse<string[] | null>(result.stdout, null, 'madge depends');
    }
    return null;
  } catch {
    return null;
  }
}

