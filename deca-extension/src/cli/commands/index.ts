/**
 * CLI Commands Barrel Export
 * Re-exports all command handlers
 */

// Project setup commands
export { runInit } from './init';
export { runNew } from './new';
export { runInstall, runUpdate } from './install';
export { runUninstall } from './uninstall';

// Verification commands
export { runStatus, runReconcile } from './status';

// Session commands
export { runStart, runEnd, runSandboxReview, runSandboxMerge, runSandboxDiscard } from './session';

// Automation commands
export { runHooks, installGitHooks } from './hooks';
export { runCI, generateCIWorkflow } from './ci';

// Analysis commands
export { runToolsCheck, runFullAnalysis, runTaskmasterCheck } from './tools';
export { runAudit, runAuditRules } from './audit';
export { runWorkflowCommand, runFieldImpact, runImpact } from './impact';

// Log commands
export { runLogCommand } from './log';

// Task commands (session-aware Taskmaster wrapper)
export { runTaskCommand, runTaskAdd, runTaskList, runTaskNext, getSessionTag } from './task';

// Update commands
export { runUpdateCommand, runUpdateCheck, runUpdateInstall } from './update';

// Recipe commands
export { runRecipeCommand, runRecipe } from './recipe';

// Evidence ledger commands (v0.9.0)
export { runLedgerCommand } from './ledger';

// Framework runner (v0.9.0)
export { runFrameworkCommand } from './framework';

// System Map generator (DECA repo only)
export { runSystemMap } from './system-map';

// Learning system (v0.9.1)
export { runLearnCommand } from './learn';

// Agent orchestrator (v0.9.1)
export { runAgentCommand } from './agent';

// Librarian (v0.9.2)
export { runLibrarianCommand } from './librarian';
