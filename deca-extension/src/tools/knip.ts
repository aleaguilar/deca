/**
 * Knip Integration
 * Run knip to find unused code
 */
import { spawnSync } from 'child_process';
import { safeJsonParse } from '../utils/errors';
import { KnipOutput } from './types';

// ============================================================================
// KNIP RUNNER
// ============================================================================

/**
 * Run knip to find unused code
 */
export function runKnip(workspacePath: string): KnipOutput | null {
  try {
    const result = spawnSync('npx', ['knip', '--reporter', 'json'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    // knip exits non-zero when it finds issues, but still outputs JSON
    const output = result.stdout || '';
    if (output) {
      return safeJsonParse<KnipOutput | null>(output, null, 'knip');
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================================
// OUTPUT EXTRACTION
// ============================================================================

/**
 * Extract unused exports from knip output
 */
export function getUnusedExports(knipOutput: KnipOutput): Map<string, string[]> {
  const unusedByFile = new Map<string, string[]>();

  for (const issue of knipOutput.issues) {
    if (issue.type === 'export' && issue.filePath && issue.symbol) {
      if (!unusedByFile.has(issue.filePath)) {
        unusedByFile.set(issue.filePath, []);
      }
      unusedByFile.get(issue.filePath)!.push(issue.symbol);
    }
  }

  return unusedByFile;
}

/**
 * Extract unused files from knip output
 */
export function getUnusedFiles(knipOutput: KnipOutput): string[] {
  return knipOutput.files;
}

/**
 * Extract unused dependencies from knip output
 */
export function getUnusedDependencies(knipOutput: KnipOutput): string[] {
  return knipOutput.issues
    .filter(issue => issue.type === 'dependency' && issue.symbol)
    .map(issue => issue.symbol!);
}

