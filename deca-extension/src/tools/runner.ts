/**
 * Tool Runner Utilities
 * Common utilities for running external tools
 */
import { spawnSync } from 'child_process';

// ============================================================================
// CONSTANTS
// ============================================================================

/** List of supported analysis tools */
export const SUPPORTED_TOOLS = ['depcruise', 'madge', 'knip', 'ts-prune', 'sg'] as const;

export type SupportedTool = typeof SUPPORTED_TOOLS[number];

/** Map of tool commands to npm package names */
export const TOOL_PACKAGES: Record<string, string> = {
  'depcruise': 'dependency-cruiser',
  'madge': 'madge',
  'knip': 'knip',
  'ts-prune': 'ts-prune',
  'sg': '@ast-grep/cli'
};

// ============================================================================
// TOOL DETECTION
// ============================================================================

/**
 * Detect which tools are installed (secure: uses spawnSync to prevent command injection)
 */
export function detectAvailableTools(workspacePath: string): Map<string, boolean> {
  const toolsAvailable = new Map<string, boolean>();
  
  for (const tool of SUPPORTED_TOOLS) {
    try {
      const result = spawnSync('npx', [tool, '--version'], { 
        cwd: workspacePath, 
        stdio: 'pipe',
        shell: false 
      });
      toolsAvailable.set(tool, result.status === 0);
    } catch {
      toolsAvailable.set(tool, false);
    }
  }
  
  return toolsAvailable;
}

/**
 * Check if a specific tool is available
 */
export function isToolAvailable(
  toolsMap: Map<string, boolean>, 
  tool: string
): boolean {
  return toolsMap.get(tool) ?? false;
}

// ============================================================================
// TOOL INSTALLATION
// ============================================================================

/**
 * Install missing tools via npm
 */
export function installMissingTools(workspacePath: string, tools: string[]): void {
  if (tools.length === 0) return;
  
  const packagesToInstall = tools.map(t => TOOL_PACKAGES[t] || t);
  
  try {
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

/**
 * Quick check: Are analysis tools installed?
 */
export function checkToolsInstalled(workspacePath: string): {
  installed: string[];
  missing: string[];
} {
  const toolsMap = detectAvailableTools(workspacePath);
  const toolNames = ['depcruise', 'madge', 'knip', 'ts-prune'];
  
  const installed: string[] = [];
  const missing: string[] = [];
  
  for (const tool of toolNames) {
    if (isToolAvailable(toolsMap, tool)) {
      installed.push(tool);
    } else {
      missing.push(tool);
    }
  }
  
  return { installed, missing };
}

