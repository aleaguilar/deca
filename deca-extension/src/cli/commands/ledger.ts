/**
 * deca ledger - Evidence ledger and work item management (v0.9.0)
 *
 * Provides:
 * - work item creation (PRD/minor fix)
 * - selecting current work item (for commit association)
 * - deferral
 * - validation (CI/hook gate)
 */

import * as path from 'path';
import { colors, log, logSuccess, logError, logWarning } from '../utils';
import { getCurrentSession } from '../io/session-store';
import { getCurrentWorkItem, setCurrentWorkItem } from '../io/work-item-store';
import { DecaEngine } from '../../DecaEngine';
import type { LedgerWorkItemType, LedgerRepoRef } from '../../types';

const engine = new DecaEngine();

function detectRepo(workspacePath: string): LedgerRepoRef {
  // Minimal local-first detection.
  // Hosted mode can provide richer metadata later.
  const name = path.basename(workspacePath);
  return { provider: 'git', name };
}

export async function runLedgerCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  switch (subCommand) {
    case 'init': {
      const typeArg = (args[0] || 'prd') as LedgerWorkItemType;
      const title = args.slice(1).join(' ').trim() || 'Untitled work item';

      if (typeArg !== 'prd' && typeArg !== 'minor_fix') {
        logError('Usage: deca ledger init <prd|minor_fix> "title"');
        process.exit(1);
      }

      const session = getCurrentSession(workspacePath);
      if (!session) {
        logError('No active session. Run: deca start');
        process.exit(1);
      }

      const repo = detectRepo(workspacePath);
      const ledger = engine.createWorkItemLedger(workspacePath, {
        sessionId: session.sessionId,
        repo,
        title,
        type: typeArg,
        // Default classification: PRD required for prd items; minor_fix defaults to not required.
        classification: {
          prdRequired: typeArg === 'prd',
          reason: typeArg === 'prd' ? ['work-item:prd'] : ['work-item:minor_fix'],
          highRiskCategories: [],
        },
      });

      engine.writeLedger(workspacePath, ledger);
      setCurrentWorkItem(workspacePath, ledger.workItem.id);

      logSuccess(`Work item created: ${ledger.workItem.id}`);
      log(`  Type: ${ledger.workItem.type}`, colors.dim);
      log(`  Title: ${ledger.workItem.title}`, colors.dim);
      log(`  Ledger: .deca/ledger/items/${ledger.workItem.id}/ledger.json`, colors.dim);
      break;
    }

    case 'select': {
      const id = args[0];
      if (!id) {
        logError('Usage: deca ledger select <workItemId>');
        process.exit(1);
      }
      const ledger = engine.readLedger(workspacePath, id);
      if (!ledger) {
        logError(`Unknown work item: ${id}`);
        process.exit(1);
      }
      setCurrentWorkItem(workspacePath, id);
      logSuccess(`Selected work item: ${id}`);
      break;
    }

    case 'defer': {
      const reason = args.join(' ').trim();
      if (!reason) {
        logError('Usage: deca ledger defer "reason"');
        process.exit(1);
      }

      const current = getCurrentWorkItem(workspacePath);
      if (!current) {
        logError('No current work item selected. Run: deca ledger init ... or deca ledger select ...');
        process.exit(1);
      }

      const updated = engine.deferWorkItem(workspacePath, current.workItemId, reason);
      if (!updated) {
        logError(`Failed to defer work item: ${current.workItemId}`);
        process.exit(1);
      }

      logSuccess(`Deferred work item: ${current.workItemId}`);
      log(`  Reason: ${reason}`, colors.dim);
      break;
    }

    case 'validate': {
      const modeIdx = args.indexOf('--mode');
      const mode = (modeIdx !== -1 ? args[modeIdx + 1] : undefined) as 'merge' | 'end' | 'deploy' | undefined;
      const validationMode = mode ?? 'merge';

      const current = getCurrentWorkItem(workspacePath);
      if (!current) {
        logError('No current work item selected. Run: deca ledger init ... or deca ledger select ...');
        process.exit(1);
      }

      const ledger = engine.readLedger(workspacePath, current.workItemId);
      if (!ledger) {
        logError(`Missing ledger for work item: ${current.workItemId}`);
        process.exit(1);
      }

      const result = engine.validateLedger(workspacePath, ledger, validationMode);
      if (!result.valid) {
        logError('LEDGER VALIDATION FAILED');
        for (const e of result.errors) log(`  • ${e}`, colors.red);
        for (const w of result.warnings) logWarning(`  ${w}`);
        process.exit(1);
      }

      logSuccess('LEDGER VALIDATION PASSED');
      for (const w of result.warnings) logWarning(`  ${w}`);
      break;
    }
    
    case 'step': {
      const action = args[0];
      const stepId = args[1];
      if (!action || !stepId) {
        logError('Usage: deca ledger step <pass|block|note> <stepId> [args...]');
        process.exit(1);
      }
      
      const current = getCurrentWorkItem(workspacePath);
      if (!current) {
        logError('No current work item selected. Run: deca ledger init ... or deca ledger select ...');
        process.exit(1);
      }
      
      const ledger = engine.readLedger(workspacePath, current.workItemId);
      if (!ledger) {
        logError(`Missing ledger for work item: ${current.workItemId}`);
        process.exit(1);
      }

      const rest = args.slice(2);

      if (action === 'pass') {
        // Optional artifact syntax: --artifact type:path
        const artifactIdx = rest.indexOf('--artifact');
        const artifactArg = artifactIdx !== -1 ? rest[artifactIdx + 1] : undefined;
        const noteIdx = rest.indexOf('--note');
        const noteArg = noteIdx !== -1 ? rest[noteIdx + 1] : undefined;
        let foundStep = false;
        engine.updateLedger(workspacePath, current.workItemId, (l) => {
          const step = l.steps.find(s => s.id === stepId);
          if (!step) return;
          foundStep = true;
          step.status = 'passed';
          step.lastRunAt = new Date().toISOString();
          if (noteArg) step.notes = noteArg;
          if (artifactArg && artifactArg.includes(':')) {
            const [type, p] = artifactArg.split(':', 2);
            step.artifacts.push({ type, path: p });
          }
        });
        if (!foundStep) {
          logWarning(`Step not found: ${stepId}`);
          break;
        }
        logSuccess(`Step passed: ${stepId}`);
        break;
      }
      
      if (action === 'block') {
        const msg = rest.join(' ').trim() || 'Blocked';
        let foundStep = false;
        engine.updateLedger(workspacePath, current.workItemId, (l) => {
          const step = l.steps.find(s => s.id === stepId);
          if (!step) return;
          foundStep = true;
          step.status = 'blocked';
          step.lastRunAt = new Date().toISOString();
          step.notes = msg;
        });
        if (!foundStep) {
          logWarning(`Step not found: ${stepId}`);
          break;
        }
        logWarning(`Step blocked: ${stepId}`);
        break;
      }
      
      if (action === 'note') {
        const msg = rest.join(' ').trim();
        if (!msg) {
          logError('Usage: deca ledger step note <stepId> "note text"');
          process.exit(1);
        }
        let foundStep = false;
        engine.updateLedger(workspacePath, current.workItemId, (l) => {
          const step = l.steps.find(s => s.id === stepId);
          if (!step) return;
          foundStep = true;
          step.notes = msg;
          step.lastRunAt = new Date().toISOString();
        });
        if (!foundStep) {
          logWarning(`Step not found: ${stepId}`);
          break;
        }
        logSuccess(`Note added: ${stepId}`);
        break;
      }
      
      logError(`Unknown step action: ${action}`);
      process.exit(1);
    }

    default: {
      log('\nDECA Evidence Ledger (v0.9.0)', colors.bright);
      console.log('');
      log('Commands:', colors.reset);
      log('  deca ledger init <prd|minor_fix> "title"   Create work item + ledger', colors.dim);
      log('  deca ledger select <workItemId>           Select current work item', colors.dim);
      log('  deca ledger validate [--mode merge|end|deploy]  Validate current work item ledger', colors.dim);
      log('  deca ledger defer "reason"                 Defer current work item', colors.dim);
      log('  deca ledger step pass <stepId> [--artifact type:path] [--note text]', colors.dim);
      log('  deca ledger step block <stepId> "reason"', colors.dim);
      log('  deca ledger step note <stepId> "note"', colors.dim);
      console.log('');
    }
  }
}

