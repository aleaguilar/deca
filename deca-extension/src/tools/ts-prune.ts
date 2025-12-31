/**
 * ts-prune Integration
 * Run ts-prune to find unused TypeScript exports
 */
import { spawnSync } from 'child_process';
import { TsPruneOutput } from './types';

// ============================================================================
// TS-PRUNE RUNNER
// ============================================================================

/**
 * Run ts-prune to find unused TypeScript exports
 */
export function runTsPrune(workspacePath: string): TsPruneOutput[] | null {
  try {
    const result = spawnSync('npx', ['ts-prune'], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 30000
    });
    
    const output = result.stdout || '';
    if (!output.trim()) return null;
    
    // ts-prune outputs line-by-line, not JSON array
    return parseTsPruneOutput(output);
  } catch {
    return null;
  }
}

// ============================================================================
// OUTPUT PARSING
// ============================================================================

/**
 * Parse ts-prune line-by-line output
 * Format: "src/file.ts:10 - exportName"
 */
export function parseTsPruneOutput(output: string): TsPruneOutput[] {
  const lines = output.trim().split('\n');
  const outputs: TsPruneOutput[] = [];
  
  for (const line of lines) {
    const match = line.match(/^(.+):(\d+) - (.+)$/);
    if (match) {
      outputs.push({
        file: match[1],
        line: parseInt(match[2], 10),
        export: match[3]
      });
    }
  }
  
  return outputs;
}

/**
 * Group ts-prune results by file
 */
export function groupByFile(outputs: TsPruneOutput[]): Map<string, TsPruneOutput[]> {
  const byFile = new Map<string, TsPruneOutput[]>();
  
  for (const output of outputs) {
    if (!byFile.has(output.file)) {
      byFile.set(output.file, []);
    }
    byFile.get(output.file)!.push(output);
  }
  
  return byFile;
}

