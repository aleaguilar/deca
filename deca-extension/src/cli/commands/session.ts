/**
 * deca start/end/review/merge/discard - Session management commands
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError, logWarning, logInfo, priorityColors } from '../utils';
import { 
  isTaskmasterEnabled, 
  getTaskmasterTasks, 
  loadConfigWithDefaults,
  updateConfig 
} from '../io/config';
import {
  generateSessionId,
  getCurrentSession,
  saveCurrentSession,
  clearCurrentSession,
  type SessionContext
} from '../io/session-store';
import { printUpdateNotificationIfAvailable } from '../update-checker';
import { validateHooksInstalled, installGitHooks } from './hooks';

const engine = new DecaEngine();

/**
 * Display pending tasks from Taskmaster
 */
function showPendingTasks(workspacePath: string): void {
  const tasks = getTaskmasterTasks(workspacePath);
  
  if (tasks.length === 0) {
    log('  No pending tasks in Taskmaster', colors.dim);
    return;
  }
  
  log('📋 Pending Tasks:', colors.bright);
  console.log('');
  
  for (const task of tasks) {
    const color = priorityColors[task.priority] || colors.reset;
    const priorityLabel = task.priority.toUpperCase().padEnd(6);
    log(`  #${task.id} ${color}[${priorityLabel}]${colors.reset} ${task.title}`, colors.reset);
  }
  
  console.log('');
  log('  → task-master next          (recommended task)', colors.dim);
  log('  → task-master get-task <id> (task details)', colors.dim);
}

export interface StartOptions {
  description?: string;
  sandbox?: boolean;
  sessionTag?: boolean;
}

