/**
 * deca framework - Run the DECA workflow framework (v0.9.2)
 *
 * Wires deterministic steps (ESLint, tests, reconcile-strict, devlog)
 * and provides enforcement reminders for manual steps.
 *
 * Usage:
 *   deca framework run [--mode merge|end|deploy] [--auto]
 *   deca framework status
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { colors, log, logError, logSuccess, logWarning, logInfo } from '../utils';
import { getCurrentWorkItem } from '../io/work-item-store';
import { DecaEngine } from '../../DecaEngine';
import { autoExtractLessons, addLesson, applyLessonsToAgentFiles } from '../../engine/learning';
import { getCurrentSession } from '../io/session-store';

type FrameworkMode = 'merge' | 'end' | 'deploy';

const engine = new DecaEngine();

function nowIso(): string {
  return new Date().toISOString();
}

function findLastRunEntry<T extends { runId: string }>(runHistory: T[], runId: string): T | null {
  for (let i = runHistory.length - 1; i >= 0; i--) {
    if (runHistory[i]?.runId === runId) return runHistory[i];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Auto-runnable step implementations
// ---------------------------------------------------------------------------

interface StepResult {
  passed: boolean;
  note: string;
  artifacts?: string[];
}

/**
 * step-06-dip-verification: Run DIP violation check
 */
function runDipStep(workspacePath: string): StepResult {
  log('  → Running DIP verification...', colors.dim);

  const violations = engine.detectDIPViolations(workspacePath);

  if (violations.length === 0) {
    return { passed: true, note: 'DIP verification passed — no facade bypass detected' };
  }

  const details = violations.slice(0, 3).map(v => `${v.file} → ${v.directImport}`).join('; ');
  const more = violations.length > 3 ? ` (+${violations.length - 3} more)` : '';

  return {
    passed: false,
    note: `DIP violations: ${violations.length} direct engine import(s) bypass facade: ${details}${more}`,
  };
}

/**
 * step-08-eslint: Run ESLint and capture results
 */
function runEslintStep(workspacePath: string): StepResult {
  log('  → Running ESLint...', colors.dim);

  // Check if eslint config exists
  const eslintConfigs = [
    '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml',
    '.eslintrc.yaml', '.eslintrc', 'eslint.config.js', 'eslint.config.mjs',
    'eslint.config.cjs', 'eslint.config.ts',
  ];
  const hasConfig = eslintConfigs.some(c => fs.existsSync(path.join(workspacePath, c)));

  if (!hasConfig) {
    return { passed: true, note: 'ESLint config not found — step skipped (add eslint.config.js to enable)' };
  }

  const result = spawnSync('npx', ['eslint', '.', '--max-warnings', '0'], {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 120_000,
  });

  if (result.status === 0) {
    return { passed: true, note: 'ESLint passed (0 warnings, 0 errors)' };
  }

  const output = (result.stdout || '') + (result.stderr || '');
  const errorCount = (output.match(/(\d+) errors?/)?.[1]) || '?';
  const warnCount = (output.match(/(\d+) warnings?/)?.[1]) || '?';

  return {
    passed: false,
    note: `ESLint failed: ${errorCount} errors, ${warnCount} warnings`,
  };
}

/**
 * step-10-tests-coverage: Run project tests
 */
function runTestsStep(workspacePath: string): StepResult {
  log('  → Running tests...', colors.dim);

  // Check if test script exists
  const pkgPath = path.join(workspacePath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { passed: true, note: 'No package.json — test step skipped' };
  }

  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    if (!pkg.scripts?.test) {
      return { passed: true, note: 'No test script in package.json — step skipped' };
    }
  } catch {
    return { passed: true, note: 'Failed to parse package.json — test step skipped' };
  }

  const result = spawnSync('npm', ['test', '--', '--forceExit', '--no-coverage'], {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 300_000,
  });

  if (result.status === 0) {
    return { passed: true, note: 'All tests passed' };
  }

  const output = (result.stdout || '') + (result.stderr || '');
  const failMatch = output.match(/Tests:\s+(\d+) failed/);
  const failCount = failMatch?.[1] || '?';

  return {
    passed: false,
    note: `Tests failed: ${failCount} failure(s)`,
  };
}

