/**
 * Evidence Ledger Engine (v0.9.2)
 *
 * Local-first, deterministic verification of process completion.
 * Stores ledgers and evidence artifacts under `.deca/ledger/`.
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  EvidenceLedger,
  LedgerStep,
  LedgerWorkItem,
  LedgerWorkItemType,
  LedgerWorkItemStatus,
  LedgerStepStatus,
  LedgerTags,
  LedgerBinding,
  LedgerRepoRef,
} from '../types';

export interface CreateWorkItemOptions {
  sessionId: string;
  repo: LedgerRepoRef;
  title: string;
  type: LedgerWorkItemType;
  tags?: Partial<LedgerTags>;
  orgId?: string;
  binding?: LedgerBinding;
  classification?: {
    prdRequired?: boolean;
    reason?: string[];
    highRiskCategories?: string[];
  };
}

export interface LedgerValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export type LedgerValidationMode = 'merge' | 'end' | 'deploy';

const LEDGER_SCHEMA_VERSION: EvidenceLedger['schemaVersion'] = '0.9.0';

// -----------------------------------------------------------------------------
// Paths
// -----------------------------------------------------------------------------

export function getLedgerRoot(workspacePath: string): string {
  return path.join(workspacePath, '.deca', 'ledger');
}

export function getWorkItemsRoot(workspacePath: string): string {
  return path.join(getLedgerRoot(workspacePath), 'items');
}

export function getWorkItemDir(workspacePath: string, workItemId: string): string {
  return path.join(getWorkItemsRoot(workspacePath), workItemId);
}

export function getLedgerPath(workspacePath: string, workItemId: string): string {
  return path.join(getWorkItemDir(workspacePath, workItemId), 'ledger.json');
}

export function getEvidenceDir(workspacePath: string, workItemId: string): string {
  return path.join(getWorkItemDir(workspacePath, workItemId), 'evidence');
}

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function acquireStateLock(lockPath: string, retries = 10, baseDelayMs = 25): number {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return fs.openSync(lockPath, 'wx');
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== 'EEXIST') throw err;
      if (attempt === retries) {
        throw new Error(`Failed to acquire ledger state lock: ${lockPath}`);
      }
      sleepSync(baseDelayMs * (attempt + 1));
    }
  }
  throw new Error(`Failed to acquire ledger state lock: ${lockPath}`);
}

function releaseStateLock(lockPath: string, lockFd: number): void {
  try {
    fs.closeSync(lockFd);
  } catch {
    // Ignore close failures; we still try to remove the lock file.
  }
  try {
    fs.unlinkSync(lockPath);
  } catch {
    // Ignore unlink failures; stale locks are handled by retries.
  }
}

function fsyncDir(dirPath: string): void {
  try {
    const dirFd = fs.openSync(dirPath, 'r');
    try {
      fs.fsyncSync(dirFd);
    } finally {
      fs.closeSync(dirFd);
    }
  } catch {
    // Best-effort; skip if platform doesn't allow fsync on directories.
  }
}

// -----------------------------------------------------------------------------
// Work item IDs
// -----------------------------------------------------------------------------

function nextWorkItemId(workspacePath: string): string {
  const ledgerRoot = getLedgerRoot(workspacePath);
  const statePath = path.join(ledgerRoot, 'state.json');
  const lockPath = path.join(ledgerRoot, 'state.json.lock');
  ensureDir(ledgerRoot);
  const lockFd = acquireStateLock(lockPath);

  try {
    let state: { next?: number } = {};
    if (fs.existsSync(statePath)) {
      try {
        state = JSON.parse(fs.readFileSync(statePath, 'utf-8')) as { next?: number };
      } catch {
        state = {};
      }
    }

    const next = (state.next ?? 1);
    state.next = next + 1;
    const tmpPath = `${statePath}.tmp`;
    const data = JSON.stringify(state, null, 2);
    const tmpFd = fs.openSync(tmpPath, 'w');
    try {
      fs.writeFileSync(tmpFd, data);
      fs.fsyncSync(tmpFd);
    } finally {
      fs.closeSync(tmpFd);
    }
    fs.renameSync(tmpPath, statePath);
    fsyncDir(ledgerRoot);

    return `WI-${String(next).padStart(5, '0')}`;
  } finally {
    releaseStateLock(lockPath, lockFd);
  }
}

// -----------------------------------------------------------------------------
// Step templates (maps to your 1–18 framework, v0.9.2)
// -----------------------------------------------------------------------------

function step(id: string, name: string, required: boolean, status: LedgerStepStatus): LedgerStep {
  return { id, name, required, status, artifacts: [], lastRunAt: null, notes: null };
}

function buildDefaultSteps(type: LedgerWorkItemType, prdRequired: boolean): LedgerStep[] {
  // For minor fixes, PRD step exists but is skipped when not required.
  const prdStepRequired = prdRequired || type === 'prd';
  const prdStepStatus: LedgerStepStatus = prdStepRequired ? 'pending' : 'skipped';

  return [
    step('step-01-prd',              'PRD',                                                  prdStepRequired, prdStepStatus),
    step('step-02-taskmaster',       'Taskmaster parse + expand',                             true, 'pending'),
    step('step-03-deca-sequence',    'DECA command sequence',                                 true, 'pending'),
    step('step-04-simplifier',       'Code simplifier (suggest-only)',                        true, 'pending'),
    step('step-05-refactor-hints',   'Refactor hints + justification',                       true, 'pending'),
    step('step-06-dip-verification', 'DIP verification (no facade bypass)',                   true, 'pending'),
    step('step-07-ai-review',        'AI Review loop (Cursor/CodeRabbit/Sourcery/Sentry)',   true, 'pending'),
    step('step-08-eslint',           'ESLint',                                               true, 'pending'),
    step('step-09-playwright',       'Playwright',                                           true, 'pending'),
    step('step-10-tests-coverage',   'Automated tests + touched coverage',                   true, 'pending'),
    step('step-11-user-led-tests',   'User-led tests (AI-authored, user-confirmed)',         true, 'pending'),
    step('step-12-reverse-debug',    'Reverse-debug',                                        true, 'pending'),
    step('step-13-confirm',          'User confirmation',                                    true, 'pending'),
    step('step-14-reconcile-strict', 'DECA reconcile (strict)',                              true, 'pending'),
    step('step-15-learn',            'Learn — extract + apply lessons',                      true, 'pending'),
    step('step-16-deploy',           'Deploy (CI-only)',                                     true, 'pending'),
    step('step-17-devlog',           'DEV_LOG entry',                                        true, 'pending'),
    step('step-18-user-acceptance',  'User acceptance tests (post-deploy)',                  true, 'pending'),
  ];
}

// -----------------------------------------------------------------------------
// Create / read / write
// -----------------------------------------------------------------------------

export function createWorkItemLedger(workspacePath: string, opts: CreateWorkItemOptions): EvidenceLedger {
  const id = nextWorkItemId(workspacePath);

  const tags: LedgerTags = {
    feature: opts.tags?.feature ?? [],
    area: opts.tags?.area ?? [],
    module: opts.tags?.module ?? [],
  };

  const classification = {
    prdRequired: opts.classification?.prdRequired ?? (opts.type === 'prd'),
    reason: opts.classification?.reason ?? [],
    highRiskCategories: opts.classification?.highRiskCategories ?? [],
  };

  const workItem: LedgerWorkItem = {
    id,
    type: opts.type,
    status: 'draft',
    title: opts.title,
    createdAt: new Date().toISOString(),
    deferred: false,
    deferReason: null,
    tags,
  };

  const steps = buildDefaultSteps(opts.type, classification.prdRequired);

  return {
    schemaVersion: LEDGER_SCHEMA_VERSION,
    orgId: opts.orgId,
    repo: opts.repo,
    session: {
      id: opts.sessionId,
      startedAt: new Date().toISOString(),
    },
    workItem,
    binding: opts.binding ?? {},
    classification,
    steps,
    runHistory: [],
  };
}

export function writeLedger(workspacePath: string, ledger: EvidenceLedger): void {
  const itemDir = getWorkItemDir(workspacePath, ledger.workItem.id);
  ensureDir(itemDir);
  ensureDir(getEvidenceDir(workspacePath, ledger.workItem.id));
  fs.writeFileSync(getLedgerPath(workspacePath, ledger.workItem.id), JSON.stringify(ledger, null, 2));
}

export function readLedger(workspacePath: string, workItemId: string): EvidenceLedger | null {
  const p = getLedgerPath(workspacePath, workItemId);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as EvidenceLedger;
  } catch {
    return null;
  }
}

export function updateLedger(
  workspacePath: string,
  workItemId: string,
  mutate: (ledger: EvidenceLedger) => void
): EvidenceLedger | null {
  const ledger = readLedger(workspacePath, workItemId);
  if (!ledger) return null;
  mutate(ledger);
  writeLedger(workspacePath, ledger);
  return ledger;
}

// -----------------------------------------------------------------------------
// Validation
// -----------------------------------------------------------------------------

function artifactExists(workspacePath: string, artifactPath: string): boolean {
  const full = path.isAbsolute(artifactPath) ? artifactPath : path.join(workspacePath, artifactPath);
  return fs.existsSync(full);
}

export function validateLedger(
  workspacePath: string,
  ledger: EvidenceLedger,
  mode: LedgerValidationMode = 'merge'
): LedgerValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (ledger.schemaVersion !== LEDGER_SCHEMA_VERSION) {
    errors.push(`Unsupported ledger schemaVersion: ${ledger.schemaVersion} (expected ${LEDGER_SCHEMA_VERSION})`);
  }

  if (!ledger.workItem?.id) errors.push('Missing workItem.id');
  if (!ledger.session?.id) errors.push('Missing session.id');
  if (!ledger.repo?.name) errors.push('Missing repo.name');

  // Required steps must be passed (with mode-specific allowances)
  //
  // merge: blocks PR merge; deploy is not expected yet.
  // end: blocks session end; deploy may still be pending (deploy runs after merge via CI).
  // deploy: blocks deploy completion; requires deploy evidence too.
  const allowPendingStepIds = new Set<string>();
  if (mode === 'merge' || mode === 'end') {
    allowPendingStepIds.add('step-16-deploy');
    allowPendingStepIds.add('step-18-user-acceptance');
  }

  for (const s of ledger.steps ?? []) {
    if (!s.required) continue;
    if (allowPendingStepIds.has(s.id) && s.status === 'pending') {
      continue;
    }

    if (s.status !== 'passed') {
      errors.push(`Required step not passed: ${s.id} (${s.name}) status=${s.status}`);
    }
    for (const a of s.artifacts ?? []) {
      if (!artifactExists(workspacePath, a.path)) {
        errors.push(`Missing artifact for ${s.id}: ${a.type} at ${a.path}`);
      }
    }
  }

  // Deferred work items should not be "passed" as done
  if (ledger.workItem.deferred && ledger.workItem.status === 'done') {
    warnings.push('Work item is deferred but marked done');
  }

  return { valid: errors.length === 0, errors, warnings };
}

// -----------------------------------------------------------------------------
// Deferral
// -----------------------------------------------------------------------------

export function deferWorkItem(
  workspacePath: string,
  workItemId: string,
  reason: string
): EvidenceLedger | null {
  return updateLedger(workspacePath, workItemId, (l) => {
    l.workItem.deferred = true;
    l.workItem.deferReason = reason;
    l.workItem.status = 'deferred' as LedgerWorkItemStatus;
    for (const s of l.steps) {
      if (s.status !== 'passed') s.status = 'deferred';
    }
  });
}

