/**
 * Work Item Store (v0.9.0)
 *
 * Persists the current selected work item for the active session.
 *
 * Stored at: .deca/ledger/current-work-item.json
 */

import * as fs from 'fs';
import * as path from 'path';

export interface CurrentWorkItemContext {
  workItemId: string;
  selectedAt: string;
}

function getLedgerDir(workspacePath: string): string {
  return path.join(workspacePath, '.deca', 'ledger');
}

function getCurrentWorkItemPath(workspacePath: string): string {
  return path.join(getLedgerDir(workspacePath), 'current-work-item.json');
}

function ensureLedgerDir(workspacePath: string): void {
  const dir = getLedgerDir(workspacePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function getCurrentWorkItem(workspacePath: string): CurrentWorkItemContext | null {
  const p = getCurrentWorkItemPath(workspacePath);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as CurrentWorkItemContext;
  } catch {
    return null;
  }
}

export function setCurrentWorkItem(workspacePath: string, workItemId: string): void {
  ensureLedgerDir(workspacePath);
  const p = getCurrentWorkItemPath(workspacePath);
  const ctx: CurrentWorkItemContext = { workItemId, selectedAt: new Date().toISOString() };
  fs.writeFileSync(p, JSON.stringify(ctx, null, 2));
}

export function clearCurrentWorkItem(workspacePath: string): void {
  const p = getCurrentWorkItemPath(workspacePath);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