/**
 * step-14-reconcile-strict: Run DECA reconcile in strict mode
 */
async function runReconcileStep(workspacePath: string): Promise<StepResult> {
  log('  → Running DECA reconcile (strict)...', colors.dim);

  try {
    const result = await engine.reconcile(workspacePath, { securityLevel: 'strict' });

    if (result.passed) {
      return {
        passed: true,
        note: `Reconcile passed (${result.warnings?.length ?? 0} warnings)`,
      };
    }

    return {
      passed: false,
      note: `Reconcile failed: ${result.mismatches.length} mismatches — ${result.mismatches.slice(0, 3).map(m => m.details).join('; ')}`,
    };
  } catch (err: any) {
    return {
      passed: false,
      note: `Reconcile error: ${err.message?.slice(0, 100)}`,
    };
  }
}

/**
 * step-15-learn: Extract + apply lessons from session
 */
function runLearnStep(workspacePath: string, reconcileResult: StepResult | null): StepResult {
  log('  → Extracting lessons...', colors.dim);

  try {
    const session = getCurrentSession(workspacePath);
    const sessionId = session?.sessionId || 'unknown';

    // Build a minimal reconcile-like result for lesson extraction
    const reconcileForExtraction = reconcileResult
      ? { passed: reconcileResult.passed, mismatches: [], warnings: reconcileResult.passed ? undefined : [reconcileResult.note] }
      : null;

    let hotFiles: Array<{ file: string; importerCount: number; riskLevel: string }> = [];
    try {
      hotFiles = engine.detectHotFiles(workspacePath);
    } catch {
      // Non-fatal
    }

    const extraction = autoExtractLessons(
      workspacePath,
      sessionId,
      reconcileForExtraction,
      null, // ledger not needed for framework-level extraction
      hotFiles,
      []
    );

    if (extraction.lessons.length > 0) {
      for (const l of extraction.lessons) {
        addLesson(workspacePath, l);
      }
      const updates = applyLessonsToAgentFiles(workspacePath);
      return {
        passed: true,
        note: `Extracted ${extraction.lessons.length} lesson(s), updated ${updates.length} agent file(s)`,
      };
    }

    return { passed: true, note: 'No new lessons — session was clean' };
  } catch (err: any) {
    return {
      passed: false,
      note: `Learn step error: ${err.message?.slice(0, 100)}`,
    };
  }
}

/**
 * step-17-devlog: Check DEV_LOG.yaml was updated
 */
function runDevlogStep(workspacePath: string): StepResult {
  log('  → Checking DEV_LOG...', colors.dim);

  const devlogPaths = [
    path.join(workspacePath, 'DEV_LOG.yaml'),
    path.join(workspacePath, 'DEV_LOG.yml'),
    path.join(workspacePath, 'DEV_LOG.md'),
  ];

  const devlogPath = devlogPaths.find(p => fs.existsSync(p));
  if (!devlogPath) {
    return { passed: false, note: 'DEV_LOG not found — create DEV_LOG.yaml with session notes' };
  }

  // Check if file was modified recently (within 1 hour)
  const stat = fs.statSync(devlogPath);
  const ageMs = Date.now() - stat.mtimeMs;
  const ageHours = ageMs / (1000 * 60 * 60);

  if (ageHours < 1) {
    return { passed: true, note: `DEV_LOG updated ${Math.round(ageMs / 60000)} minutes ago` };
  }

  return {
    passed: false,
    note: `DEV_LOG not updated recently (last modified ${Math.round(ageHours)}h ago). Update before completing.`,
  };
}

