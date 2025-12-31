/**
 * DECA Tool Integration Layer
 * 
 * Orchestrates external analysis tools to extract module metadata.
 * Uses existing tools (dependency-cruiser, madge, knip, ts-prune) 
 * instead of reimplementing detection logic.
 */
import * as fs from 'fs';
import * as path from 'path';
import { ModuleExports, ModuleInfo } from '../types';
import { AnalysisResult, DepCruiserOutput, KnipOutput, TsPruneOutput } from './types';
import { detectAvailableTools, isToolAvailable, checkToolsInstalled, installMissingTools } from './runner';
import { runDependencyCruiser, extractFromDepCruiser, extractViolations, extractOrphans } from './depcruiser';
import { runMadgeCircular, runMadgeOrphans, runMadgeDepends } from './madge';
import { runKnip, getUnusedExports } from './knip';
import { runTsPrune } from './ts-prune';
import { extractExportsWithTS } from './ts-visitor';

// ============================================================================
// TOOL INTEGRATION CLASS
// ============================================================================

export class ToolIntegration {
  private workspacePath: string;
  private toolsAvailable: Map<string, boolean>;

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
    this.toolsAvailable = detectAvailableTools(workspacePath);
  }

  /**
   * Check if a tool is available
   */
  isToolAvailable(tool: string): boolean {
    return isToolAvailable(this.toolsAvailable, tool);
  }

  // ==========================================================================
  // DEPENDENCY-CRUISER
  // ==========================================================================

  runDependencyCruiser(sourceRoots: string[]): DepCruiserOutput | null {
    if (!this.isToolAvailable('depcruise')) {
      console.warn('dependency-cruiser not available');
      return null;
    }
    return runDependencyCruiser(this.workspacePath, sourceRoots);
  }

  extractFromDepCruiser(output: DepCruiserOutput): Map<string, Partial<ModuleInfo>> {
    return extractFromDepCruiser(output);
  }

  // ==========================================================================
  // MADGE
  // ==========================================================================

  runMadgeCircular(sourceRoot: string): string[][] | null {
    if (!this.isToolAvailable('madge')) return null;
    return runMadgeCircular(this.workspacePath, sourceRoot);
  }

  runMadgeOrphans(sourceRoot: string): string[] | null {
    if (!this.isToolAvailable('madge')) return null;
    return runMadgeOrphans(this.workspacePath, sourceRoot);
  }

  runMadgeDepends(filePath: string, sourceRoot: string): string[] | null {
    if (!this.isToolAvailable('madge')) return null;
    return runMadgeDepends(this.workspacePath, filePath, sourceRoot);
  }

  // ==========================================================================
  // KNIP
  // ==========================================================================

  runKnip(): KnipOutput | null {
    if (!this.isToolAvailable('knip')) return null;
    return runKnip(this.workspacePath);
  }

  getUnusedExports(knipOutput: KnipOutput): Map<string, string[]> {
    return getUnusedExports(knipOutput);
  }

  // ==========================================================================
  // TS-PRUNE
  // ==========================================================================

  runTsPrune(): TsPruneOutput[] | null {
    if (!this.isToolAvailable('ts-prune')) return null;
    return runTsPrune(this.workspacePath);
  }

  // ==========================================================================
  // TYPESCRIPT AST
  // ==========================================================================

  extractExportsWithTS(filePath: string): ModuleExports | null {
    return extractExportsWithTS(filePath);
  }

  // ==========================================================================
  // COMBINED ANALYSIS
  // ==========================================================================

  async runFullAnalysis(sourceRoots: string[]): Promise<AnalysisResult> {
    const result: AnalysisResult = {
      imports: new Map<string, string[]>(),
      exports: new Map<string, ModuleExports>(),
      orphans: [],
      circular: [],
      unusedExports: new Map<string, string[]>(),
      violations: []
    };

    // Run dependency-cruiser for imports and violations
    const depCruiserOutput = this.runDependencyCruiser(sourceRoots);
    if (depCruiserOutput) {
      for (const mod of depCruiserOutput.modules) {
        result.imports.set(mod.source, mod.dependencies.map(d => d.module));
      }
      result.orphans = extractOrphans(depCruiserOutput);
      result.violations = extractViolations(depCruiserOutput);
    }

    // Run madge for circular deps
    for (const root of sourceRoots) {
      const circular = this.runMadgeCircular(path.join(this.workspacePath, root));
      if (circular) {
        result.circular.push(...circular);
      }
    }

    // Run knip for unused exports
    const knipOutput = this.runKnip();
    if (knipOutput) {
      result.unusedExports = this.getUnusedExports(knipOutput);
    }

    // Extract exports using TypeScript compiler for each file
    for (const [filePath] of result.imports) {
      const fullPath = path.join(this.workspacePath, filePath);
      if (fs.existsSync(fullPath)) {
        const exports = this.extractExportsWithTS(fullPath);
        if (exports) {
          result.exports.set(filePath, exports);
        }
      }
    }

    return result;
  }
}

// ============================================================================
// RE-EXPORTS
// ============================================================================

export { checkToolsInstalled, installMissingTools } from './runner';
export { extractExportsWithTS } from './ts-visitor';
export * from './types';

