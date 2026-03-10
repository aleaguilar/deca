/**
 * DECA Command Recipes
 * 
 * Compound command execution for common workflows
 */

import { loadConfigWithDefaults } from './io/config';
import { colors, log, logSuccess, logError, logWarning } from './utils';

// ============================================================================
// TYPES
// ============================================================================

export interface RecipeConfig {
  commands: string[];
  description?: string;
  continueOnError?: boolean;
}

export interface RecipeExecutionResult {
  recipe: string;
  steps: StepResult[];
  success: boolean;
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
}

export interface StepResult {
  command: string;
  success: boolean;
  error?: string;
  duration: number;
}

// ============================================================================
// BUILT-IN RECIPES
// ============================================================================

const BUILT_IN_RECIPES: Record<string, RecipeConfig> = {
  morning: {
    commands: ['start', 'reconcile', 'audit'],
    description: 'Start your day: begin session, check state, run audit'
  },
  evening: {
    commands: ['reconcile --strict', 'end'],
    description: 'End your day: strict reconcile, close session'
  },
  full: {
    commands: ['reconcile', 'audit', 'status'],
    description: 'Full check: reconcile, audit, and status'
  },
  ci: {
    commands: ['reconcile --strict', 'audit'],
    description: 'CI pipeline: strict reconcile and audit'
  },
  quick: {
    commands: ['status', 'reconcile'],
    description: 'Quick check: status and reconcile'
  },
  agent: {
    commands: ['start --direct', 'reconcile --strict', 'learn --auto', 'learn --apply'],
    description: 'Agent pipeline: start session, verify, extract lessons, update agent files',
    continueOnError: false
  }
};

// ============================================================================
// RECIPE RESOLUTION
// ============================================================================

/**
 * Get built-in recipes
 */
export function getBuiltInRecipes(): Record<string, RecipeConfig> {
  return { ...BUILT_IN_RECIPES };
}

/**
 * Get all available recipes (built-in + custom from config)
 */
export function getAllRecipes(workspacePath: string): Record<string, RecipeConfig> {
  const config = loadConfigWithDefaults(workspacePath);
  const customRecipes = config.recipes || {};
  
  // Normalize custom recipes to RecipeConfig format with validation
  const normalizedCustom: Record<string, RecipeConfig> = {};
  for (const [name, recipe] of Object.entries(customRecipes)) {
    // Skip null/undefined recipes
    if (recipe == null) {
      logWarning(`Skipping recipe "${name}": recipe is null or undefined`);
      continue;
    }
    
    if (Array.isArray(recipe)) {
      // Validate array elements are strings
      const stringCommands = recipe.filter((cmd): cmd is string => typeof cmd === 'string');
      if (stringCommands.length !== recipe.length) {
        logWarning(`Recipe "${name}" has non-string commands; filtering to valid entries`);
      }
      // Filter out empty/whitespace-only strings
      const validCommands = stringCommands.filter(cmd => cmd.trim().length > 0);
      if (validCommands.length !== stringCommands.length) {
        logWarning(`Recipe "${name}" has empty or whitespace-only commands; filtering them out`);
      }
      if (validCommands.length === 0) {
        logWarning(`Skipping recipe "${name}": no valid commands found`);
        continue;
      }
      normalizedCustom[name] = { commands: validCommands };
    } else if (typeof recipe === 'object') {
      // Validate recipe object structure
      const recipeObj = recipe as unknown as Record<string, unknown>;
      
      // Handle commands field
      let commands: string[] = [];
      if (Array.isArray(recipeObj.commands)) {
        const stringCommands = recipeObj.commands.filter((cmd): cmd is string => typeof cmd === 'string');
        if (stringCommands.length !== recipeObj.commands.length) {
          logWarning(`Recipe "${name}" has non-string commands; filtering to valid entries`);
        }
        // Filter out empty/whitespace-only strings
        commands = stringCommands.filter(cmd => cmd.trim().length > 0);
        if (commands.length !== stringCommands.length) {
          logWarning(`Recipe "${name}" has empty or whitespace-only commands; filtering them out`);
        }
      } else if (typeof recipeObj.commands === 'string') {
        // Coerce single string to array, but only if non-empty
        if (recipeObj.commands.trim().length > 0) {
          commands = [recipeObj.commands];
        } else {
          logWarning(`Recipe "${name}" has an empty or whitespace-only command string`);
        }
      }
      
      if (commands.length === 0) {
        logWarning(`Skipping recipe "${name}": no valid commands found`);
        continue;
      }
      
      normalizedCustom[name] = {
        commands,
        description: typeof recipeObj.description === 'string' ? recipeObj.description : undefined,
        continueOnError: typeof recipeObj.continueOnError === 'boolean' ? recipeObj.continueOnError : undefined
      };
    } else {
      logWarning(`Skipping recipe "${name}": invalid format (expected array or object)`);
    }
  }
  
  // Custom recipes override built-in
  return {
    ...BUILT_IN_RECIPES,
    ...normalizedCustom
  };
}

/**
 * Resolve a recipe by name
 */
export function resolveRecipe(workspacePath: string, name: string): RecipeConfig | null {
  const recipes = getAllRecipes(workspacePath);
  return recipes[name] || null;
}

/**
 * List all available recipe names
 */
export function listRecipeNames(workspacePath: string): string[] {
  const recipes = getAllRecipes(workspacePath);
  return Object.keys(recipes);
}

