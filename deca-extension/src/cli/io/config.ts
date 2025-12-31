/**
 * CLI Configuration I/O
 * Safe reading/writing of DECA and Taskmaster config files
 */

import * as fs from 'fs';
import * as path from 'path';
import { safeJsonParse } from '../../utils/errors';
import { DecaConfig, TaskmasterConfig, DEFAULT_TASKMASTER } from '../../types/config';

// ============================================================================
// CONFIG LOADING WITH v0.8.0 DEFAULTS
// ============================================================================

/**
 * Load DECA config with v0.8.0 defaults applied
 */
export function loadConfigWithDefaults(workspacePath: string): DecaConfig {
  const configPath = path.join(workspacePath, 'deca.config.json');
  
  if (!fs.existsSync(configPath)) {
    return {
      sourceRoots: ['src'],
      exclude: [],
      manifestLocation: 'colocated',
      checkUpdates: true,
      taskmaster: DEFAULT_TASKMASTER,
      recipes: {}
    };
  }
  
  const config = safeJsonParse<Partial<DecaConfig>>(
    fs.readFileSync(configPath, 'utf-8'),
    {},
    'deca.config.json'
  );
  
  // Apply v0.8.0 defaults
  return {
    sourceRoots: config.sourceRoots || ['src'],
    exclude: config.exclude || [],
    manifestLocation: config.manifestLocation || 'colocated',
    ...config,
    checkUpdates: config.checkUpdates ?? true,
    taskmaster: {
      ...DEFAULT_TASKMASTER,
      ...config.taskmaster
    },
    recipes: config.recipes ?? {}
  };
}

/**
 * Save/update specific config fields (preserves unknown keys)
 */
export function updateConfig(workspacePath: string, updates: Partial<DecaConfig>): void {
  const configPath = path.join(workspacePath, 'deca.config.json');
  
  let existing: Record<string, unknown> = {};
  if (fs.existsSync(configPath)) {
    existing = safeJsonParse(
      fs.readFileSync(configPath, 'utf-8'),
      {},
      'deca.config.json'
    );
  }
  
  // Deep merge for nested objects like taskmaster
  const merged = { ...existing };
  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined) {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        merged[key] = { ...(existing[key] as object || {}), ...value };
      } else {
        merged[key] = value;
      }
    }
  }
  
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2));
}

/**
 * Check if Taskmaster is enabled in deca.config.json
 */
export function isTaskmasterEnabled(workspacePath: string): boolean {
  const configPath = path.join(workspacePath, 'deca.config.json');
  if (!fs.existsSync(configPath)) return false;
  
  const config = safeJsonParse<{ taskmaster?: { enabled?: boolean } }>(
    fs.readFileSync(configPath, 'utf-8'),
    {},
    'deca.config.json'
  );
  return config.taskmaster?.enabled === true;
}

// ============================================================================
// DEEP MERGE UTILITY
// ============================================================================

/**
 * Deep merge two objects (b wins on scalar conflicts, arrays concatenated)
 */
function deepMerge<T extends Record<string, unknown>>(a: T, b: Partial<T>): T {
  const result = { ...a };
  
  for (const key of Object.keys(b) as (keyof T)[]) {
    const bVal = b[key];
    const aVal = a[key];
    
    if (bVal === undefined) continue;
    
    if (
      typeof bVal === 'object' && 
      bVal !== null && 
      !Array.isArray(bVal) &&
      typeof aVal === 'object' && 
      aVal !== null && 
      !Array.isArray(aVal)
    ) {
      // Recursively merge objects
      result[key] = deepMerge(
        aVal as Record<string, unknown>, 
        bVal as Record<string, unknown>
      ) as T[keyof T];
    } else if (Array.isArray(bVal) && Array.isArray(aVal)) {
      // Concatenate arrays and de-duplicate primitives
      const combined = [...aVal, ...bVal];
      result[key] = [...new Set(combined)] as T[keyof T];
    } else {
      // Scalar: b wins
      result[key] = bVal as T[keyof T];
    }
  }
  
  return result;
}

// ============================================================================
// TASKMASTER SETUP (with merge support)
// ============================================================================

/**
 * Check if Taskmaster config files exist
 */
export function taskmasterConfigsExist(workspacePath: string): {
  mcpExists: boolean;
  configExists: boolean;
} {
  return {
    mcpExists: fs.existsSync(path.join(workspacePath, '.mcp.json')),
    configExists: fs.existsSync(path.join(workspacePath, '.taskmaster', 'config.json'))
  };
}

