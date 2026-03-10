/**
 * DECA Learning Engine (v0.9.2)
 *
 * Extracts lessons from session failures and applies them
 * to agent instruction files (CLAUDE.md, .cursorrules, etc.).
 *
 * All lesson extraction is deterministic — it analyzes:
 * - Reconcile mismatches (ReconcileResult)
 * - Ledger step failures (EvidenceLedger)
 * - Hot-file modifications (DetectionUtils)
 * - Session history (git log + session context)
 *
 * No AI judgment is used. Lessons are derived from concrete signals.
 */

import * as fs from 'fs';
import * as path from 'path';

import type {
  Lesson,
  LessonCategory,
  LessonSeverity,
  LessonsDatabase,
  LessonExtraction,
  AgentFileTarget,
  AgentFileUpdate,
} from '../types';

import type { ReconcileResult } from '../types';
import type { EvidenceLedger } from '../types';

// ============================================================================
// PATHS
// ============================================================================

export function getLessonsPath(workspacePath: string): string {
  return path.join(workspacePath, '.deca', 'lessons.json');
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ============================================================================
// LESSONS DATABASE CRUD
// ============================================================================

export function readLessons(workspacePath: string): LessonsDatabase {
  const lessonsPath = getLessonsPath(workspacePath);
  if (!fs.existsSync(lessonsPath)) {
    return { schemaVersion: '0.9.1', lessons: [], nextId: 1 };
  }
  try {
    return JSON.parse(fs.readFileSync(lessonsPath, 'utf-8')) as LessonsDatabase;
  } catch {
    return { schemaVersion: '0.9.1', lessons: [], nextId: 1 };
  }
}

export function writeLessons(workspacePath: string, db: LessonsDatabase): void {
  const lessonsPath = getLessonsPath(workspacePath);
  ensureDir(path.dirname(lessonsPath));
  fs.writeFileSync(lessonsPath, JSON.stringify(db, null, 2));
}

export function addLesson(
  workspacePath: string,
  lesson: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>
): Lesson {
  const db = readLessons(workspacePath);
  const id = `L-${String(db.nextId).padStart(5, '0')}`;
  db.nextId++;

  // Dedup: don't add if identical trigger+lesson already exists
  const existing = db.lessons.find(
    l => l.trigger === lesson.trigger && l.lesson === lesson.lesson
  );
  if (existing) return existing;

  const full: Lesson = {
    ...lesson,
    id,
    applied: false,
    appliedTo: [],
  };

  db.lessons.push(full);
  writeLessons(workspacePath, db);
  return full;
}

export function pruneLessons(workspacePath: string, olderThanDays: number): number {
  const db = readLessons(workspacePath);
  const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
  const before = db.lessons.length;
  db.lessons = db.lessons.filter(l => {
    const created = new Date(l.createdAt).getTime();
    return created > cutoff;
  });
  const pruned = before - db.lessons.length;
  if (pruned > 0) writeLessons(workspacePath, db);
  return pruned;
}

// ============================================================================
// LESSON EXTRACTION — FROM RECONCILE FAILURES
// ============================================================================

export function extractFromReconcile(
  reconcileResult: ReconcileResult,
  sessionId: string
): Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] {
  const lessons: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] = [];

  if (reconcileResult.passed) return lessons;

  for (const m of reconcileResult.mismatches) {
    let category: LessonCategory = 'manifest';
    let severity: LessonSeverity = 'warn';
    let lesson = '';

    if (m.type === 'undeclared_import' || m.type === 'missing_in_code') {
      category = 'import';
      lesson = `When modifying ${m.file}, update CONTEXT.yaml imports to include all new dependencies.`;
    } else if (m.type === 'undeclared_export' || m.type === 'export_mismatch') {
      category = 'manifest';
      lesson = `When adding exports to ${m.file}, update CONTEXT.yaml exports section.`;
    } else if (m.type === 'orphaned_file') {
      category = 'architecture';
      severity = 'info';
      lesson = `File ${m.file} is not imported by anything. Consider removing or integrating it.`;
    } else if (m.type === 'broken_import') {
      category = 'import';
      severity = 'critical';
      lesson = `Import in ${m.file} points to non-existent module: ${m.details}. Verify paths after refactoring.`;
    } else if (m.type === 'stale_manifest') {
      category = 'manifest';
      lesson = `Manifest for ${m.file} is stale. Regenerate with "deca install" after structural changes.`;
    } else if (m.type === 'hot_file_modified') {
      category = 'architecture';
      severity = 'warn';
      lesson = `Hot file ${m.file} was modified. Check all downstream consumers for breaking changes.`;
    } else {
      lesson = `Reconcile mismatch in ${m.file}: ${m.details}. Run "deca reconcile" before committing.`;
    }

    lessons.push({
      createdAt: new Date().toISOString(),
      sessionId,
      category,
      trigger: `reconcile:${m.type} in ${m.file}`,
      lesson,
      files: [m.file],
      severity,
    });
  }

  return lessons;
}

