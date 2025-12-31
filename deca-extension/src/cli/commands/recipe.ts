/**
 * deca recipe / deca run - Execute command recipes
 */

import { colors, log, logError } from '../utils';
import { 
  executeRecipe, 
  printRecipes, 
  resolveRecipe,
  listRecipeNames,
  parseCommandString
} from '../recipes';

// Import command handlers for internal execution
import { runReconcile, runStatus } from './status';
import { runStart, runEnd } from './session';
import { runAudit } from './audit';
import { runInstall } from './install';
import { runToolsCheck } from './tools';
import { runLogCommand } from './log';

/**
 * Internal command runner - routes to actual command handlers
 */
async function internalCommandRunner(
  workspacePath: string,
  command: string, 
  args: string[]
): Promise<void> {
  // Parse common flags
  const strict = args.includes('--strict');
  const install = args.includes('--install');
  
  switch (command) {
    case 'start': {
      const direct = args.includes('--direct');
      const descIdx = args.indexOf('--description');
      const description = descIdx !== -1 ? args[descIdx + 1] : undefined;
      await runStart(workspacePath, { 
        sandbox: !direct, 
        description 
      });
      break;
    }
    
    case 'end':
      await runEnd(workspacePath);
      break;
    
    case 'reconcile':
      await runReconcile(workspacePath, strict);
      break;
    
    case 'status':
      await runStatus(workspacePath);
      break;
    
    case 'audit': {
      const json = args.includes('--json');
      const markdown = args.includes('--markdown');
      const noSave = args.includes('--no-save');
      const format = json ? 'json' as const : markdown ? 'markdown' as const : 'console' as const;
      
      const categoryIdx = args.indexOf('--category');
      const category = categoryIdx !== -1 ? args[categoryIdx + 1] : undefined;
      
      const failOnIdx = args.indexOf('--fail-on');
      const failOn = failOnIdx !== -1 ? args[failOnIdx + 1] : undefined;
      
      await runAudit(workspacePath, { format, category, failOn, noSave });
      break;
    }
    
    case 'install':
      await runInstall(workspacePath);
      break;
    
    case 'tools':
      await runToolsCheck(workspacePath, install);
      break;
    
    case 'log': {
      const subCmd = args[0] || 'show';
      await runLogCommand(workspacePath, subCmd, args.slice(1));
      break;
    }
    
    default:
      throw new Error(`Unknown command in recipe: ${command}`);
  }
}

/**
 * Run a recipe
 */
export async function runRecipe(
  workspacePath: string,
  recipeName: string,
  options: { continueOnError?: boolean } = {}
): Promise<void> {
  // Check if recipe exists
  const recipe = resolveRecipe(workspacePath, recipeName);
  
  if (!recipe) {
    logError(`Unknown recipe: ${recipeName}`);
    console.log('');
    log('Available recipes:', colors.dim);
    const names = listRecipeNames(workspacePath);
    for (const name of names) {
      log(`  • ${name}`, colors.dim);
    }
    console.log('');
    log('Run "deca recipe" to see all recipes with descriptions', colors.dim);
    process.exit(1);
  }
  
  // Create bound runner
  const runner = (cmd: string, args: string[]) => 
    internalCommandRunner(workspacePath, cmd, args);
  
  // Execute
  const result = await executeRecipe(workspacePath, recipeName, runner, options);
  
  // Exit with appropriate code
  if (!result.success) {
    process.exit(1);
  }
}

/**
 * Recipe command router
 */
export async function runRecipeCommand(
  workspacePath: string,
  recipeName?: string,
  options: { continueOnError?: boolean } = {}
): Promise<void> {
  if (!recipeName) {
    // List recipes
    printRecipes(workspacePath);
    return;
  }
  
  await runRecipe(workspacePath, recipeName, options);
}

