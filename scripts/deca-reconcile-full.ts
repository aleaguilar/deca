#!/usr/bin/env node

/**
 * DECA Level 2 Reconciliation: Journals vs Ledger
 * 
 * This is the second level of double-entry verification:
 * 
 * Level 1: Code files ←→ CONTEXT.yaml (per module)
 *          "Do the transactions match the journal?"
 * 
 * Level 2: All CONTEXT.yaml ←→ codebase_context.yaml (master)
 *          "Do all journals match the general ledger?"
 * 
 * This ensures:
 * 1. No new modules added without updating ledger
 * 2. No modules removed without updating ledger
 * 3. Cross-module rules are still valid
 * 4. Baseline violations haven't increased
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { execSync, spawnSync } from 'child_process';

// Safe JSON parse helper to prevent crashes on malformed output
function safeJsonParse<T>(json: string, fallback: T, context: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.warn(`[WARN] Failed to parse JSON from ${context}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

function log(msg: string, color = RESET) {
  console.log(`${color}${msg}${RESET}`);
}

interface ReconciliationResult {
  level1Passed: boolean;
  level2Passed: boolean;
  level1Issues: string[];
  level2Issues: {
    newModules: string[];
    removedModules: string[];
    ruleViolations: string[];
    newViolations: string[];
    resolvedViolations: string[];
  };
  baselineComparison: {
    previousViolations: number;
    currentViolations: number;
    improved: boolean;
    regressed: boolean;
  };
}

// ============================================================================
// LOAD FUNCTIONS
// ============================================================================

function loadLedger(projectRoot: string): any | null {
  const ledgerPath = path.join(projectRoot, 'codebase_context.yaml');
  if (!fs.existsSync(ledgerPath)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(ledgerPath, 'utf-8');
    return yaml.parse(content);
  } catch {
    return null;
  }
}

function loadJournal(journalPath: string): any | null {
  if (!fs.existsSync(journalPath)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(journalPath, 'utf-8');
    return yaml.parse(content);
  } catch {
    return null;
  }
}

const IGNORED_SCAN_DIRS = new Set(['.', 'node_modules']);

function shouldScanDir(name: string): boolean {
  return !name.startsWith('.') && !IGNORED_SCAN_DIRS.has(name);
}

function findAllJournals(srcDir: string): string[] {
  const journals: string[] = [];
  
  function scan(dir: string): void {
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    
    if (items.includes('CONTEXT.yaml')) {
      journals.push(path.join(dir, 'CONTEXT.yaml'));
    }
    
    for (const item of items) {
      if (!shouldScanDir(item)) continue;
      
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory()) scan(fullPath);
    }
  }
  
  scan(srcDir);
  return journals;
}

// ============================================================================
// VIOLATION DETECTION
// ============================================================================

function detectCurrentViolations(srcDir: string): string[] {
  const violations: string[] = [];
  
  // Validate srcDir to prevent path traversal
  const resolvedPath = path.resolve(srcDir);
  
  // Check circular dependencies (secure: uses spawnSync with array args)
  try {
    const result = spawnSync('npx', ['madge', '--circular', '--json', '--extensions', 'ts,tsx', resolvedPath], {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      shell: false
    });
    
    const output = result.stdout?.toString() || '';
    if (output.trim()) {
      const cycles = safeJsonParse<string[][]>(output, [], 'madge circular');
      for (const cycle of cycles) {
        violations.push(`CIR-${hashString(cycle.join('->'))}: ${cycle.join(' -> ')}`);
      }
    }
  } catch {}
  
  return violations;
}

function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).substring(0, 8);
}

// ============================================================================
// LEVEL 2 RECONCILIATION
// ============================================================================

function reconcileJournalsWithLedger(
  srcDir: string,
  projectRoot: string
): ReconciliationResult {
  const result: ReconciliationResult = {
    level1Passed: true,
    level2Passed: true,
    level1Issues: [],
    level2Issues: {
      newModules: [],
      removedModules: [],
      ruleViolations: [],
      newViolations: [],
      resolvedViolations: []
    },
    baselineComparison: {
      previousViolations: 0,
      currentViolations: 0,
      improved: false,
      regressed: false
    }
  };
  
  // Load the master ledger
  const ledger = loadLedger(projectRoot);
  if (!ledger) {
    result.level2Passed = false;
    result.level2Issues.ruleViolations.push('Master ledger (codebase_context.yaml) not found');
    return result;
  }
  
  // Find all current journals
  const currentJournalPaths = findAllJournals(srcDir);
  const currentModules = new Set<string>();
  
  for (const jp of currentJournalPaths) {
    const journal = loadJournal(jp);
    if (!journal) continue;
    const fallbackModule = path.relative(srcDir, path.dirname(jp)).replace(/\\/g, '/');
    const moduleName = journal.meta?.module ?? fallbackModule;
    currentModules.add(moduleName);
  }
  
  // Get ledger modules
  const ledgerModules = new Set<string>(
    (ledger.modules || []).map((m: any) => m.name)
  );
  
  // Check for new modules (in journals but not in ledger)
  for (const mod of currentModules) {
    if (!ledgerModules.has(mod)) {
      result.level2Issues.newModules.push(mod);
      result.level2Passed = false;
    }
  }
  
  // Check for removed modules (in ledger but not in journals)
  for (const mod of ledgerModules) {
    if (!currentModules.has(mod)) {
      result.level2Issues.removedModules.push(mod);
      result.level2Passed = false;
    }
  }
  
  // Check cross-module rules
  for (const jp of currentJournalPaths) {
    const journal = loadJournal(jp);
    if (!journal) continue;
    
    const moduleName = journal.meta?.module;
    const deps = journal.dependencies?.internal || [];
    
    // Find rules that apply to this module
    const rules = (ledger.crossModuleRules || []).filter(
      (r: any) => r.from === moduleName
    );
    
    for (const rule of rules) {
      for (const forbidden of rule.cannotImport || []) {
        if (deps.some((d: string) => d === forbidden || d.startsWith(forbidden + '/'))) {
          result.level2Issues.ruleViolations.push(
            `${moduleName} imports ${forbidden}: ${rule.reason}`
          );
          result.level2Passed = false;
        }
      }
    }
  }
  
  // Compare violations against baseline
  const baselineViolationIds = new Set<string>(
    (ledger.baseline?.violations || []).map((v: any) => String(v.id))
  );
  const currentViolations = detectCurrentViolations(srcDir);
  const currentViolationIds = new Set(currentViolations.map(v => v.split(':')[0]));
  
  result.baselineComparison.previousViolations = baselineViolationIds.size;
  result.baselineComparison.currentViolations = currentViolationIds.size;
  
  // New violations (not in baseline)
  for (const v of currentViolations) {
    const id = v.split(':')[0];
    if (!baselineViolationIds.has(id)) {
      result.level2Issues.newViolations.push(v);
      result.level2Passed = false;
    }
  }
  
  // Resolved violations (in baseline but not current)
  for (const id of baselineViolationIds) {
    if (!currentViolationIds.has(id)) {
      result.level2Issues.resolvedViolations.push(id);
    }
  }
  
  result.baselineComparison.improved = result.level2Issues.resolvedViolations.length > 0;
  result.baselineComparison.regressed = result.level2Issues.newViolations.length > 0;
  
  return result;
}

// ============================================================================
// RUN LEVEL 1 RECONCILIATION
// ============================================================================

function runLevel1Reconciliation(srcDir: string): { passed: boolean; issues: string[] } {
  // Validate srcDir to prevent path traversal
  const resolvedPath = path.resolve(srcDir);
  
  try {
    // Use spawnSync with array arguments to prevent command injection
    const result = spawnSync('npx', ['ts-node', 'scripts/deca-reconcile.ts', '--src', resolvedPath], {
      encoding: 'utf-8',
      stdio: 'pipe',
      shell: false
    });
    
    if (result.status === 0) {
      return { passed: true, issues: [] };
    }
    throw new Error('Level 1 reconciliation failed');
  } catch (error: any) {
    return { 
      passed: false, 
      issues: ['Level 1 reconciliation failed - run npm run deca:reconcile for details'] 
    };
  }
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  let srcDir = './src';
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) {
      srcDir = args[i + 1];
      i++;
    }
  }
  
  srcDir = path.resolve(srcDir);
  const projectRoot = path.dirname(srcDir);
  
  console.log('\n');
  log('╔══════════════════════════════════════════════════════════════════════╗', CYAN);
  log('║           DECA FULL RECONCILIATION (Level 1 + Level 2)               ║', CYAN);
  log('╚══════════════════════════════════════════════════════════════════════╝', CYAN);
  
  log(`\nSource: ${srcDir}`, BLUE);
  
  // ── Level 1: Code vs Journals ─────────────────────────────────────────────
  console.log('\n' + '═'.repeat(70));
  log(' LEVEL 1: Code Files ←→ CONTEXT.yaml (Journals)', BOLD);
  log(' "Do the transactions match the journals?"', DIM);
  console.log('═'.repeat(70));
  
  const level1 = runLevel1Reconciliation(srcDir);
  
  if (level1.passed) {
    log(`\n✅ LEVEL 1 PASSED: All code files match their journals`, GREEN);
  } else {
    log(`\n❌ LEVEL 1 FAILED`, RED);
    for (const issue of level1.issues) {
      log(`   - ${issue}`, DIM);
    }
  }
  
  // ── Level 2: Journals vs Ledger ───────────────────────────────────────────
  console.log('\n' + '═'.repeat(70));
  log(' LEVEL 2: All CONTEXT.yaml ←→ codebase_context.yaml (Ledger)', BOLD);
  log(' "Do all journals match the general ledger?"', DIM);
  console.log('═'.repeat(70));
  
  const level2 = reconcileJournalsWithLedger(srcDir, projectRoot);
  
  // New modules
  if (level2.level2Issues.newModules.length > 0) {
    log(`\n📦 New Modules (not in ledger):`, YELLOW);
    for (const mod of level2.level2Issues.newModules) {
      log(`   + ${mod}`, DIM);
    }
  }
  
  // Removed modules
  if (level2.level2Issues.removedModules.length > 0) {
    log(`\n🗑️  Removed Modules (in ledger but not found):`, YELLOW);
    for (const mod of level2.level2Issues.removedModules) {
      log(`   - ${mod}`, DIM);
    }
  }
  
  // Rule violations
  if (level2.level2Issues.ruleViolations.length > 0) {
    log(`\n⛔ Cross-Module Rule Violations:`, RED);
    for (const v of level2.level2Issues.ruleViolations) {
      log(`   ✗ ${v}`, DIM);
    }
  }
  
  // New violations (CRITICAL)
  if (level2.level2Issues.newViolations.length > 0) {
    log(`\n🚨 NEW VIOLATIONS (not in baseline):`, RED);
    for (const v of level2.level2Issues.newViolations) {
      log(`   ✗ ${v}`, DIM);
    }
  }
  
  // Resolved violations (GOOD)
  if (level2.level2Issues.resolvedViolations.length > 0) {
    log(`\n✨ Resolved Violations (improvement!):`, GREEN);
    for (const v of level2.level2Issues.resolvedViolations) {
      log(`   ✓ ${v}`, DIM);
    }
  }
  
  // Level 2 result
  if (level2.level2Passed) {
    log(`\n✅ LEVEL 2 PASSED: All journals match the ledger`, GREEN);
  } else {
    log(`\n❌ LEVEL 2 FAILED`, RED);
  }
  
  // ── Baseline Comparison ───────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(70));
  log(' BASELINE COMPARISON', BOLD);
  console.log('═'.repeat(70));
  
  log(`\n   Previous violations: ${level2.baselineComparison.previousViolations}`, RESET);
  log(`   Current violations:  ${level2.baselineComparison.currentViolations}`, 
    level2.baselineComparison.currentViolations > level2.baselineComparison.previousViolations ? RED : GREEN);
  
  if (level2.baselineComparison.improved) {
    log(`\n   ⬆️  IMPROVED: ${level2.level2Issues.resolvedViolations.length} violation(s) fixed!`, GREEN);
  }
  
  if (level2.baselineComparison.regressed) {
    log(`\n   ⬇️  REGRESSED: ${level2.level2Issues.newViolations.length} new violation(s)!`, RED);
  }
  
  // ── Final Summary ─────────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(70));
  log(' FINAL RESULT', BOLD);
  console.log('═'.repeat(70));
  
  const allPassed = level1.passed && level2.level2Passed;
  
  if (allPassed) {
    log(`\n✅ ALL RECONCILIATION PASSED`, GREEN);
    log(`\n   📋 Level 1: Code ←→ Journals     ✓`, GREEN);
    log(`   📋 Level 2: Journals ←→ Ledger   ✓`, GREEN);
    log(`   📊 Baseline: No regression       ✓`, GREEN);
    console.log('');
    process.exit(0);
  } else {
    log(`\n❌ RECONCILIATION FAILED`, RED);
    
    if (!level1.passed) {
      log(`\n   📋 Level 1: Code ←→ Journals     ✗`, RED);
      log(`      Run: npm run deca:reconcile`, DIM);
    } else {
      log(`\n   📋 Level 1: Code ←→ Journals     ✓`, GREEN);
    }
    
    if (!level2.level2Passed) {
      log(`   📋 Level 2: Journals ←→ Ledger   ✗`, RED);
      log(`      Run: npm run deca:ledger to update ledger`, DIM);
    } else {
      log(`   📋 Level 2: Journals ←→ Ledger   ✓`, GREEN);
    }
    
    console.log('');
    process.exit(1);
  }
}

main().catch(error => {
  log(`\n❌ Reconciliation failed: ${error.message}`, RED);
  process.exit(1);
});
