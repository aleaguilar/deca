/**
 * Dependency Cruiser Integration
 * Run and parse dependency-cruiser output
 */
import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { EXEC_MAX_BUFFER_LARGE } from '../constants';
import { safeJsonParse } from '../utils/errors';
import { DepCruiserOutput } from './types';
import { ModuleInfo } from '../types';

// ============================================================================
// DEPENDENCY CRUISER RUNNER
// ============================================================================

/**
 * Run dependency-cruiser and parse output
 * Returns: import graph, orphans, rule violations
 */
export function runDependencyCruiser(
  workspacePath: string,
  sourceRoots: string[]
): DepCruiserOutput | null {
  try {
    const configPath = path.join(workspacePath, '.dependency-cruiser.js');
    const args = ['depcruise'];
    
    if (fs.existsSync(configPath)) {
      args.push('--config', configPath);
    }
    args.push('--output-type', 'json', ...sourceRoots);
    
    const result = spawnSync('npx', args, {
      cwd: workspacePath,
      encoding: 'utf-8',
      maxBuffer: EXEC_MAX_BUFFER_LARGE,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    // dep-cruiser exits non-zero on violations, but still outputs JSON
    const output = result.stdout || '';
    if (output) {
      return safeJsonParse<DepCruiserOutput | null>(output, null, 'dependency-cruiser');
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
 * Extract module info from dependency-cruiser output
 */
export function extractFromDepCruiser(
  output: DepCruiserOutput
): Map<string, Partial<ModuleInfo>> {
  const modules = new Map<string, Partial<ModuleInfo>>();

  for (const mod of output.modules) {
    const imports = mod.dependencies.map(d => d.module);
    
    modules.set(mod.source, {
      path: mod.source,
      imports,
    });
  }

  return modules;
}

/**
 * Extract violations from dependency-cruiser output
 */
export function extractViolations(
  output: DepCruiserOutput
): Array<{ from: string; to: string; rule: string }> {
  return output.summary.violations.map(v => ({
    from: v.from,
    to: v.to,
    rule: v.rule.name
  }));
}

/**
 * Extract orphan files from dependency-cruiser output
 */
export function extractOrphans(output: DepCruiserOutput): string[] {
  return output.modules
    .filter(mod => mod.orphan)
    .map(mod => mod.source);
}