export async function runStart(workspacePath: string, options: StartOptions = {}): Promise<void> {
  const { description, sandbox = false, sessionTag } = options;
  
  log('\nStarting DECA session...', colors.cyan);

  try {
    // Validate git hooks are installed (v0.9.1)
    const hookStatus = validateHooksInstalled(workspacePath);
    if (!hookStatus.installed) {
      logWarning('DECA git hooks not installed. Installing now...');
      installGitHooks(workspacePath);
      logSuccess('Git hooks installed (core.hooksPath → .deca/hooks/)');
    }

    // Load config with v0.8.0 defaults
    const config = loadConfigWithDefaults(workspacePath);
    
    // Determine session tagging preference
    const shouldTagTasks = sessionTag ?? config.taskmaster?.sessionTagTasks ?? true;
    
    // If --session-tag was explicitly passed, update config
    if (sessionTag !== undefined) {
      updateConfig(workspacePath, { 
        taskmaster: { 
          enabled: config.taskmaster?.enabled ?? false,
          sessionTagTasks: sessionTag 
        } 
      });
    }
    
    // Auto-close existing session if one is active
    const existingSession = getCurrentSession(workspacePath);
    if (existingSession) {
      log('  Closing previous session...', colors.dim);
      try {
        await engine.endSession(workspacePath);
        clearCurrentSession(workspacePath);
        log('  Previous session closed.', colors.dim);
      } catch {
        // Session context exists but engine session may be stale
        clearCurrentSession(workspacePath);
      }
    }
    
    // Also check legacy session file
    const legacySessionPath = path.join(workspacePath, '.deca_session.json');
    if (fs.existsSync(legacySessionPath)) {
      try {
        await engine.endSession(workspacePath);
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        logWarning(`Failed to end legacy session at ${legacySessionPath}: ${errorMsg}`);
        log('  Removing stale legacy session file as fallback...', colors.dim);
        try {
          fs.unlinkSync(legacySessionPath);
        } catch (unlinkErr) {
          const unlinkMsg = unlinkErr instanceof Error ? unlinkErr.message : String(unlinkErr);
          logWarning(`Failed to remove legacy session file: ${unlinkMsg}`);
        }
      }
    }
    
    // Run reconcile first to check current state
    log('  Checking current state...', colors.dim);
    const reconcileResult = await engine.reconcile(workspacePath);
    if (!reconcileResult.passed) {
      logWarning('Reconcile found issues (see above). Proceeding anyway...');
    }
    
    let session;
    
    if (sandbox) {
      const engineConfig = engine.loadConfig(workspacePath);
      if (!engineConfig.sandbox?.enabled) {
        updateConfig(workspacePath, {
          sandbox: { enabled: true, method: 'worktree', autoCleanup: true }
        });
      }
      
      session = await engine.startSessionWithSandbox(workspacePath, true);
      logSuccess(`Sandbox session started: ${session.id}`);
      logInfo(`Sandbox path: ${session.sandbox?.path}`);
      log('\n  Work in .deca_sandbox/ directory', colors.dim);
      log('  Run "deca review" when done', colors.dim);
    } else {
      session = await engine.startSession(workspacePath, description);
      logSuccess(`Session started: ${session.id}`);
    }
    
    // Persist session context for other commands (v0.8.0)
    const sessionContext: SessionContext = {
      sessionId: session.id,
      startedAt: new Date().toISOString(),
      sessionTagTasks: shouldTagTasks,
      description,
      sandbox
    };
    saveCurrentSession(workspacePath, sessionContext);
    
    console.log('');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', colors.cyan);
    log(`  Session ID: ${session.id}`, colors.bright);
    if (description) {
      log(`  Goal: ${description}`, colors.dim);
    }
    if (shouldTagTasks) {
      log(`  Task tagging: enabled`, colors.dim);
    }
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', colors.cyan);
    
    // Show pending tasks if Taskmaster is enabled
    if (isTaskmasterEnabled(workspacePath)) {
      console.log('');
      showPendingTasks(workspacePath);
    }
    
    // Show AI prompt
    console.log('');
    log('📋 Copy this to your AI agent:', colors.bright);
    console.log('');
    log('  DECA session active. Before changes:', colors.reset);
    log('  1. Read CONTEXT.yaml in affected directories', colors.dim);
    log('  2. Update dependencies/exports when adding imports', colors.dim);
    log(`  Session: ${session.id}`, colors.dim);
    
    // Check for DECA updates (non-intrusive, 24h cached)
    if (config.checkUpdates !== false) {
      await printUpdateNotificationIfAvailable(workspacePath, true);
    }
    
  } catch (err: any) {
    logError(`Session start failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runEnd(workspacePath: string): Promise<void> {
  log('\nEnding DECA session...', colors.cyan);
  
  try {
    // Get session context before ending
    const sessionContext = getCurrentSession(workspacePath);
    
    // First reconcile
    const reconcileResult = await engine.reconcile(workspacePath);
    
    if (!reconcileResult.passed) {
      logError('Cannot end session - reconciliation failed!');
      log('\nFix these issues first:', colors.yellow);
      for (const mismatch of reconcileResult.mismatches) {
        log(`  • ${mismatch.file}: ${mismatch.type}`, colors.red);
      }
      process.exit(1);
    }
    
    const result = await engine.endSession(workspacePath);
    
    // Clear session context (archives to history)
    clearCurrentSession(workspacePath);
    
    logSuccess(`Session ended: ${result.session.id}`);
    
    console.log('');
    log('Changes:', colors.bright);
    log(`  Files modified: ${result.changes.files}`, colors.dim);
    log(`  Manifests updated: ${result.changes.manifests}`, colors.dim);
    
    if (result.violations && result.violations.length > 0) {
      logWarning('\nViolations detected during session:');
      for (const v of result.violations) {
        log(`  • ${v}`, colors.yellow);
      }
    }
    
    const sessionId = sessionContext?.sessionId || result.session.id;
    log('\n📋 Commit suggestion:', colors.bright);
    log(`  git commit -m "feat: [description] — DECA verified (session: ${sessionId})"`, colors.cyan);
  } catch (err: any) {
    logError(`Session end failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runSandboxReview(workspacePath: string): Promise<void> {
  log('\nReviewing sandbox changes...', colors.cyan);
  
  try {
    const review = await engine.reviewSandbox(workspacePath);
    
    if (review.changedFiles.length === 0) {
      logInfo('No changes detected in sandbox');
      return;
    }
    
    log('\nChanged files:', colors.bright);
    for (const file of review.changedFiles) {
      log(`  • ${file}`, colors.yellow);
    }
    
    if (review.diff) {
      console.log('\n--- Diff ---');
      console.log(review.diff);
      console.log('--- End Diff ---');
    }
    
    log('\n📋 Next steps:', colors.bright);
    log('  • Run "deca sandbox merge" to apply changes');
    log('  • Run "deca sandbox discard" to throw away changes');
  } catch (err: any) {
    logError(`Sandbox review failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runSandboxMerge(workspacePath: string): Promise<void> {
  log('\nMerging sandbox changes...', colors.cyan);
  
  try {
    const result = await engine.mergeSandbox(workspacePath);
    
    logSuccess(`Merged ${result.mergedFiles.length} files`);
    
    if (result.mergedFiles.length > 0) {
      log('\nMerged files:', colors.dim);
      for (const file of result.mergedFiles) {
        log(`  • ${file}`, colors.green);
      }
    }
  } catch (err: any) {
    logError(`Sandbox merge failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runSandboxDiscard(workspacePath: string): Promise<void> {
  log('\nDiscarding sandbox...', colors.cyan);
  
  try {
    await engine.discardSandbox(workspacePath);
    logSuccess('Sandbox discarded (no changes applied)');
  } catch (err: any) {
    logError(`Sandbox discard failed: ${err.message}`);
    process.exit(1);
  }
}

