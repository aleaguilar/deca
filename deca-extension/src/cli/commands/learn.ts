/**
 * deca learn - Self-learning system for DECA agents (v0.9.1)
 *
 * Extracts lessons from session failures and applies them to agent
 * instruction files (CLAUDE.md, .cursorrules, .cursor/rules/lessons.mdc).
 *
 * Usage:
 *   deca learn                    Show lessons database
 *   deca learn --auto             Auto-extract from current session failures
 *   deca learn --apply            Regenerate agent files from lessons
 *   deca learn --prune --older-than 30  Remove old lessons
 *   deca learn add "lesson text"  Manually add a lesson
 */

import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getCurrentSession } from '../io/session-store';
import { getCurrentWorkItem } from '../io/work-item-store';
import { DecaEngine } from '../../DecaEngine';
import {
  readLessons,
  addLesson,
  pruneLessons,
  autoExtractLessons,
  applyLessonsToAgentFiles,
} from '../../engine/learning';
import type { LessonCategory, LessonSeverity } from '../../types';

const engine = new DecaEngine();

// ============================================================================
// SHOW LESSONS
// ============================================================================

function showLessons(workspacePath: string): void {
  const db = readLessons(workspacePath);

  log('\n📚 DECA Lessons Database', colors.bright);
  console.log('');

  if (db.lessons.length === 0) {
    log('  No lessons recorded yet.', colors.dim);
    log('  Lessons are auto-extracted from session failures.', colors.dim);
    log('  Or add manually: deca learn add "lesson text"', colors.dim);
    console.log('');
    return;
  }

  log(`  ${db.lessons.length} lesson(s) recorded`, colors.dim);
  if (db.lastApplied) {
    log(`  Last applied to agent files: ${db.lastApplied.split('T')[0]}`, colors.dim);
  }
  console.log('');

  const severityIcon = (s: LessonSeverity) =>
    s === 'critical' ? '\u{1F534}' : s === 'warn' ? '\u26A0\uFE0F' : '\u{1F4A1}';

  // Group by category
  const grouped = new Map<LessonCategory, typeof db.lessons>();
  for (const l of db.lessons) {
    if (!grouped.has(l.category)) grouped.set(l.category, []);
    grouped.get(l.category)!.push(l);
  }

  const categoryLabels: Record<LessonCategory, string> = {
    import: 'Import Rules',
    test: 'Testing Rules',
    manifest: 'Manifest Rules',
    architecture: 'Architecture Rules',
    deploy: 'Deployment Rules',
    style: 'Style Rules',
    workflow: 'Workflow Rules',
    general: 'General Rules',
  };

  for (const [category, lessons] of grouped.entries()) {
    log(`  ${categoryLabels[category]}:`, colors.bright);
    for (const l of lessons) {
      const applied = l.applied ? ' [applied]' : '';
      log(`    ${severityIcon(l.severity)} ${l.lesson}`, colors.reset);
      log(`      ${l.id} | session ${l.sessionId} | ${l.createdAt.split('T')[0]}${applied}`, colors.dim);
    }
    console.log('');
  }
}

// ============================================================================
// AUTO-EXTRACT FROM SESSION
// ============================================================================

async function autoExtract(workspacePath: string): Promise<void> {
  log('\n🔍 Auto-extracting lessons from session...', colors.cyan);

  const session = getCurrentSession(workspacePath);
  const sessionId = session?.sessionId || 'unknown';

  // Gather signals
  let reconcileResult = null;
  try {
    reconcileResult = await engine.reconcile(workspacePath);
  } catch {
    logWarning('Could not run reconcile for lesson extraction');
  }

  let ledger = null;
  const currentWi = getCurrentWorkItem(workspacePath);
  if (currentWi) {
    ledger = engine.readLedger(workspacePath, currentWi.workItemId);
  }

  let hotFiles: Array<{ file: string; importerCount: number; riskLevel: string }> = [];
  try {
    hotFiles = engine.detectHotFiles(workspacePath);
  } catch {
    // Non-fatal
  }

  // Extract lessons
  const extraction = autoExtractLessons(
    workspacePath,
    sessionId,
    reconcileResult,
    ledger,
    hotFiles,
    // modifiedFiles — approximate from git
    []
  );

  console.log('');
  log('Signals analyzed:', colors.dim);
  for (const s of extraction.signalsAnalyzed) {
    log(`  • ${s}`, colors.dim);
  }
  console.log('');

  if (extraction.lessons.length === 0) {
    logSuccess('No new lessons found. Session looks clean!');
    return;
  }

  // Add to database
  let added = 0;
  for (const l of extraction.lessons) {
    const result = addLesson(workspacePath, l);
    if (result.id.startsWith('L-')) added++;
  }

  logSuccess(`Extracted ${extraction.lessons.length} lesson(s), ${added} new`);
  log('  Run "deca learn --apply" to update agent files', colors.dim);
}

