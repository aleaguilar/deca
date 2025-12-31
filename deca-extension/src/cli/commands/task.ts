/**
 * deca task - Session-aware task management
 * 
 * Wraps Taskmaster commands to automatically tag tasks with current session ID
 */

import { spawnSync } from 'child_process';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getCurrentSession } from '../io/session-store';
import { loadConfigWithDefaults } from '../io/config';

// ============================================================================
// SESSION TAG HELPER
// ============================================================================

/**
 * Get the session tag if tagging is enabled and a session is active
 * Returns undefined if no tag should be applied
 */
export function getSessionTag(workspacePath: string): string | undefined {
  const session = getCurrentSession(workspacePath);
  
  if (!session) {
    return undefined;
  }
  
  // Check if session tagging is enabled
  if (!session.sessionTagTasks) {
    return undefined;
  }
  
  return session.sessionId;
}

// ============================================================================
// TASKMASTER WRAPPER
// ============================================================================

/**
 * Run a Taskmaster command with optional session tag injection
 */
function runTaskmaster(
  workspacePath: string, 
  args: string[], 
  injectTag: boolean = false
): { success: boolean; output: string } {
  const finalArgs = [...args];
  
  // Inject session tag for task creation commands
  if (injectTag) {
    const tag = getSessionTag(workspacePath);
    if (tag) {
      // Check if --tag is already in args
      const hasTag = args.some(arg => arg.startsWith('--tag'));
      if (!hasTag) {
        finalArgs.push('--tag', tag);
        log(`  Adding session tag: ${tag}`, colors.dim);
      }
    }
  }
  
  const result = spawnSync('npx', ['-y', 'task-master-ai', ...finalArgs], {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: 'pipe',
    timeout: 30000 // 30 second timeout to prevent CLI hanging
  });
  
  // Handle timeout or error conditions
  if (result.error) {
    const errorMsg = result.error.message || String(result.error);
    if (errorMsg.includes('ETIMEDOUT') || result.signal === 'SIGTERM') {
      return {
        success: false,
        output: 'Task command timed out after 30 seconds'
      };
    }
    return {
      success: false,
      output: `Task command failed: ${errorMsg}`
    };
  }
  
  return {
    success: result.status === 0,
    output: result.stdout || result.stderr || ''
  };
}

// ============================================================================
// TASK COMMANDS
// ============================================================================

/**
 * Add a new task (with automatic session tagging)
 */
export async function runTaskAdd(
  workspacePath: string, 
  title: string,
  options: {
    description?: string;
    priority?: string;
    tag?: string;
  } = {}
): Promise<void> {
  log('\nCreating task...', colors.cyan);
  
  const args = ['add-task', '--prompt', title];
  
  if (options.priority) {
    args.push('--priority', options.priority);
  }
  
  // If user provided a tag, use it; otherwise session tag will be injected
  if (options.tag) {
    args.push('--tag', options.tag);
  }
  
  const session = getCurrentSession(workspacePath);
  const shouldInjectTag = !options.tag && session?.sessionTagTasks;
  
  if (shouldInjectTag) {
    logInfo(`Session tagging enabled (tag: ${session?.sessionId})`);
  }
  
  const result = runTaskmaster(workspacePath, args, shouldInjectTag);
  
  if (result.success) {
    logSuccess('Task created');
    if (result.output) {
      console.log(result.output);
    }
  } else {
    logError('Failed to create task');
    if (result.output) {
      console.log(result.output);
    }
  }
}

/**
 * List tasks (optionally filtered by current session)
 */