// ---------------------------------------------------------------------------
// Status command
// ---------------------------------------------------------------------------

function printStepStatus(workspacePath: string): void {
  const current = getCurrentWorkItem(workspacePath);
  if (!current) {
    logWarning('No current work item selected.');
    return;
  }

  const ledger = engine.readLedger(workspacePath, current.workItemId);
  if (!ledger) {
    logError(`Missing ledger for work item: ${current.workItemId}`);
    return;
  }

  log(`\n📋 Framework Status — ${current.workItemId}`, colors.bright);
  log(`   Status: ${ledger.workItem.status}`, colors.dim);
  console.log('');

  const autoSteps = new Set([
    'step-03-deca-sequence', 'step-06-dip-verification', 'step-08-eslint',
    'step-10-tests-coverage', 'step-14-reconcile-strict', 'step-15-learn',
    'step-17-devlog',
  ]);

  for (const step of ledger.steps) {
    const icon = step.status === 'passed' ? '✅' :
                 step.status === 'skipped' ? '⏭️' :
                 step.status === 'deferred' ? '⏸️' :
                 step.status === 'failed' ? '❌' : '⬜';
    const auto = autoSteps.has(step.id) ? ' [auto]' : ' [manual]';
    const notes = step.notes ? ` — ${step.notes}` : '';
    log(`  ${icon} ${step.id}: ${step.name}${auto}${notes}`, colors.reset);
  }

  console.log('');
  log('  To pass a manual step:', colors.dim);
  log('    deca ledger step pass <step-id> --note "reason"', colors.dim);
  log('  To run automated steps:', colors.dim);
  log('    deca framework run --auto', colors.dim);
}

// ---------------------------------------------------------------------------
// Main command
// ---------------------------------------------------------------------------