// ============================================================================
// LESSON EXTRACTION — FROM LEDGER STEP FAILURES
// ============================================================================

export function extractFromLedger(
  ledger: EvidenceLedger,
  sessionId: string
): Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] {
  const lessons: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] = [];

  for (const step of ledger.steps) {
    if (step.status !== 'failed') continue;

    let category: LessonCategory = 'workflow';
    let severity: LessonSeverity = 'warn';
    let lesson = '';

    switch (step.id) {
      case 'step-06-dip-verification':
        category = 'architecture';
        severity = 'critical';
        lesson = `DIP violation: ${step.notes || 'direct engine imports bypass facade'}. Use DecaEngine facade instead of importing engine/* directly.`;
        break;

      case 'step-08-eslint':
        category = 'style';
        lesson = `ESLint failed: ${step.notes || 'unknown errors'}. Run "npx eslint . --max-warnings 0" before committing.`;
        break;

      case 'step-10-tests-coverage':
        category = 'test';
        severity = 'critical';
        lesson = `Tests failed: ${step.notes || 'unknown failures'}. Run "npm test" after modifying engine modules.`;
        break;

      case 'step-14-reconcile-strict':
        category = 'manifest';
        severity = 'critical';
        lesson = `Strict reconcile failed: ${step.notes || 'mismatches found'}. Always run "deca reconcile --strict" before completing.`;
        break;

      case 'step-15-learn':
        category = 'workflow';
        severity = 'info';
        lesson = `Learn step failed: ${step.notes || 'lesson extraction error'}. Check .deca/lessons.json for issues.`;
        break;

      case 'step-17-devlog':
        category = 'workflow';
        severity = 'info';
        lesson = `DEV_LOG not updated. Update DEV_LOG.yaml with session notes before ending.`;
        break;

      default:
        lesson = `Step ${step.id} (${step.name}) failed: ${step.notes || 'no details'}. Review and retry.`;
        break;
    }

    lessons.push({
      createdAt: new Date().toISOString(),
      sessionId,
      category,
      trigger: `ledger:${step.id}:failed`,
      lesson,
      files: step.artifacts.map(a => a.path),
      severity,
    });
  }

  return lessons;
}

// ============================================================================
// LESSON EXTRACTION — FROM HOT-FILE MODIFICATIONS
// ============================================================================

export function extractFromHotFiles(
  hotFiles: Array<{ file: string; importerCount: number; riskLevel: string }>,
  modifiedFiles: string[],
  sessionId: string
): Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] {
  const lessons: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] = [];

  for (const hot of hotFiles) {
    if (!modifiedFiles.includes(hot.file)) continue;
    if (hot.importerCount < 5) continue;

    lessons.push({
      createdAt: new Date().toISOString(),
      sessionId,
      category: 'architecture',
      trigger: `hot-file:modified:${hot.file}`,
      lesson: `${hot.file} is imported by ${hot.importerCount} files (risk: ${hot.riskLevel}). Changes cascade widely — test thoroughly and check all downstream consumers.`,
      files: [hot.file],
      severity: hot.riskLevel === 'critical' ? 'critical' : 'warn',
    });
  }

  return lessons;
}

