/**
 * deca framework - Run the DECA workflow framework (v0.9.0)
 *
 * This is intentionally minimal in v0.9: it records step execution in the ledger
 * and provides placeholders for integrating lint/tests/reviews later.
 *
 * UI and CI are the primary runners; CLI provides a deterministic runner for automation.
 */

import { colors, log, logError, logSuccess, logWarning } from '../utils';
import { getCurrentWorkItem } from '../io/work-item-store';
import { readLedger, updateLedger, validateLedger } from '../../engine/ledger';

type FrameworkMode = 'merge' | 'end' | 'deploy';

function nowIso(): string {
  return new Date().toISOString();
}

function findLastRunEntry<T extends { runId: string }>(runHistory: T[], runId: string): T | null {
  for (let i = runHistory.length - 1; i >= 0; i--) {
    if (runHistory[i]?.runId === runId) return runHistory[i];
  }
  return null;
}

export async function runFrameworkCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  if (subCommand !== 'run') {
    log('\nDECA Framework (v0.9.0)', colors.bright);
    console.log('');
    log('Commands:', colors.reset);
    log('  deca framework run [--mode merge|end|deploy]', colors.dim);
    console.log('');
    return;
  }

  const modeIdx = args.indexOf('--mode');
  const mode = (modeIdx !== -1 ? args[modeIdx + 1] : undefined) as FrameworkMode | undefined;
  const frameworkMode: FrameworkMode = mode ?? 'merge';

  const current = getCurrentWorkItem(workspacePath);
  if (!current) {
    logError('No current work item selected. Run: deca ledger init ...');
    process.exit(1);
  }

  const ledger = readLedger(workspacePath, current.workItemId);
  if (!ledger) {
    logError(`Missing ledger for work item: ${current.workItemId}`);
    process.exit(1);
  }

  const runId = `RUN-${Date.now()}`;
  log(`\nRunning framework for ${current.workItemId} (mode: ${frameworkMode})...`, colors.cyan);

  // Record run start
  updateLedger(workspacePath, current.workItemId, (l) => {
    l.workItem.status = 'running';
    l.runHistory.push({ runId, startedAt: nowIso(), result: 'failed' });
  });

  // Minimal behavior: mark bookkeeping steps as passed when explicitly present.
  // Real integrations (taskmaster, lint, tests, reviewers, deploy) will be wired next.
  const markStepPassed = (stepId: string, note?: string) => {
    updateLedger(workspacePath, current.workItemId, (l) => {
      const step = l.steps.find(s => s.id === stepId);
      if (!step) return;
      if (step.status === 'skipped' || step.status === 'deferred') return;
      step.status = 'passed';
      step.lastRunAt = nowIso();
      if (note) step.notes = note;
    });
  };

  // v0.9 minimal: allow users to run framework and then rely on CI for heavy steps.
  // We therefore mark step-03 as passed (sequence runner), and leave others pending for CI to satisfy.
  markStepPassed('step-03-deca-sequence', 'Framework runner executed (v0.9 minimal mode)');

  // Validate in selected mode; this will likely fail until CI fills in evidence.
  const refreshed = readLedger(workspacePath, current.workItemId);
  if (!refreshed) {
    logError('Failed to reload ledger after updates');
    process.exit(1);
  }

  const validation = validateLedger(workspacePath, refreshed, frameworkMode);
  if (!validation.valid) {
    logWarning('Framework run completed, but ledger is not yet valid for this mode.');
    for (const e of validation.errors) log(`  • ${e}`, colors.red);

    updateLedger(workspacePath, current.workItemId, (l) => {
      const entry = findLastRunEntry(l.runHistory, runId) ?? l.runHistory[l.runHistory.length - 1] ?? null;
      if (entry) {
        entry.endedAt = nowIso();
        entry.result = 'failed';
        entry.failedStepId = 'ledger-validation';
      }
      l.workItem.status = 'blocked';
    });

    process.exit(1);
  }

  updateLedger(workspacePath, current.workItemId, (l) => {
    const entry = findLastRunEntry(l.runHistory, runId) ?? l.runHistory[l.runHistory.length - 1] ?? null;
    if (entry) {
      entry.endedAt = nowIso();
      entry.result = 'success';
    }
    l.workItem.status = 'ready_for_pr';
  });

  logSuccess('Framework run completed and ledger is valid for this mode.');
}