export async function runFrameworkCommand(
  workspacePath: string,
  subCommand: string,
  args: string[],
): Promise<void> {
  if (subCommand === 'status') {
    printStepStatus(workspacePath);
    return;
  }

  if (subCommand !== 'run') {
    log('\nDECA Framework (v0.9.2)', colors.bright);
    console.log('');
    log('Commands:', colors.reset);
    log('  deca framework run [--mode merge|end|deploy] [--auto]', colors.dim);
    log('  deca framework status', colors.dim);
    console.log('');
    log('Flags:', colors.reset);
    log('  --auto     Run all automatable steps (DIP, ESLint, tests, reconcile, learn, devlog)', colors.dim);
    log('  --mode     Validation mode: merge (default), end, deploy', colors.dim);
    console.log('');
    return;
  }

  const modeIdx = args.indexOf('--mode');
  const mode = (modeIdx !== -1 ? args[modeIdx + 1] : undefined) as FrameworkMode | undefined;
  const frameworkMode: FrameworkMode = mode ?? 'merge';
  const autoMode = args.includes('--auto');

  const current = getCurrentWorkItem(workspacePath);
  if (!current) {
    logError('No current work item selected. Run: deca ledger init ...');
    process.exit(1);
  }

  const ledger = engine.readLedger(workspacePath, current.workItemId);
  if (!ledger) {
    logError(`Missing ledger for work item: ${current.workItemId}`);
    process.exit(1);
  }

  const runId = `RUN-${Date.now()}`;
  log(`\n🚀 Running framework for ${current.workItemId} (mode: ${frameworkMode})...`, colors.cyan);

  // Record run start
  engine.updateLedger(workspacePath, current.workItemId, (l) => {
    l.workItem.status = 'running';
    l.runHistory.push({ runId, startedAt: nowIso(), result: 'failed' });
  });

  // Helper to mark steps
  const markStep = (stepId: string, status: 'passed' | 'failed', note: string) => {
    engine.updateLedger(workspacePath, current.workItemId, (l) => {
      const step = l.steps.find(s => s.id === stepId);
      if (!step) return;
      if (step.status === 'skipped' || step.status === 'deferred') return;
      step.status = status;
      step.lastRunAt = nowIso();
      if (note) step.notes = note;
    });
  };

  // Always mark step-03 as passed (framework runner executed)
  markStep('step-03-deca-sequence', 'passed', 'Framework runner executed (v0.9.2)');

  if (autoMode) {
    console.log('');
    log('🤖 Auto-running deterministic steps:', colors.bright);
    console.log('');

    // step-06: DIP verification
    const dipResult = runDipStep(workspacePath);
    markStep('step-06-dip-verification', dipResult.passed ? 'passed' : 'failed', dipResult.note);
    log(`  ${dipResult.passed ? '✅' : '❌'} DIP: ${dipResult.note}`, colors.reset);

    // step-08: ESLint
    const eslintResult = runEslintStep(workspacePath);
    markStep('step-08-eslint', eslintResult.passed ? 'passed' : 'failed', eslintResult.note);
    log(`  ${eslintResult.passed ? '✅' : '❌'} ESLint: ${eslintResult.note}`, colors.reset);

    // step-10: Tests
    const testsResult = runTestsStep(workspacePath);
    markStep('step-10-tests-coverage', testsResult.passed ? 'passed' : 'failed', testsResult.note);
    log(`  ${testsResult.passed ? '✅' : '❌'} Tests: ${testsResult.note}`, colors.reset);

    // step-14: Reconcile strict
    const reconcileResult = await runReconcileStep(workspacePath);
    markStep('step-14-reconcile-strict', reconcileResult.passed ? 'passed' : 'failed', reconcileResult.note);
    log(`  ${reconcileResult.passed ? '✅' : '❌'} Reconcile: ${reconcileResult.note}`, colors.reset);

    // step-15: Learn
    const learnResult = runLearnStep(workspacePath, reconcileResult);
    markStep('step-15-learn', learnResult.passed ? 'passed' : 'failed', learnResult.note);
    log(`  ${learnResult.passed ? '✅' : '❌'} Learn: ${learnResult.note}`, colors.reset);

    // step-17: DEV_LOG
    const devlogResult = runDevlogStep(workspacePath);
    markStep('step-17-devlog', devlogResult.passed ? 'passed' : 'failed', devlogResult.note);
    log(`  ${devlogResult.passed ? '✅' : '❌'} DEV_LOG: ${devlogResult.note}`, colors.reset);
    console.log('');
  }

  // Print pending manual steps
  const refreshed = engine.readLedger(workspacePath, current.workItemId);
  if (!refreshed) {
    logError('Failed to reload ledger after updates');
    process.exit(1);
  }

  const pendingManual = refreshed.steps.filter(
    s => s.status === 'pending' && s.required,
  );
  if (pendingManual.length > 0) {
    logWarning(`${pendingManual.length} manual step(s) still pending:`);
    for (const step of pendingManual) {
      log(`  ⬜ ${step.id}: ${step.name}`, colors.reset);
      log(`     → deca ledger step pass ${step.id} --note "reason"`, colors.dim);
    }
    console.log('');
  }

  // Validate
  const validation = engine.validateLedger(workspacePath, refreshed, frameworkMode);
  if (!validation.valid) {
    logWarning('Framework run completed, but ledger is not yet valid for this mode.');
    for (const e of validation.errors) log(`  • ${e}`, colors.red);

    engine.updateLedger(workspacePath, current.workItemId, (l) => {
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

  engine.updateLedger(workspacePath, current.workItemId, (l) => {
    const entry = findLastRunEntry(l.runHistory, runId) ?? l.runHistory[l.runHistory.length - 1] ?? null;
    if (entry) {
      entry.endedAt = nowIso();
      entry.result = 'success';
    }
    l.workItem.status = 'ready_for_pr';
  });

  logSuccess('Framework run completed and ledger is valid for this mode.');
}
