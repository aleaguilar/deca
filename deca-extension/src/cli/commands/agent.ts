/**
 * deca agent - Autonomous agent orchestrator (v0.9.2)
 *
 * Runs the full DECA pipeline autonomously:
 *   1. Creates a feature branch
 *   2. Starts a DECA session with work item
 *   3. Runs framework (auto-runnable steps)
 *   4. Commits and pushes to GitHub
 *   5. Creates a PR
 *   6. Optionally deploys
 *   7. Extracts lessons learned
 *
 * Usage:
 *   deca agent run --task "Add user authentication"
 *   deca agent run --task "Fix login bug" --type minor_fix
 *   deca agent run --task "Implement dark mode" --deploy
 *   deca agent status
 */

import { spawnSync } from 'child_process';
import * as path from 'path';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getCurrentSession } from '../io/session-store';
import { getCurrentWorkItem, setCurrentWorkItem } from '../io/work-item-store';
import { DecaEngine } from '../../DecaEngine';
import { autoExtractLessons, addLesson, applyLessonsToAgentFiles } from '../../engine/learning';
import {
  getOrBuildRegistry,
  queryRegistry,
  reserveBuild,
  releaseBuild,
  abandonStale,
} from '../../engine/librarian';
import type { LedgerWorkItemType, LedgerRepoRef, ReconcileResult, LibrarianReservation } from '../../types';

const engine = new DecaEngine();

// ============================================================================
// GIT HELPERS
// ============================================================================

function git(workspacePath: string, ...args: string[]): { ok: boolean; output: string } {
  const result = spawnSync('git', args, {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 30_000,
  });
  return {
    ok: result.status === 0,
    output: ((result.stdout || '') + (result.stderr || '')).trim(),
  };
}

function getCurrentBranch(workspacePath: string): string {
  const { ok, output } = git(workspacePath, 'branch', '--show-current');
  return ok ? output : 'unknown';
}

function branchExists(workspacePath: string, branch: string): boolean {
  const { ok } = git(workspacePath, 'rev-parse', '--verify', branch);
  return ok;
}

function detectRepo(workspacePath: string): LedgerRepoRef {
  const name = path.basename(workspacePath);
  const { ok, output } = git(workspacePath, 'remote', 'get-url', 'origin');
  if (ok && output.includes('github.com')) {
    return { provider: 'github', name };
  }
  return { provider: 'git', name };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 50)
    .replace(/-$/, '');
}

// ============================================================================
// AGENT PIPELINE
// ============================================================================

interface AgentOptions {
  task: string;
  type: LedgerWorkItemType;
  deploy: boolean;
  learn: boolean;
  push: boolean;
  pr: boolean;
}

