/**
 * DECA Tool Integration Layer (v0.5.3)
 * 
 * Orchestrates external analysis tools to extract module metadata.
 * Uses existing tools (dependency-cruiser, madge, knip, ts-prune) 
 * instead of reimplementing detection logic.
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { EXEC_MAX_BUFFER_LARGE } from './constants';
import { safeJsonParse } from './utils/errors';
import {
  ModuleInfo,
  ModuleExports,
  EndpointInfo,
  ModuleDatabaseUsage,
  EnvVarUsage,
  ExportedFunction,
  ExportedType,
  ExportedComponent,
  ExportedHook
} from './types';

// ============================================================================
// TYPES FOR TOOL OUTPUTS
// ============================================================================

interface DepCruiserModule {
  source: string;
  dependencies: Array<{
    resolved: string;
    module: string;
    moduleSystem: string;
    dynamic: boolean;
  }>;
  orphan?: boolean;
  valid?: boolean;
}

interface DepCruiserOutput {
  modules: DepCruiserModule[];
  summary: {
    violations: Array<{
      type: string;
      from: string;
      to: string;
      rule: { name: string; severity: string };
    }>;
    totalCruised: number;
    totalDependenciesCruised: number;
  };
}

interface MadgeOutput {
  [file: string]: string[];
}

interface KnipOutput {
  files: string[];
  issues: Array<{
    type: 'file' | 'export' | 'dependency';
    filePath?: string;
    symbol?: string;
    line?: number;
  }>;
}

interface TsPruneOutput {
  file: string;
  export: string;
  line: number;
}

// ============================================================================
// TOOL RUNNER
// ============================================================================

export class ToolIntegration {
  private workspacePath: string;
  private toolsAvailable: Map<string, boolean> = new Map();

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
    this.detectAvailableTools();
  }

  /**
   * Detect which tools are installed (secure: uses spawnSync to prevent command injection)
   */
  private detectAvailableTools(): void {
    const tools = ['depcruise', 'madge', 'knip', 'ts-prune', 'sg'];
    
    for (const tool of tools) {
      try {
        // Use spawnSync with array arguments to prevent command injection
        const result = spawnSync('npx', [tool, '--version'], { 
          cwd: this.workspacePath, 
          stdio: 'pipe',
          shell: false 
        });
        this.toolsAvailable.set(tool, result.status === 0);
      } catch {
        this.toolsAvailable.set(tool, false);
      }
    }
  }

  /**
   * Check if a tool is available
   */
  isToolAvailable(tool: string): boolean {
    return this.toolsAvailable.get(tool) ?? false;
  }

  // ==========================================================================
  // DEPENDENCY-CRUISER INTEGRATION
  // ==========================================================================

  /**
   * Run dependency-cruiser and parse output
   * Returns: import graph, orphans, rule violations
   */
  runDependencyCruiser(sourceRoots: string[]): DepCruiserOutput | null {
    if (!this.isToolAvailable('depcruise')) {
      console.warn('dependency-cruiser not available');
      return null;
    }

    try {
      const configPath = path.join(this.workspacePath, '.dependency-cruiser.js');
      const args = ['depcruise'];
      if (fs.existsSync(configPath)) {
        args.push('--config', configPath);
      }
      args.push('--output-type', 'json', ...sourceRoots);
      
      const result = spawnSync('npx', args, {
        cwd: this.workspacePath,
        encoding: 'utf-8',
        maxBuffer: EXEC_MAX_BUFFER_LARGE,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      
      // dep-cruiser exits non-zero on violations, but still outputs JSON
      const output = result.stdout || '';
      if (output) {
        const parsed = safeJsonParse<DepCruiserOutput | null>(output, null, 'dependency-cruiser');
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Extract module info from dependency-cruiser output
   */
  extractFromDepCruiser(output: DepCruiserOutput): Map<string, Partial<ModuleInfo>> {
    const modules = new Map<string, Partial<ModuleInfo>>();

    for (const mod of output.modules) {
      const imports = mod.dependencies.map(d => d.module);
      const isOrphan = mod.orphan ?? false;
      
      modules.set(mod.source, {
        path: mod.source,
        imports,
        // orphan info can be used for warnings
      });
    }

    return modules;
  }

  // ==========================================================================
  // MADGE INTEGRATION
  // ==========================================================================

  /**
   * Run madge for circular dependencies
   */
  runMadgeCircular(sourceRoot: string): string[][] | null {
    if (!this.isToolAvailable('madge')) return null;

    try {
      const result = spawnSync('npx', ['madge', '--circular', '--json', sourceRoot], {
        cwd: this.workspacePath,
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
  runMadgeOrphans(sourceRoot: string): string[] | null {
    if (!this.isToolAvailable('madge')) return null;

    try {
      const result = spawnSync('npx', ['madge', '--orphans', '--json', sourceRoot], {
        cwd: this.workspacePath,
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
  runMadgeDepends(filePath: string, sourceRoot: string): string[] | null {
    if (!this.isToolAvailable('madge')) return null;

    try {
      const result = spawnSync('npx', ['madge', '--depends', filePath, '--json', sourceRoot], {
        cwd: this.workspacePath,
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

  // ==========================================================================
  // KNIP INTEGRATION
  // ==========================================================================

  /**
   * Run knip to find unused code
   */
  runKnip(): KnipOutput | null {
    if (!this.isToolAvailable('knip')) return null;

    try {
      const result = spawnSync('npx', ['knip', '--reporter', 'json'], {
        cwd: this.workspacePath,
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

  /**
   * Extract unused exports from knip output
   */
  getUnusedExports(knipOutput: KnipOutput): Map<string, string[]> {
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

  // ==========================================================================
  // TS-PRUNE INTEGRATION
  // ==========================================================================

  /**
   * Run ts-prune to find unused TypeScript exports
   */
  runTsPrune(): TsPruneOutput[] | null {
    if (!this.isToolAvailable('ts-prune')) return null;

    try {
      const result = spawnSync('npx', ['ts-prune', '--json'], {
        cwd: this.workspacePath,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
      
      const output = result.stdout || '';
      if (!output.trim()) return null;
      
      // ts-prune outputs line-by-line, not JSON array
      const lines = output.trim().split('\n');
      const outputs: TsPruneOutput[] = [];
      
      for (const line of lines) {
        // Format: "src/file.ts:10 - exportName"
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
    } catch {
      return null;
    }
  }

  // ==========================================================================
  // TYPESCRIPT COMPILER API INTEGRATION
  // ==========================================================================

  /**
   * Use TypeScript compiler to extract detailed exports
   * This is more accurate than regex
   */
  extractExportsWithTS(filePath: string): ModuleExports | null {
    try {
      const ts = require('typescript');
      const content = fs.readFileSync(filePath, 'utf-8');
      
      const sourceFile = ts.createSourceFile(
        filePath,
        content,
        ts.ScriptTarget.Latest,
        true
      );

      const result: ModuleExports = {
        functions: [],
        components: [],
        hooks: [],
        types: [],
        constants: [],
        raw: []
      };

      const visit = (node: any) => {
        // Check for exports
        const isExported = node.modifiers?.some(
          (m: any) => m.kind === ts.SyntaxKind.ExportKeyword
        );

        if (!isExported && !ts.isExportDeclaration(node) && !ts.isExportAssignment(node)) {
          ts.forEachChild(node, visit);
          return;
        }

        // Function declaration
        if (ts.isFunctionDeclaration(node) && node.name) {
          const name = node.name.text;
          const isAsync = node.modifiers?.some(
            (m: any) => m.kind === ts.SyntaxKind.AsyncKeyword
          ) ?? false;
          
          if (name.startsWith('use') && name.length > 3) {
            result.hooks.push({ name });
          } else {
            result.functions.push({ name, async: isAsync });
          }
          result.raw.push(name);
        }

        // Variable declaration (const X = ...)
        if (ts.isVariableStatement(node)) {
          for (const decl of node.declarationList.declarations) {
            if (ts.isIdentifier(decl.name)) {
              const name = decl.name.text;
              
              // Check if it's a function (arrow function)
              if (decl.initializer && 
                  (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
                const isAsync = decl.initializer.modifiers?.some(
                  (m: any) => m.kind === ts.SyntaxKind.AsyncKeyword
                ) ?? false;
                
                // Check for React component (capitalized, returns JSX)
                if (/^[A-Z]/.test(name)) {
                  result.components.push({ name });
                } else if (name.startsWith('use') && name.length > 3) {
                  result.hooks.push({ name });
                } else {
                  result.functions.push({ name, async: isAsync });
                }
              } else {
                result.constants.push(name);
              }
              result.raw.push(name);
            }
          }
        }

        // Type/Interface/Enum/Class
        if (ts.isTypeAliasDeclaration(node) && node.name) {
          result.types.push({ name: node.name.text, kind: 'type' });
          result.raw.push(node.name.text);
        }
        if (ts.isInterfaceDeclaration(node) && node.name) {
          result.types.push({ name: node.name.text, kind: 'interface' });
          result.raw.push(node.name.text);
        }
        if (ts.isEnumDeclaration(node) && node.name) {
          result.types.push({ name: node.name.text, kind: 'enum' });
          result.raw.push(node.name.text);
        }
        if (ts.isClassDeclaration(node) && node.name) {
          result.types.push({ name: node.name.text, kind: 'class' });
          result.raw.push(node.name.text);
        }

        // Default export
        if (ts.isExportAssignment(node)) {
          result.raw.push('default');
        }

        ts.forEachChild(node, visit);
      };

      visit(sourceFile);
      return result;
    } catch {
      return null;
    }
  }

  // ==========================================================================
  // COMBINED ANALYSIS
  // ==========================================================================

  /**
   * Run all available tools and combine results
   */
  async runFullAnalysis(sourceRoots: string[]): Promise<{
    imports: Map<string, string[]>;
    exports: Map<string, ModuleExports>;
    orphans: string[];
    circular: string[][];
    unusedExports: Map<string, string[]>;
    violations: Array<{ from: string; to: string; rule: string }>;
  }> {
    const result = {
      imports: new Map<string, string[]>(),
      exports: new Map<string, ModuleExports>(),
      orphans: [] as string[],
      circular: [] as string[][],
      unusedExports: new Map<string, string[]>(),
      violations: [] as Array<{ from: string; to: string; rule: string }>
    };

    // Run dependency-cruiser for imports and violations
    const depCruiserOutput = this.runDependencyCruiser(sourceRoots);
    if (depCruiserOutput) {
      for (const mod of depCruiserOutput.modules) {
        result.imports.set(mod.source, mod.dependencies.map(d => d.module));
        if (mod.orphan) {
          result.orphans.push(mod.source);
        }
      }
      
      for (const violation of depCruiserOutput.summary.violations) {
        result.violations.push({
          from: violation.from,
          to: violation.to,
          rule: violation.rule.name
        });
      }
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
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Quick check: Are analysis tools installed?
 */
export function checkToolsInstalled(workspacePath: string): {
  installed: string[];
  missing: string[];
} {
  const tools = new ToolIntegration(workspacePath);
  const toolNames = ['depcruise', 'madge', 'knip', 'ts-prune'];
  
  const installed: string[] = [];
  const missing: string[] = [];
  
  for (const tool of toolNames) {
    if (tools.isToolAvailable(tool)) {
      installed.push(tool);
    } else {
      missing.push(tool);
    }
  }
  
  return { installed, missing };
}

/**
 * Install missing tools
 */
export function installMissingTools(workspacePath: string, tools: string[]): void {
  if (tools.length === 0) return;
  
  const packageMap: Record<string, string> = {
    'depcruise': 'dependency-cruiser',
    'madge': 'madge',
    'knip': 'knip',
    'ts-prune': 'ts-prune',
    'sg': '@ast-grep/cli'
  };
  
  const packagesToInstall = tools.map(t => packageMap[t] || t);
  
  try {
    // Use spawnSync with array arguments to prevent command injection
    const result = spawnSync('npm', ['install', '-D', ...packagesToInstall], { 
      cwd: workspacePath, 
      stdio: 'inherit',
      shell: false 
    });
    if (result.status !== 0) {
      throw new Error('npm install failed');
    }
  } catch {
    console.error('Failed to install tools:', packagesToInstall.join(' '));
  }
}