/**
 * Setup Taskmaster integration files (with merge support)
 * @param selfConfig If true, skip writing configs entirely
 */
export function setupTaskmaster(
  workspacePath: string, 
  options: { selfConfig?: boolean } = {}
): { merged: boolean; created: boolean } {
  // If self-config mode, skip file creation
  if (options.selfConfig) {
    // Just update deca.config.json to enable taskmaster
    updateConfig(workspacePath, {
      taskmaster: { enabled: true, showOnStart: true, sessionTagTasks: true }
    });
    return { merged: false, created: false };
  }
  
  const existing = taskmasterConfigsExist(workspacePath);
  let merged = false;
  let created = false;
  
  // Create .taskmaster directory
  const taskmasterDir = path.join(workspacePath, '.taskmaster');
  fs.mkdirSync(taskmasterDir, { recursive: true });
  
  // Taskmaster config template
  const taskmasterConfigTemplate = {
    models: {
      main: {
        provider: "anthropic",
        modelId: "claude-sonnet-4-20250514",
        maxTokens: 64000,
        temperature: 0.2
      },
      research: {
        provider: "openai",
        modelId: "gpt-4o",
        maxTokens: 16000,
        temperature: 0.1
      },
      fallback: {
        provider: "anthropic",
        modelId: "claude-sonnet-4-20250514",
        maxTokens: 64000,
        temperature: 0.2
      }
    },
    global: {
      logLevel: "info",
      defaultNumTasks: 10,
      defaultSubtasks: 5,
      defaultPriority: "medium"
    }
  };
  
  // Handle .taskmaster/config.json
  const tmConfigPath = path.join(taskmasterDir, 'config.json');
  if (existing.configExists) {
    // Merge with existing
    const existingConfig = safeJsonParse<Record<string, unknown>>(
      fs.readFileSync(tmConfigPath, 'utf-8'),
      {},
      '.taskmaster/config.json'
    );
    const mergedConfig = deepMerge(existingConfig, taskmasterConfigTemplate);
    fs.writeFileSync(tmConfigPath, JSON.stringify(mergedConfig, null, 2));
    merged = true;
  } else {
    // Create new
    fs.writeFileSync(tmConfigPath, JSON.stringify(taskmasterConfigTemplate, null, 2));
    created = true;
  }
  
  // MCP config template
  const mcpConfigTemplate = {
    mcpServers: {
      "taskmaster-ai": {
        command: "npx",
        args: ["-y", "--package=task-master-ai", "task-master-ai"],
        env: {
          ANTHROPIC_API_KEY: "${ANTHROPIC_API_KEY}",
          OPENAI_API_KEY: "${OPENAI_API_KEY}"
        }
      }
    }
  };
  
  // Handle .mcp.json
  const mcpPath = path.join(workspacePath, '.mcp.json');
  if (existing.mcpExists) {
    // Merge with existing
    const existingMcp = safeJsonParse<Record<string, unknown>>(
      fs.readFileSync(mcpPath, 'utf-8'),
      {},
      '.mcp.json'
    );
    const mergedMcp = deepMerge(existingMcp, mcpConfigTemplate);
    fs.writeFileSync(mcpPath, JSON.stringify(mergedMcp, null, 2));
    merged = true;
  } else {
    // Create new
    fs.writeFileSync(mcpPath, JSON.stringify(mcpConfigTemplate, null, 2));
    created = true;
  }
  
  // Update deca.config.json to enable taskmaster
  updateConfig(workspacePath, {
    taskmaster: { enabled: true, showOnStart: true, sessionTagTasks: true }
  });
  
  return { merged, created };
}

/**
 * Get pending tasks from Taskmaster (if available)
 */
export function getTaskmasterTasks(workspacePath: string): { id: string; title: string; priority: string }[] {
  const tasksPath = path.join(workspacePath, '.taskmaster', 'tasks', 'tasks.json');
  
  if (!fs.existsSync(tasksPath)) {
    return [];
  }
  
  const data = safeJsonParse<{ tasks?: any[] }>(
    fs.readFileSync(tasksPath, 'utf-8'),
    { tasks: [] },
    'tasks.json'
  );
  const tasks = data.tasks || [];
  
  return tasks
    .filter((t: any) => t.status === 'pending' || t.status === 'in-progress')
    .slice(0, 5) // Show max 5 tasks
    .map((t: any) => ({
      id: t.id,
      title: t.title?.slice(0, 50) + (t.title?.length > 50 ? '...' : ''),
      priority: t.priority || 'medium'
    }));
}

