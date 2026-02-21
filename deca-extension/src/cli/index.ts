#!/usr/bin/env node

/**
 * DECA CLI - Command Line Interface
 * Modular command-based architecture
 * 
 * Works alongside VS Code extension, uses the same DecaEngine
 */

import * as path from 'path';
import { colors, log, logError, logWarning } from './utils';
import { findProjectRoot } from './io/project';
import { printHelp, runChecklist } from './help';

// Import all commands from command registry
import {
  runInit,
  runNew,
  runInstall,
  runUpdate as runBaselineUpdate,
  runUninstall,
  runStatus,
  runReconcile,
  runStart,
  runEnd,
  runSandboxReview,
  runSandboxMerge,
  runSandboxDiscard,
  runHooks,
  runCI,
  runToolsCheck,
  runFullAnalysis,
  runAudit,
  runAuditRules,
  runWorkflowCommand,
  runFieldImpact,
  runImpact,
  runLogCommand,
  runTaskCommand,
  runUpdateCommand,
  runTaskmasterCheck,
  runRecipeCommand,
  runLedgerCommand,
  runFrameworkCommand,
  runSystemMap,
  runLearnCommand,
  runAgentCommand,
  runLibrarianCommand
} from './commands';

// Import update checker for deca start notification
import { printUpdateNotificationIfAvailable } from './update-checker';
import { loadConfigWithDefaults } from './io/config';

/**
 * Parse arguments and extract options
 */
function parseArgs(args: string[]) {
  const cwdIndex = args.indexOf('--cwd');
  const descriptionIndex = args.indexOf('--description');
  const templateIndex = args.indexOf('--template');
  
  // Handle --session-tag / --no-session-tag
  let sessionTag: boolean | undefined;
  if (args.includes('--session-tag')) {
    sessionTag = true;
  } else if (args.includes('--no-session-tag')) {
    sessionTag = false;
  }
  
  return {
    command: args[0],
    strict: args.includes('--strict'),
    skipCI: args.includes('--no-ci'),
    skipHooks: args.includes('--no-hooks'),
    enableTaskmaster: args.includes('--taskmaster'),
    taskmasterSelfConfig: args.includes('--taskmaster-self-config'),
    install: args.includes('--install'),
    direct: args.includes('--direct'),
    force: args.includes('--force'),
    sessionTag,
    cwd: cwdIndex !== -1 ? args[cwdIndex + 1] : undefined,
    description: descriptionIndex !== -1 ? args[descriptionIndex + 1] : undefined,
    template: templateIndex !== -1 ? args[templateIndex + 1] : undefined
  };
}