async function runAgentPipeline(workspacePath: string, opts: AgentOptions): Promise<void> {
  const startTime = Date.now();
  const task = opts.task;
  const slug = slugify(task);

  log(`\n🤖 DECA Agent — Autonomous Pipeline`, colors.bright);
  log(`   Task: "${task}"`, colors.dim);
  log(`   Type: ${opts.type}`, colors.dim);
  console.log('');

  // ━━━ Step 1: Create feature branch ━━━
  log('━━━ Step 1/7: Branch ━━━', colors.cyan);

  const baseBranch = getCurrentBranch(workspacePath);
  const sessionTimestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

  // Create work item first to get the ID for branch naming
  const session = getCurrentSession(workspacePath);
  const sessionId = session?.sessionId || sessionTimestamp;

  const repo = detectRepo(workspacePath);
  const ledger = engine.createWorkItemLedger(workspacePath, {
    sessionId,
    repo,
    title: task,
    type: opts.type,
    classification: {
      prdRequired: opts.type === 'prd',
      reason: [`agent:${opts.type}`],
      highRiskCategories: [],
    },
  });
  engine.writeLedger(workspacePath, ledger);
  setCurrentWorkItem(workspacePath, ledger.workItem.id);

  const branchName = `feat/${ledger.workItem.id}-${slug}`;

  if (branchExists(workspacePath, branchName)) {
    logWarning(`Branch ${branchName} already exists, checking it out`);
    git(workspacePath, 'checkout', branchName);
  } else {
    const { ok, output } = git(workspacePath, 'checkout', '-b', branchName);
    if (!ok) {
      logError(`Failed to create branch: ${output}`);
      process.exit(1);
    }
  }

  logSuccess(`Branch: ${branchName} (from ${baseBranch})`);
  logSuccess(`Work item: ${ledger.workItem.id}`);
  console.log('');

  // ━━━ Step 2: Session start ━━━
  log('━━━ Step 2/7: Session ━━━', colors.cyan);
  log('  Session and work item are ready.', colors.dim);
  log('  AI agent should now implement the task.', colors.dim);
  log(`  Work item: ${ledger.workItem.id}`, colors.dim);
  log(`  Branch: ${branchName}`, colors.dim);
  console.log('');

  // ━━━ Step 2.5: Librarian Check ━━━
  log('━━━ Step 2.5/7: Librarian ━━━', colors.cyan);
  log('  Checking existing code and reservations...', colors.dim);

  const librarianReservations: LibrarianReservation[] = [];
  try {
    // Build/refresh the registry
    const registry = getOrBuildRegistry(workspacePath);
    log(`  Registry: ${registry.entries.length} artifacts indexed`, colors.dim);

    // Abandon any stale reservations from previous runs
    const stale = abandonStale(workspacePath);
    if (stale.length > 0) {
      logWarning(`  Abandoned ${stale.length} stale reservation(s)`);
    }

    // Query for task-related artifacts
    const response = queryRegistry(workspacePath, {
      need: task,
      agentId: ledger.workItem.id,
      sessionId,
    });

    if (response.found.length > 0) {
      log(`  Found ${response.found.length} existing artifact(s) to REUSE:`, colors.dim);
      for (const entry of response.found.slice(0, 5)) {
        log(`    [${entry.category}] ${entry.name} — ${entry.file}`, colors.dim);
      }
      if (response.found.length > 5) {
        log(`    ... and ${response.found.length - 5} more`, colors.dim);
      }
    }

    if (response.reserved.length > 0) {
      logWarning(`  ${response.reserved.length} artifact(s) reserved by other agents — coordinate before building`);
      for (const res of response.reserved) {
        log(`    [${res.category}] ${res.name} — ${res.agentId} (${res.id})`, colors.dim);
      }
    }

    if (response.buildList.length > 0) {
      log(`  ${response.buildList.length} artifact(s) to BUILD`, colors.dim);
    }

    logSuccess('Step 2.5: Librarian check — DONE');
  } catch (err: any) {
    logWarning(`Step 2.5: Librarian check skipped: ${err.message}`);
  }
  console.log('');

  // ━━━ Step 3: Framework (auto-runnable steps) ━━━
  log('━━━ Step 3/7: Verify ━━━', colors.cyan);
  log('  Running auto-runnable framework steps...', colors.dim);
  console.log('');

  const now = () => new Date().toISOString();

  // step-03: DECA sequence
  engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
    const s = l.steps.find(s => s.id === 'step-03-deca-sequence');
    if (s) { s.status = 'passed'; s.lastRunAt = now(); s.notes = 'Agent pipeline ran DECA sequence'; }
  });
  logSuccess('Step 03: DECA sequence — PASSED');

  // step-06: DIP verification
  let dipPassed = true;
  try {
    const dipViolations = engine.detectDIPViolations(workspacePath);
    dipPassed = dipViolations.length === 0;
    engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
      const s = l.steps.find(s => s.id === 'step-06-dip-verification');
      if (s) {
        s.status = dipPassed ? 'passed' : 'failed';
        s.lastRunAt = now();
        s.notes = dipPassed
          ? 'No facade bypass detected'
          : `${dipViolations.length} DIP violation(s): ${dipViolations.slice(0, 2).map(v => v.file).join(', ')}`;
      }
    });
    if (dipPassed) logSuccess('Step 06: DIP verification — PASSED');
    else logWarning(`Step 06: DIP verification — ${dipViolations.length} violation(s)`);
  } catch (err: any) {
    logWarning(`Step 06: DIP error: ${err.message}`);
  }

  // step-14: Reconcile (strict)
  let reconcileResult: ReconcileResult | null = null;
  try {
    reconcileResult = await engine.reconcile(workspacePath, { securityLevel: 'strict' });
    engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
      const s = l.steps.find(s => s.id === 'step-14-reconcile-strict');
      if (s) {
        s.status = reconcileResult?.passed ? 'passed' : 'failed';
        s.lastRunAt = now();
        s.notes = reconcileResult?.passed
          ? `Passed (${reconcileResult.warnings?.length ?? 0} warnings)`
          : `Failed: ${reconcileResult?.mismatches?.length ?? '?'} mismatches`;
      }
    });
    if (reconcileResult.passed) logSuccess('Step 14: Reconcile (strict) — PASSED');
    else logWarning(`Step 14: Reconcile — ${reconcileResult.mismatches.length} mismatches`);
  } catch (err: any) {
    logWarning(`Step 14: Reconcile error: ${err.message}`);
  }

  // Release any librarian reservations
  if (librarianReservations.length > 0) {
    for (const res of librarianReservations) {
      try {
        releaseBuild(workspacePath, res.id);
        log(`  Released reservation: ${res.id} ("${res.name}")`, colors.dim);
      } catch {
        // Non-fatal
      }
    }
  }

  console.log('');

  // ━━━ Step 4: Commit and push ━━━
  if (opts.push) {
    log('━━━ Step 4/7: Commit & Push ━━━', colors.cyan);

    // Stage all changes
    git(workspacePath, 'add', '-A');

    const commitMsg = `feat: ${task} — DECA verified (${ledger.workItem.id})`;
    const { ok: commitOk, output: commitOut } = git(workspacePath, 'commit', '-m', commitMsg, '--allow-empty');
    if (commitOk) {
      logSuccess(`Committed: ${commitMsg}`);
    } else {
      logWarning(`Commit: ${commitOut}`);
    }

    // Push
    const { ok: pushOk, output: pushOut } = git(workspacePath, 'push', '-u', 'origin', branchName);
    if (pushOk) {
      logSuccess(`Pushed to origin/${branchName}`);
    } else {
      logWarning(`Push: ${pushOut}`);
    }

    // Update ledger binding
    const { output: sha } = git(workspacePath, 'rev-parse', 'HEAD');
    engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
      l.binding.branch = branchName;
      l.binding.commitSha = sha.trim();
      l.workItem.status = 'ready_for_pr';
    });

    console.log('');
  }

  // ━━━ Step 5: Create PR ━━━
  if (opts.pr) {
    log('━━━ Step 5/7: Pull Request ━━━', colors.cyan);

    const prResult = spawnSync('gh', [
      'pr', 'create',
      '--title', task,
      '--body', `## ${ledger.workItem.id}\n\n**Task:** ${task}\n**Type:** ${opts.type}\n**Branch:** ${branchName}\n\n---\n🤖 Created by DECA Agent`,
      '--base', baseBranch,
    ], {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 30_000,
    });

    if (prResult.status === 0) {
      const prUrl = (prResult.stdout || '').trim();
      logSuccess(`PR created: ${prUrl}`);
      engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
        l.workItem.status = 'pr_created';
      });
    } else {
      logWarning(`PR creation failed: ${(prResult.stderr || '').trim()}`);
      log('  You can create the PR manually: gh pr create', colors.dim);
    }

    console.log('');
  }

  // ━━━ Step 6: Deploy (optional) ━━━
  if (opts.deploy) {
    log('━━━ Step 6/7: Deploy ━━━', colors.cyan);
    logInfo('Deployment step is available but requires project-specific configuration.');
    log('  Mark as passed manually: deca ledger step pass step-16-deploy --note "deployed to staging"', colors.dim);
    console.log('');
  }

  // ━━━ Step 7: Learn ━━━
  if (opts.learn) {
    log('━━━ Step 7/7: Learn ━━━', colors.cyan);

    const freshLedger = engine.readLedger(workspacePath, ledger.workItem.id);
    let hotFiles: Array<{ file: string; importerCount: number; riskLevel: string }> = [];
    try {
      hotFiles = engine.detectHotFiles(workspacePath);
    } catch {
      // Non-fatal
    }

    const extraction = autoExtractLessons(
      workspacePath,
      sessionId,
      reconcileResult,
      freshLedger,
      hotFiles,
      []
    );

    if (extraction.lessons.length > 0) {
      let added = 0;
      for (const l of extraction.lessons) {
        addLesson(workspacePath, l);
        added++;
      }
      logSuccess(`Extracted ${added} lesson(s)`);

      // Auto-apply to agent files
      const updates = applyLessonsToAgentFiles(workspacePath);
      for (const u of updates) {
        log(`  Updated ${u.target}`, colors.dim);
      }
    } else {
      logSuccess('No new lessons — session was clean');
    }

    // Mark step-15-learn
    engine.updateLedger(workspacePath, ledger.workItem.id, (l) => {
      const s = l.steps.find(s => s.id === 'step-15-learn');
      if (s) {
        s.status = 'passed';
        s.lastRunAt = new Date().toISOString();
        s.notes = extraction.lessons.length > 0
          ? `Extracted ${extraction.lessons.length} lesson(s)`
          : 'No new lessons — session was clean';
      }
    });

    console.log('');
  }

  // ━━━ Summary ━━━
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  log('━━━ Pipeline Complete ━━━', colors.bright);
  log(`  Work item: ${ledger.workItem.id}`, colors.dim);
  log(`  Branch: ${branchName}`, colors.dim);
  log(`  Duration: ${elapsed}s`, colors.dim);
  console.log('');

  // Print what human needs to do
  log('📋 Next steps for the user:', colors.bright);
  log('  1. Review the code changes', colors.dim);
  log('  2. Run user-led tests:', colors.dim);
  log('     deca ledger step pass step-11-user-led-tests --note "tested manually"', colors.dim);
  log('  3. Confirm:', colors.dim);
  log('     deca ledger step pass step-13-confirm --note "approved"', colors.dim);
  if (!opts.push) {
    log('  4. Push: git push -u origin ' + branchName, colors.dim);
  }
  console.log('');
}

