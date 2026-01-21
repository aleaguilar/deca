/**
 * deca ci - CI/CD workflow generation and execution
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError } from '../utils';
import { getCurrentWorkItem } from '../io/work-item-store';
import { readLedger, validateLedger } from '../../engine/ledger';

/**
 * Generate GitHub Actions workflow file
 */
export function generateCIWorkflow(workspacePath: string): void {
  const workflowsDir = path.join(workspacePath, '.github', 'workflows');
  fs.mkdirSync(workflowsDir, { recursive: true });
  
  const workflowPath = path.join(workflowsDir, 'deca.yml');
  
  const workflowContent = `# DECA Verification Workflow
# Automatically verifies code architecture on every push/PR

name: DECA Verification

on:
  push:
    branches: [main, master, develop]
  pull_request:
    branches: [main, master, develop]

jobs:
  verify:
    name: Verify Architecture
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
        with:
          fetch-depth: 0  # Full history for git operations
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Install DECA CLI
        run: |
          npm ci --prefix deca-extension
          npm run --prefix deca-extension cli:build
          npm install -g ./deca-extension
      
      - name: DECA Status
        run: deca status
      
      - name: DECA Reconcile (Strict)
        id: reconcile
        run: deca reconcile --strict

      - name: DECA Evidence Ledger (Merge Gate)
        id: ledger
        run: deca ledger validate --mode merge
      
      - name: Summary (Success)
        if: always() && steps.reconcile.outcome == 'success' && steps.ledger.outcome == 'success'
        run: |
          echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "✅ All gates verified successfully (reconcile + ledger)" >> $GITHUB_STEP_SUMMARY

      - name: Summary (Failure)
        if: always() && (steps.reconcile.outcome != 'success' || steps.ledger.outcome != 'success')
        run: |
          echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "❌ Verification failed - see logs above" >> $GITHUB_STEP_SUMMARY
`;

  fs.writeFileSync(workflowPath, workflowContent);
}

/**
 * Run CI checks locally (reconcile + verify in strict mode)
 */
export async function runCI(workspacePath: string): Promise<void> {
  log('\nRunning DECA CI checks...', colors.cyan);
  
  const engine = new DecaEngine();
  
  // Run reconcile in strict mode
  log('  Running reconcile (strict mode)...', colors.dim);
  const reconcileResult = await engine.reconcile(workspacePath, { securityLevel: 'strict' });
  
  if (!reconcileResult.passed) {
    logError('CI failed: Manifest mismatches detected');
    for (const m of reconcileResult.mismatches) {
      log(`  - ${m.type}: ${m.file} - ${m.details}`, colors.red);
    }
    process.exit(1);
  }

  // Ledger gate (merge-mode)
  const current = getCurrentWorkItem(workspacePath);
  if (!current) {
    logError('CI failed: No current work item selected (missing .deca/ledger/current-work-item.json)');
    process.exit(1);
  }
  const ledger = readLedger(workspacePath, current.workItemId);
  if (!ledger) {
    logError(`CI failed: Missing ledger for work item: ${current.workItemId}`);
    process.exit(1);
  }
  const ledgerResult = validateLedger(workspacePath, ledger, 'merge');
  if (!ledgerResult.valid) {
    logError('CI failed: Evidence ledger invalid for merge gate');
    for (const e of ledgerResult.errors) {
      log(`  - ${e}`, colors.red);
    }
    process.exit(1);
  }
  
  // Run verify
  log('  Running verify...', colors.dim);
  const verifyResult = await engine.verify(workspacePath);
  
  if (!verifyResult.passed) {
    logError('CI failed: Verification errors detected');
    for (const v of verifyResult.newViolations) {
      log(`  - ${v.rule}: ${v.file} - ${v.message}`, colors.red);
    }
    process.exit(1);
  }
  
  logSuccess('CI checks passed!');
}