// ============================================================================
// COMBINED AUTO-EXTRACTION
// ============================================================================

export function autoExtractLessons(
  workspacePath: string,
  sessionId: string,
  reconcileResult?: ReconcileResult | null,
  ledger?: EvidenceLedger | null,
  hotFiles?: Array<{ file: string; importerCount: number; riskLevel: string }>,
  modifiedFiles?: string[]
): LessonExtraction {
  const allLessons: Omit<Lesson, 'id' | 'applied' | 'appliedTo'>[] = [];
  const signalsAnalyzed: string[] = [];

  // Extract from reconcile result
  if (reconcileResult && !reconcileResult.passed) {
    const reconcileLessons = extractFromReconcile(reconcileResult, sessionId);
    allLessons.push(...reconcileLessons);
    signalsAnalyzed.push(`reconcile: ${reconcileResult.mismatches.length} mismatches`);
  }

  // Extract from ledger step failures
  if (ledger) {
    const ledgerLessons = extractFromLedger(ledger, sessionId);
    allLessons.push(...ledgerLessons);
    const failedSteps = ledger.steps.filter(s => s.status === 'failed').length;
    signalsAnalyzed.push(`ledger: ${failedSteps} failed steps`);
  }

  // Extract from hot-file modifications
  if (hotFiles && modifiedFiles) {
    const hotFileLessons = extractFromHotFiles(hotFiles, modifiedFiles, sessionId);
    allLessons.push(...hotFileLessons);
    signalsAnalyzed.push(`hot-files: ${hotFiles.length} hot files, ${modifiedFiles.length} modified`);
  }

  return { lessons: allLessons, signalsAnalyzed };
}

// ============================================================================
// AGENT FILE GENERATION
// ============================================================================

function groupByCategory(lessons: Lesson[]): Map<LessonCategory, Lesson[]> {
  const map = new Map<LessonCategory, Lesson[]>();
  for (const l of lessons) {
    if (!map.has(l.category)) map.set(l.category, []);
    map.get(l.category)!.push(l);
  }
  return map;
}

function severityIcon(severity: LessonSeverity): string {
  switch (severity) {
    case 'critical': return '\u{1F534}';
    case 'warn': return '\u26A0\uFE0F';
    case 'info': return '\u{1F4A1}';
  }
}

const CATEGORY_LABELS: Record<LessonCategory, string> = {
  import: 'Import Rules',
  test: 'Testing Rules',
  manifest: 'Manifest Rules',
  architecture: 'Architecture Rules',
  deploy: 'Deployment Rules',
  style: 'Style Rules',
  workflow: 'Workflow Rules',
  general: 'General Rules',
};