// ============================================================================
// APPLY TO AGENT FILES
// ============================================================================

function applyToFiles(workspacePath: string): void {
  log('\n📝 Applying lessons to agent files...', colors.cyan);
  console.log('');

  const updates = applyLessonsToAgentFiles(workspacePath);

  if (updates.length === 0) {
    logWarning('No lessons to apply (database is empty)');
    return;
  }

  for (const u of updates) {
    logSuccess(`Updated ${u.target} (${u.lessonsWritten} lessons)`);
  }
  console.log('');
  logInfo('Agent files now include lessons learned from previous sessions.');
}

// ============================================================================
// MANUAL ADD
// ============================================================================

function manualAdd(
  workspacePath: string,
  lessonText: string,
  category: LessonCategory = 'general'
): void {
  const session = getCurrentSession(workspacePath);
  const sessionId = session?.sessionId || 'manual';

  const result = addLesson(workspacePath, {
    createdAt: new Date().toISOString(),
    sessionId,
    category,
    trigger: 'manual',
    lesson: lessonText,
    files: [],
    severity: 'warn',
  });

  logSuccess(`Added lesson: ${result.id}`);
  log(`  "${lessonText}"`, colors.dim);
}

// ============================================================================
// PRUNE OLD LESSONS
// ============================================================================

function pruneOld(workspacePath: string, days: number): void {
  const removed = pruneLessons(workspacePath, days);
  if (removed > 0) {
    logSuccess(`Pruned ${removed} lesson(s) older than ${days} days`);
  } else {
    log('No lessons to prune', colors.dim);
  }
}

// ============================================================================
// MAIN COMMAND
// ============================================================================

export async function runLearnCommand(
  workspacePath: string,
  args: string[]
): Promise<void> {
  const hasFlag = (flag: string) => args.includes(flag);

  if (hasFlag('--auto')) {
    await autoExtract(workspacePath);
    return;
  }

  if (hasFlag('--apply')) {
    applyToFiles(workspacePath);
    return;
  }

  if (hasFlag('--prune')) {
    const olderThanIdx = args.indexOf('--older-than');
    const days = olderThanIdx !== -1 ? parseInt(args[olderThanIdx + 1], 10) : 30;
    pruneOld(workspacePath, isNaN(days) ? 30 : days);
    return;
  }

  if (args[0] === 'add') {
    const text = args.slice(1).join(' ').trim();
    if (!text) {
      logError('Usage: deca learn add "lesson text" [--category import|test|manifest|architecture|deploy|style|workflow]');
      process.exit(1);
    }
    const catIdx = args.indexOf('--category');
    const cat = catIdx !== -1 ? (args[catIdx + 1] as LessonCategory) : 'general';
    manualAdd(workspacePath, text, cat);
    return;
  }

  // Default: show lessons
  if (args.length === 0 || args[0] === 'show' || args[0] === 'list') {
    showLessons(workspacePath);
    return;
  }

  // Help
  log('\nDECA Learn - Self-Learning System (v0.9.1)', colors.bright);
  console.log('');
  log('Commands:', colors.reset);
  log('  deca learn                    Show lessons database', colors.dim);
  log('  deca learn --auto             Auto-extract from session failures', colors.dim);
  log('  deca learn --apply            Apply lessons to agent files (CLAUDE.md, .cursorrules)', colors.dim);
  log('  deca learn --prune --older-than 30  Prune old lessons', colors.dim);
  log('  deca learn add "lesson"       Manually add a lesson', colors.dim);
  log('  deca learn add "lesson" --category test  Add with category', colors.dim);
  console.log('');
}