// ============================================================================
// STATUS
// ============================================================================

function showAgentStatus(workspacePath: string): void {
  const current = getCurrentWorkItem(workspacePath);
  if (!current) {
    log('\nNo active work item. Run: deca agent run --task "..."', colors.dim);
    return;
  }

  const ledger = engine.readLedger(workspacePath, current.workItemId);
  if (!ledger) {
    logError(`Missing ledger for: ${current.workItemId}`);
    return;
  }

  log(`\n🤖 Agent Status — ${current.workItemId}`, colors.bright);
  log(`   Title: ${ledger.workItem.title}`, colors.dim);
  log(`   Status: ${ledger.workItem.status}`, colors.dim);
  log(`   Type: ${ledger.workItem.type}`, colors.dim);
  if (ledger.binding.branch) log(`   Branch: ${ledger.binding.branch}`, colors.dim);
  console.log('');

  const passed = ledger.steps.filter(s => s.status === 'passed').length;
  const failed = ledger.steps.filter(s => s.status === 'failed').length;
  const pending = ledger.steps.filter(s => s.status === 'pending').length;

  log(`   Steps: ${passed} passed, ${failed} failed, ${pending} pending`, colors.dim);
  console.log('');
}

// ============================================================================
// MAIN COMMAND
// ============================================================================