/**
 * Main CLI entry point
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opts = parseArgs(args);
  
  // Determine workspace path
  let workspacePath: string;
  
  if (opts.cwd) {
    // Use explicit path
    workspacePath = path.resolve(opts.cwd);
    log(`Using explicit path: ${workspacePath}`, colors.dim);
  } else {
    // Auto-detect project root
    const cwd = process.cwd();
    workspacePath = findProjectRoot(cwd);
    
    if (workspacePath !== cwd) {
      log(`Found project root: ${workspacePath}`, colors.dim);
    }
  }
  
  // Handle help/version flags
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  
  if (args.includes('--version') || args.includes('-v')) {
    const { DECA_VERSION } = require('../types');
    console.log(`DECA v${DECA_VERSION}`);
    return;
  }
  
  // Route command to appropriate handler
  switch (opts.command) {
    // ========== Project Setup ==========
    case 'new': {
      const projectName = args[1];
      if (!projectName) {
        logError('Project name required: deca new <project-name>');
        process.exit(1);
      }
      await runNew(projectName, opts.template);
      break;
    }
      
    case 'init':
      await runInit(workspacePath, opts.skipCI, opts.skipHooks, opts.enableTaskmaster, opts.taskmasterSelfConfig);
      break;
      
    case 'install':
      await runInstall(workspacePath);
      break;
    
    // Baseline update (incremental)
    case 'baseline':
      await runBaselineUpdate(workspacePath);
      break;
    
    // CLI version update
    case 'update': {
      const subCmd = args[1] || '';
      const force = args.includes('--force');
      await runUpdateCommand(workspacePath, subCmd, { force });
      break;
    }
      
    case 'uninstall':
      await runUninstall(workspacePath);
      break;
    
    // ========== Verification ==========
    case 'reconcile':
      await runReconcile(workspacePath, opts.strict);
      break;
      
    case 'status':
      await runStatus(workspacePath);
      break;
    
    // ========== Sessions ==========
    case 'start': {
      // --direct bypasses sandbox (for quick trusted changes)
      const useSandbox = !opts.direct;
      
      // v0.9: Fail-fast gate.
      // Start must not proceed if DECA cannot reconcile in strict mode.
      await runReconcile(workspacePath, true);
      
      await runStart(workspacePath, {
        description: opts.description,
        sandbox: useSandbox,
        sessionTag: opts.sessionTag
      });
      break;
    }
      
    case 'end':
      await runEnd(workspacePath);
      break;
    
    case 'review':
      await runSandboxReview(workspacePath);
      break;
      
    case 'merge':
      await runSandboxMerge(workspacePath);
      break;
      
    case 'discard':
      await runSandboxDiscard(workspacePath);
      break;
    
    // Legacy sandbox command (deprecated, redirect to new commands)
    case 'sandbox': {
      const subCommand = args[1];
      log('Note: sandbox is now the default mode. Use "deca start" directly.', colors.dim);
      switch (subCommand) {
        case 'start':
          // v0.9: Fail-fast gate for legacy entry too.
          await runReconcile(workspacePath, true);
          await runStart(workspacePath, {
            description: opts.description,
            sandbox: true,
            sessionTag: opts.sessionTag
          });
          break;
        case 'review':
          await runSandboxReview(workspacePath);
          break;
        case 'merge':
          await runSandboxMerge(workspacePath);
          break;
        case 'discard':
          await runSandboxDiscard(workspacePath);
          break;
        default:
          logError(`Unknown sandbox command: ${subCommand}`);
          log('Available: start, review, merge, discard', colors.dim);
          process.exit(1);
      }
      break;
    }
    
    // ========== Automation ==========
    case 'hooks':
      await runHooks(workspacePath);
      break;
      
    case 'ci':
      await runCI(workspacePath);
      break;
    
    // ========== Analysis Tools ==========
    case 'tools': {
      const toolsSubCmd = args[1];
      if (toolsSubCmd === 'check' && args[2] === 'taskmaster') {
        await runTaskmasterCheck(workspacePath);
      } else if (toolsSubCmd === 'taskmaster') {
        await runTaskmasterCheck(workspacePath);
      } else {
        await runToolsCheck(workspacePath, opts.install);
      }
      break;
    }
      
    case 'analyze':
      await runFullAnalysis(workspacePath);
      break;
    
    // ========== Security Audit ==========
    case 'audit': {
      const auditSubCommand = args[1];
      
      if (auditSubCommand === 'rules' || auditSubCommand === '--list-rules') {
        await runAuditRules();
        break;
      }
      
      if (auditSubCommand === 'cleanup' || args.includes('--cleanup')) {
        await runAudit(workspacePath, { cleanup: true });
        break;
      }
      
      const outputIndex = args.indexOf('--output');
      const outputPath = outputIndex !== -1 ? args[outputIndex + 1] : undefined;
      
      const rulesIndex = args.indexOf('--rules');
      const rulesArg = rulesIndex !== -1 ? args[rulesIndex + 1] : undefined;
      const rules = rulesArg ? rulesArg.split(',') : undefined;
      
      const categoryIndex = args.indexOf('--category');
      const category = categoryIndex !== -1 ? args[categoryIndex + 1] : undefined;
      
      const failOnIndex = args.indexOf('--fail-on');
      const failOn = failOnIndex !== -1 ? args[failOnIndex + 1] : undefined;
      
      const format = args.includes('--json') ? 'json' as const : 
                     args.includes('--markdown') ? 'markdown' as const : 
                     'console' as const;
      
      const noSave = args.includes('--no-save');
      
      await runAudit(workspacePath, { rules, output: outputPath, format, category, failOn, noSave });
      break;
    }
    
    // ========== Workflow & Data Lineage ==========
    case 'workflow': {
      const subCommand = args[1] || 'generate';
      await runWorkflowCommand(workspacePath, subCommand, args.slice(2));
      break;
    }
    
    case 'field-impact': {
      const fieldSpec = args[1];
      if (!fieldSpec) {
        logError('Usage: deca field-impact <table.column>');
        log('Example: deca field-impact users.email', colors.dim);
        process.exit(1);
      }
      await runFieldImpact(workspacePath, fieldSpec);
      break;
    }
    
    case 'impact':
      await runImpact(workspacePath, args.slice(1));
      break;
    
    // ========== DEV_LOG ==========
    case 'log': {
      const subCommand = args[1] || 'help';
      await runLogCommand(workspacePath, subCommand, args.slice(2));
      break;
    }
    
    // ========== Recipes ==========
    case 'recipe':
    case 'run': {
      const recipeName = args[1];
      const continueOnError = args.includes('--continue-on-error');
      await runRecipeCommand(workspacePath, recipeName, { continueOnError });
      break;
    }

    // ========== Evidence Ledger (v0.9.0) ==========
    case 'ledger': {
      const subCommand = args[1] || 'help';
      await runLedgerCommand(workspacePath, subCommand, args.slice(2));
      break;
    }

    // ========== Framework Runner (v0.9.0) ==========
    case 'framework': {
      const subCommand = args[1] || 'help';
      await runFrameworkCommand(workspacePath, subCommand, args.slice(2));
      break;
    }

    // ========== System Map (DECA repo only) ==========
    case 'system-map':
    case 'map': {
      await runSystemMap(workspacePath, args.slice(1));
      break;
    }

    // ========== Learning System (v0.9.1) ==========
    case 'learn': {
      await runLearnCommand(workspacePath, args.slice(1));
      break;
    }

    // ========== Agent Orchestrator (v0.9.1) ==========
    case 'agent': {
      const subCommand = args[1] || 'help';
      await runAgentCommand(workspacePath, subCommand, args.slice(2));
      break;
    }

    // ========== Librarian (v0.9.2) ==========
    case 'librarian':
    case 'lib': {
      const subCommand = args[1] || 'help';
      await runLibrarianCommand(workspacePath, subCommand, args.slice(2));
      break;
    }

    // ========== Checklist ==========
    case 'checklist':
      runChecklist(args.slice(1), __dirname);
      break;
    
    // ========== Task Management (Session-aware Taskmaster) ==========
    case 'task': {
      const subCommand = args[1] || 'help';
      const taskArgs = args.slice(2);
      
      // Parse task-specific options
      const priorityIdx = args.indexOf('--priority');
      const tagIdx = args.indexOf('--tag');
      const statusIdx = args.indexOf('--status');
      const promptIdx = args.indexOf('--prompt');
      
      const taskOpts = {
        priority: priorityIdx !== -1 ? args[priorityIdx + 1] : undefined,
        tag: tagIdx !== -1 ? args[tagIdx + 1] : undefined,
        status: statusIdx !== -1 ? args[statusIdx + 1] : undefined,
        prompt: promptIdx !== -1 ? args[promptIdx + 1] : undefined,
        session: args.includes('--session')
      };
      
      await runTaskCommand(workspacePath, subCommand, taskArgs, taskOpts);
      break;
    }
      
    default:
      logError(`Unknown command: ${opts.command}`);
      log('Run "deca --help" for usage', colors.dim);
      process.exit(1);
  }
}

// Run main and handle errors
main().catch(err => {
  logError(`Unexpected error: ${err.message}`);
  process.exit(1);
});