export function generateLessonsMarkdown(lessons: Lesson[]): string {
  if (lessons.length === 0) return '';

  const lines: string[] = [
    '',
    '## Lessons Learned (Auto-Generated by DECA)',
    '',
    `> Last updated: ${new Date().toISOString().split('T')[0]} \u2014 ${lessons.length} lesson(s) from DECA sessions`,
    '',
  ];

  const grouped = groupByCategory(lessons);

  // Sort categories by severity of their most severe lesson
  const severityOrder: Record<LessonSeverity, number> = { critical: 0, warn: 1, info: 2 };
  const sortedCategories = Array.from(grouped.entries()).sort((a, b) => {
    const aMax = Math.min(...a[1].map(l => severityOrder[l.severity]));
    const bMax = Math.min(...b[1].map(l => severityOrder[l.severity]));
    return aMax - bMax;
  });

  for (const [category, categoryLessons] of sortedCategories) {
    lines.push(`### ${CATEGORY_LABELS[category]}`);

    // Sort by severity within category
    const sorted = categoryLessons.sort(
      (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
    );

    for (const l of sorted) {
      lines.push(`- ${severityIcon(l.severity)} ${l.lesson} (${l.id}, session ${l.sessionId})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function generateLessonsCursorRule(lessons: Lesson[]): string {
  if (lessons.length === 0) return '';

  const lines: string[] = [
    '---',
    'description: DECA Lessons Learned - auto-generated from session failures',
    'globs: "**/*.ts"',
    '---',
    '',
    '# DECA Lessons Learned',
    '',
    `Auto-generated: ${new Date().toISOString().split('T')[0]} (${lessons.length} lessons)`,
    '',
  ];

  const grouped = groupByCategory(lessons);

  for (const [category, categoryLessons] of grouped.entries()) {
    lines.push(`## ${CATEGORY_LABELS[category]}`);
    lines.push('');
    for (const l of categoryLessons) {
      lines.push(`- ${l.lesson}`);
      if (l.files.length > 0) {
        lines.push(`  Files: ${l.files.join(', ')}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ============================================================================
// APPLY LESSONS TO AGENT FILES
// ============================================================================

const LESSONS_SECTION_START = '## Lessons Learned (Auto-Generated by DECA)';
const LESSONS_SECTION_REGEX = /\n## Lessons Learned \(Auto-Generated by DECA\)[\s\S]*$/;

export function applyLessonsToAgentFiles(
  workspacePath: string
): AgentFileUpdate[] {
  const db = readLessons(workspacePath);
  const lessons = db.lessons;
  const updates: AgentFileUpdate[] = [];

  if (lessons.length === 0) return updates;

  const markdown = generateLessonsMarkdown(lessons);

  // 1. Update CLAUDE.md
  const claudePath = path.join(workspacePath, 'CLAUDE.md');
  if (fs.existsSync(claudePath)) {
    let content = fs.readFileSync(claudePath, 'utf-8');

    // Remove old lessons section if present
    content = content.replace(LESSONS_SECTION_REGEX, '');

    // Append new lessons section
    content = content.trimEnd() + '\n' + markdown;
    fs.writeFileSync(claudePath, content);

    updates.push({
      target: 'CLAUDE.md',
      lessonsWritten: lessons.length,
      path: claudePath,
    });
  }

  // 2. Update .cursorrules
  const cursorPath = path.join(workspacePath, '.cursorrules');
  if (fs.existsSync(cursorPath)) {
    let content = fs.readFileSync(cursorPath, 'utf-8');
    content = content.replace(LESSONS_SECTION_REGEX, '');
    content = content.trimEnd() + '\n' + markdown;
    fs.writeFileSync(cursorPath, content);

    updates.push({
      target: '.cursorrules',
      lessonsWritten: lessons.length,
      path: cursorPath,
    });
  }

  // 3. Write .cursor/rules/lessons.mdc
  const mdcDir = path.join(workspacePath, '.cursor', 'rules');
  if (fs.existsSync(path.join(workspacePath, '.cursor'))) {
    ensureDir(mdcDir);
    const mdcPath = path.join(mdcDir, 'lessons.mdc');
    const mdcContent = generateLessonsCursorRule(lessons);
    fs.writeFileSync(mdcPath, mdcContent);

    updates.push({
      target: '.cursor/rules/lessons.mdc',
      lessonsWritten: lessons.length,
      path: mdcPath,
    });
  }

  // Mark lessons as applied
  for (const l of db.lessons) {
    l.applied = true;
    l.appliedTo = updates.map(u => u.target);
  }
  db.lastApplied = new Date().toISOString();
  writeLessons(workspacePath, db);

  return updates;
}