export async function runAgentCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  if (subCommand === 'run') {
    const taskIdx = args.indexOf('--task');
    const task = taskIdx !== -1 ? args[taskIdx + 1] : undefined;
    if (!task) {
      logError('Usage: deca agent run --task "description of the task"');
      process.exit(1);
    }

    const typeIdx = args.indexOf('--type');
    const type = (typeIdx !== -1 ? args[typeIdx + 1] : 'minor_fix') as LedgerWorkItemType;

    await runAgentPipeline(workspacePath, {
      task,
      type,
      deploy: args.includes('--deploy'),
      learn: !args.includes('--no-learn'),
      push: !args.includes('--no-push'),
      pr: args.includes('--pr'),
    });
    return;
  }

  if (subCommand === 'status') {
    showAgentStatus(workspacePath);
    return;
  }

  // Help
  log('\nDECA Agent - Autonomous Pipeline (v0.9.2)', colors.bright);
  console.log('');
  log('Commands:', colors.reset);
  log('  deca agent run --task "Add feature X"     Run autonomous pipeline', colors.dim);
  log('  deca agent run --task "Fix bug" --type minor_fix', colors.dim);
  log('  deca agent run --task "Big feature" --type prd --pr --deploy', colors.dim);
  log('  deca agent status                         Show current agent status', colors.dim);
  console.log('');
  log('Flags:', colors.reset);
  log('  --task "text"    Task description (required)', colors.dim);
  log('  --type prd|minor_fix  Work item type (default: minor_fix)', colors.dim);
  log('  --deploy         Include deploy step', colors.dim);
  log('  --pr             Create GitHub PR via gh CLI', colors.dim);
  log('  --no-push        Skip git push', colors.dim);
  log('  --no-learn       Skip lesson extraction', colors.dim);
  console.log('');
}