// ============================================================================
// COMMAND PARSING
// ============================================================================

/**
 * Parse a command string into command name and arguments
 * Handles basic quoting: "arg with spaces"
 */
export function parseCommandString(cmdString: string): { command: string; args: string[] } {
  const tokens: string[] = [];
  let current = '';
  let inQuotes = false;
  let quoteChar = '';
  
  for (let i = 0; i < cmdString.length; i++) {
    const char = cmdString[i];
    
    if (!inQuotes && (char === '"' || char === "'")) {
      inQuotes = true;
      quoteChar = char;
    } else if (inQuotes && char === quoteChar) {
      inQuotes = false;
      quoteChar = '';
    } else if (!inQuotes && char === ' ') {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  
  if (current) {
    tokens.push(current);
  }
  
  return {
    command: tokens[0] || '',
    args: tokens.slice(1)
  };
}

// ============================================================================
// RECIPE EXECUTION
// ============================================================================

export type CommandRunner = (command: string, args: string[]) => Promise<void>;

/**
 * Execute a recipe with progress indicators
 */
export async function executeRecipe(
  workspacePath: string,
  recipeName: string,
  runner: CommandRunner,
  options: { continueOnError?: boolean } = {}
): Promise<RecipeExecutionResult> {
  const recipe = resolveRecipe(workspacePath, recipeName);
  
  if (!recipe) {
    throw new Error(`Unknown recipe: ${recipeName}`);
  }
  
  const continueOnError = options.continueOnError ?? recipe.continueOnError ?? false;
  const steps = recipe.commands;
  const results: StepResult[] = [];
  
  console.log('');
  log(`🍳 Running recipe: ${recipeName}`, colors.cyan);
  if (recipe.description) {
    log(`   ${recipe.description}`, colors.dim);
  }
  console.log('');
  log('━'.repeat(50), colors.dim);
  
  for (let i = 0; i < steps.length; i++) {
    const stepCmd = steps[i];
    const { command, args } = parseCommandString(stepCmd);
    const stepNum = `[${i + 1}/${steps.length}]`;
    
    log(`${stepNum} deca ${stepCmd}`, colors.bright);
    
    const startTime = Date.now();
    
    try {
      await runner(command, args);
      
      const duration = Date.now() - startTime;
      results.push({
        command: stepCmd,
        success: true,
        duration
      });
      
      log(`    ✓ completed (${duration}ms)`, colors.green);
      
    } catch (err) {
      const duration = Date.now() - startTime;
      const errorMsg = err instanceof Error ? err.message : String(err);
      
      results.push({
        command: stepCmd,
        success: false,
        error: errorMsg,
        duration
      });
      
      log(`    ✗ failed: ${errorMsg}`, colors.red);
      
      if (!continueOnError) {
        log('', colors.reset);
        log('━'.repeat(50), colors.dim);
        logError(`Recipe aborted at step ${i + 1}`);
        log('Use --continue-on-error to run remaining steps', colors.dim);
        
        return {
          recipe: recipeName,
          steps: results,
          success: false,
          totalSteps: steps.length,
          completedSteps: i,
          failedSteps: 1
        };
      }
    }
    
    console.log('');
  }
  
  log('━'.repeat(50), colors.dim);
  
  const failedCount = results.filter(r => !r.success).length;
  const success = failedCount === 0;
  
  if (success) {
    logSuccess(`Recipe "${recipeName}" completed successfully!`);
  } else {
    logWarning(`Recipe "${recipeName}" completed with ${failedCount} failure(s)`);
  }
  
  return {
    recipe: recipeName,
    steps: results,
    success,
    totalSteps: steps.length,
    completedSteps: results.filter(r => r.success).length,
    failedSteps: failedCount
  };
}

// ============================================================================
// LIST RECIPES
// ============================================================================

/**
 * Print available recipes
 */
export function printRecipes(workspacePath: string): void {
  const recipes = getAllRecipes(workspacePath);
  const builtInNames = Object.keys(BUILT_IN_RECIPES);
  
  console.log('');
  log('🍳 Available Recipes', colors.cyan);
  console.log('');
  
  log('Built-in:', colors.bright);
  for (const name of builtInNames) {
    const recipe = recipes[name];
    log(`  ${colors.cyan}${name}${colors.reset}`, colors.reset);
    if (recipe.description) {
      log(`    ${recipe.description}`, colors.dim);
    }
    log(`    → ${recipe.commands.join(' → ')}`, colors.dim);
  }
  
  // Custom recipes
  const customNames = Object.keys(recipes).filter(n => !builtInNames.includes(n));
  if (customNames.length > 0) {
    console.log('');
    log('Custom (from deca.config.json):', colors.bright);
    for (const name of customNames) {
      const recipe = recipes[name];
      log(`  ${colors.cyan}${name}${colors.reset}`, colors.reset);
      if (recipe.description) {
        log(`    ${recipe.description}`, colors.dim);
      }
      log(`    → ${recipe.commands.join(' → ')}`, colors.dim);
    }
  }
  
  console.log('');
  log('Usage:', colors.bright);
  log('  deca recipe <name>              Run a recipe', colors.dim);
  log('  deca recipe <name> --continue-on-error', colors.dim);
  log('  deca run <name>                 Alias for recipe', colors.dim);
}