export async function runTaskList(
  workspacePath: string,
  options: {
    session?: boolean;
    status?: string;
  } = {}
): Promise<void> {
  const args = ['get-tasks', '--projectRoot', workspacePath];
  
  if (options.status) {
    args.push('--status', options.status);
  }
  
  // Filter by current session tag
  if (options.session) {
    const tag = getSessionTag(workspacePath);
    if (tag) {
      args.push('--tag', tag);
      log(`\nFiltering by session: ${tag}`, colors.cyan);
    } else {
      logWarning('No active session or session tagging disabled');
      return;
    }
  } else {
    log('\nListing tasks...', colors.cyan);
  }
  
  const result = runTaskmaster(workspacePath, args, false);
  
  if (result.success) {
    if (result.output) {
      console.log(result.output);
    }
  } else {
    logError('Failed to list tasks');
    if (result.output) {
      console.log(result.output);
    }
  }
}

/**
 * Get next recommended task
 */
export async function runTaskNext(workspacePath: string): Promise<void> {
  log('\nFinding next task...', colors.cyan);
  
  const args = ['next-task', '--projectRoot', workspacePath];
  
  // Optionally filter by session tag
  const session = getCurrentSession(workspacePath);
  if (session?.sessionTagTasks && session.sessionId) {
    args.push('--tag', session.sessionId);
    log(`  Filtering by session: ${session.sessionId}`, colors.dim);
  }
  
  const result = runTaskmaster(workspacePath, args, false);
  
  if (result.success) {
    if (result.output) {
      console.log(result.output);
    }
  } else {
    logError('Failed to get next task');
    if (result.output) {
      console.log(result.output);
    }
  }
}

/**
 * Set task status
 */
export async function runTaskStatus(
  workspacePath: string,
  taskId: string,
  status: string
): Promise<void> {
  log(`\nSetting task ${taskId} to ${status}...`, colors.cyan);
  
  const args = ['set-task-status', '--id', taskId, '--status', status, '--projectRoot', workspacePath];
  
  const result = runTaskmaster(workspacePath, args, false);
  
  if (result.success) {
    logSuccess(`Task ${taskId} updated to ${status}`);
  } else {
    logError('Failed to update task status');
    if (result.output) {
      console.log(result.output);
    }
  }
}

/**
 * Main task command router
 */
export async function runTaskCommand(
  workspacePath: string,
  subCommand: string,
  args: string[],
  options: Record<string, string | boolean | undefined>
): Promise<void> {
  switch (subCommand) {
    case 'add':
    case 'create': {
      const title = args.join(' ') || options.prompt as string;
      if (!title) {
        logError('Task title required: deca task add "My task title"');
        process.exit(1);
      }
      await runTaskAdd(workspacePath, title, {
        priority: options.priority as string,
        tag: options.tag as string
      });
      break;
    }
    
    case 'list':
    case 'ls':
      await runTaskList(workspacePath, {
        session: options.session as boolean,
        status: options.status as string
      });
      break;
    
    case 'next':
      await runTaskNext(workspacePath);
      break;
    
    case 'done': {
      const taskId = args[0];
      if (!taskId) {
        logError('Task ID required: deca task done <id>');
        process.exit(1);
      }
      await runTaskStatus(workspacePath, taskId, 'done');
      break;
    }
    
    case 'status': {
      const taskId = args[0];
      const status = args[1];
      if (!taskId || !status) {
        logError('Usage: deca task status <id> <status>');
        process.exit(1);
      }
      await runTaskStatus(workspacePath, taskId, status);
      break;
    }
    
    default:
      log('\nDECA Task Commands (session-aware Taskmaster wrapper)', colors.bright);
      console.log('');
      log('  deca task add "title"        Create task (auto-tagged with session)', colors.reset);
      log('  deca task list               List all tasks', colors.reset);
      log('  deca task list --session     List tasks from current session only', colors.reset);
      log('  deca task next               Get next recommended task', colors.reset);
      log('  deca task done <id>          Mark task as done', colors.reset);
      log('  deca task status <id> <s>    Set task status', colors.reset);
      console.log('');
      log('Options:', colors.dim);
      log('  --priority <p>   Set priority (high, medium, low)', colors.dim);
      log('  --tag <tag>      Override session tag', colors.dim);
      log('  --session        Filter by current session', colors.dim);
      log('  --status <s>     Filter by status', colors.dim);
  }
}

