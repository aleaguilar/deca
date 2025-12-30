#!/usr/bin/env node

/**
 * DECA Post-Task Verification
 * 
 * This script verifies AI work against DECA protocol:
 * - Compares current violations against DECA_BASELINE.json
 * - FAILS only on NEW violations (not in baseline)
 * - WARNS on existing baselined issues
 * 
 * Usage:
 *   npx ts-node scripts/verify-deca-compliance.ts
 *   npx ts-node scripts/verify-deca-compliance.ts --target src/pricing-api
 *   npx ts-node scripts/verify-deca-compliance.ts --manifest src/pricing-api/CONTEXT.yaml
 *   npx ts-node scripts/verify-deca-compliance.ts --diff HEAD~1
 *   npx ts-node scripts/verify-deca-compliance.ts --strict  # Fail on ANY violation
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

// Safe JSON parse helper to prevent crashes on malformed output
function safeJsonParse<T>(json: string, fallback: T, context: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.warn(`[WARN] Failed to parse JSON from ${context}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

// ANSI colors
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

interface Baseline {
  version: string;
  generated_at: string;
  known_issues: {
    circular_dependencies: Array<{ cycle: string[]; id: string }>;
    architectural_violations: Array<{ rule: string; from: string; to: string; id: string }>;
    pattern_violations: Array<{ rule: string; file: string; line: number; id: string }>;
  };
  counts: {
    circular: number;
    architectural: number;
    patterns: number;
    total: number;
  };
}

interface Manifest {
  meta: {
    page?: string;
    module?: string;
    hash: string;
  };
  permissions: {
    allowed_to_modify: string[];
    allowed_to_read: string[];
    forbidden: string[];
  };
  constraints?: {
    forbidden_imports?: Array<{ pattern: string; reason: string }>;
  };
}

interface VerificationResult {
  check: string;
  passed: boolean;
  new_violations: string[];
  baselined_violations: string[];
  details: string[];
}

function log(message: string, color = RESET) {
  console.log(`${color}${message}${RESET}`);
}

function header(title: string) {
  console.log('\n' + '═'.repeat(60));
  log(` ${title}`, BOLD);
  console.log('═'.repeat(60));
}

function generateId(parts: string[]): string {
  const str = parts.join('|');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function loadBaseline(): Baseline | null {
  const baselinePath = 'DECA_BASELINE.json';
  if (!fs.existsSync(baselinePath)) {
    return null;
  }
  try {
    const content = fs.readFileSync(baselinePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function getModifiedFiles(diffRef?: string): string[] {
  try {
    const cmd = diffRef 
      ? `git diff --name-only ${diffRef}`
      : 'git diff --name-only HEAD';
    const output = execSync(cmd, { encoding: 'utf-8' });
    return output.trim().split('\n').filter(f => f.length > 0);
  } catch {
    try {
      const output = execSync('git status --porcelain', { encoding: 'utf-8' });
      return output
        .trim()
        .split('\n')
        .filter(line => line.length > 0)
        .map(line => line.slice(3));
    } catch {
      return [];
    }
  }
}

function loadManifest(manifestPath: string): Manifest | null {
  try {
    const content = fs.readFileSync(manifestPath, 'utf-8');
    return yaml.parse(content);
  } catch {
    return null;
  }
}

function findManifestForFile(filePath: string): string | null {
  let dir = path.dirname(filePath);
  while (dir !== '.' && dir !== '/') {
    const manifestPath = path.join(dir, 'CONTEXT.yaml');
    if (fs.existsSync(manifestPath)) {
      return manifestPath;
    }
    dir = path.dirname(dir);
  }
  
  if (fs.existsSync('CODEBASE_INDEX.yaml')) {
    return 'CODEBASE_INDEX.yaml';
  }
  
  return null;
}

function matchesPattern(filePath: string, pattern: string): boolean {
  const regexPattern = pattern
    .replace(/\*\*/g, '<<<GLOBSTAR>>>')
    .replace(/\*/g, '[^/]*')
    .replace(/<<<GLOBSTAR>>>/g, '.*')
    .replace(/\//g, '\\/');
  
  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(filePath);
}

function runCommand(cmd: string): string {
  try {
    return execSync(cmd, { 
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe']
    });
  } catch (error: any) {
    return error.stdout || error.stderr || '';
  }
}

function checkCircularDependencies(baseline: Baseline | null): VerificationResult {
  const baselineIds = new Set(
    baseline?.known_issues.circular_dependencies.map(c => c.id) || []
  );
  
  const newViolations: string[] = [];
  const baselinedViolations: string[] = [];
  
  try {
    const output = runCommand('npx madge --circular --json src/ 2>/dev/null');
    if (output.trim()) {
      const cycles: string[][] = JSON.parse(output);
      
      for (const cycle of cycles) {
        const id = generateId(cycle);
        const cycleStr = cycle.join(' → ');
        
        if (baselineIds.has(id)) {
          baselinedViolations.push(`[baselined] ${cycleStr}`);
        } else {
          newViolations.push(`[NEW] ${cycleStr}`);
        }
      }
    }
  } catch {
    // madge not available
  }
  
  return {
    check: 'Circular Dependencies',
    passed: newViolations.length === 0,
    new_violations: newViolations,
    baselined_violations: baselinedViolations,
    details: newViolations.length === 0 && baselinedViolations.length === 0 
      ? ['No circular dependencies'] 
      : []
  };
}

function checkArchitecturalRules(baseline: Baseline | null): VerificationResult {
  const baselineIds = new Set(
    baseline?.known_issues.architectural_violations.map(v => v.id) || []
  );
  
  const newViolations: string[] = [];
  const baselinedViolations: string[] = [];
  
  if (!fs.existsSync('.dependency-cruiser.js')) {
    return {
      check: 'Architectural Rules',
      passed: true,
      new_violations: [],
      baselined_violations: [],
      details: ['No .dependency-cruiser.js config found']
    };
  }
  
  try {
    const output = runCommand(
      'npx depcruise --config .dependency-cruiser.js --output-type json src/ 2>/dev/null'
    );
    
    if (output.trim()) {
      const result = safeJsonParse<{ modules?: any[] }>(output, { modules: [] }, 'dependency-cruiser');
      
      for (const module of result.modules || []) {
        for (const dep of module.dependencies || []) {
          for (const rule of dep.rules || []) {
            const id = generateId([rule.name, module.source, dep.resolved || dep.module]);
            const violation = `${rule.name}: ${module.source} → ${dep.resolved || dep.module}`;
            
            if (baselineIds.has(id)) {
              baselinedViolations.push(`[baselined] ${violation}`);
            } else {
              newViolations.push(`[NEW] ${violation}`);
            }
          }
        }
      }
    }
  } catch {
    // depcruise failed
  }
  
  return {
    check: 'Architectural Rules',
    passed: newViolations.length === 0,
    new_violations: newViolations,
    baselined_violations: baselinedViolations,
    details: newViolations.length === 0 && baselinedViolations.length === 0 
      ? ['All architectural rules pass'] 
      : []
  };
}

function checkPatternViolations(baseline: Baseline | null): VerificationResult {
  const baselineIds = new Set(
    baseline?.known_issues.pattern_violations.map(v => v.id) || []
  );
  
  const newViolations: string[] = [];
  const baselinedViolations: string[] = [];
  
  if (!fs.existsSync('sgconfig.yml')) {
    return {
      check: 'Pattern Rules (ast-grep)',
      passed: true,
      new_violations: [],
      baselined_violations: [],
      details: ['No sgconfig.yml config found']
    };
  }
  
  try {
    const output = runCommand('npx sg scan --config sgconfig.yml --json 2>/dev/null');
    
    if (output.trim() && output.trim() !== '[]') {
      const results = JSON.parse(output);
      
      for (const r of results) {
        const id = generateId([
          r.ruleId || r.rule || 'unknown',
          r.file || r.path,
          String(r.range?.start?.line || r.line || 0)
        ]);
        const violation = `${r.ruleId || r.rule}: ${r.file || r.path}:${r.range?.start?.line || r.line || 0}`;
        
        if (baselineIds.has(id)) {
          baselinedViolations.push(`[baselined] ${violation}`);
        } else {
          newViolations.push(`[NEW] ${violation}`);
        }
      }
    }
  } catch {
    // ast-grep failed
  }
  
  return {
    check: 'Pattern Rules (ast-grep)',
    passed: newViolations.length === 0,
    new_violations: newViolations,
    baselined_violations: baselinedViolations,
    details: newViolations.length === 0 && baselinedViolations.length === 0 
      ? ['No pattern violations'] 
      : []
  };
}

function checkPermissionBoundaries(
  modifiedFiles: string[], 
  manifest: Manifest | null
): VerificationResult {
  if (!manifest) {
    return {
      check: 'Permission Boundaries',
      passed: true,
      new_violations: [],
      baselined_violations: [],
      details: ['No manifest to check against']
    };
  }
  
  const violations: string[] = [];
  const allowed = manifest.permissions?.allowed_to_modify || [];
  const forbidden = manifest.permissions?.forbidden || [];
  
  for (const file of modifiedFiles) {
    for (const pattern of forbidden) {
      if (matchesPattern(file, pattern)) {
        violations.push(`[NEW] ${file} → FORBIDDEN by "${pattern}"`);
      }
    }
    
    if (allowed.length > 0) {
      const isAllowed = allowed.some(pattern => matchesPattern(file, pattern));
      if (!isAllowed && !violations.some(v => v.includes(file))) {
        violations.push(`[NEW] ${file} → NOT in allowed_to_modify`);
      }
    }
  }
  
  return {
    check: 'Permission Boundaries',
    passed: violations.length === 0,
    new_violations: violations,
    baselined_violations: [],
    details: violations.length === 0 ? ['All modified files within boundaries'] : []
  };
}

function checkTypeScript(): VerificationResult {
  try {
    execSync('npx tsc --noEmit 2>&1', {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024
    });
    
    return {
      check: 'TypeScript Compilation',
      passed: true,
      new_violations: [],
      baselined_violations: [],
      details: ['No type errors']
    };
  } catch (error: any) {
    const output = error.stdout || error.message;
    const errors = output
      .split('\n')
      .filter((line: string) => line.includes('error TS'))
      .slice(0, 5)
      .map((e: string) => `[NEW] ${e}`);
    
    return {
      check: 'TypeScript Compilation',
      passed: false,
      new_violations: errors,
      baselined_violations: [],
      details: []
    };
  }
}

async function main() {
  const args = process.argv.slice(2);
  let manifestPath: string | null = null;
  let diffRef: string | undefined;
  let strictMode = false;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--manifest' && args[i + 1]) {
      manifestPath = args[i + 1];
      i++;
    } else if (args[i] === '--target' && args[i + 1]) {
      manifestPath = path.join(args[i + 1], 'CONTEXT.yaml');
      i++;
    } else if (args[i] === '--diff' && args[i + 1]) {
      diffRef = args[i + 1];
      i++;
    } else if (args[i] === '--strict') {
      strictMode = true;
    }
  }
  
  header('DECA COMPLIANCE VERIFICATION');
  
  // Load baseline
  const baseline = loadBaseline();
  if (baseline) {
    log(`\n📋 Baseline loaded: ${baseline.counts.total} known issues`, BLUE);
    log(`   Generated: ${baseline.generated_at}`, DIM);
  } else {
    log('\n⚠️  No DECA_BASELINE.json found', YELLOW);
    log('   Run `npm run deca:bootstrap` first for existing codebases', YELLOW);
    log('   Proceeding in strict mode (all violations = failure)', YELLOW);
    strictMode = true;
  }
  
  if (strictMode) {
    log('\n🔒 STRICT MODE: Any violation will fail', YELLOW);
  }
  
  // Get modified files
  const modifiedFiles = getModifiedFiles(diffRef);
  log(`\nModified files: ${modifiedFiles.length}`, BLUE);
  modifiedFiles.slice(0, 10).forEach(f => log(`  - ${f}`, DIM));
  if (modifiedFiles.length > 10) {
    log(`  ... and ${modifiedFiles.length - 10} more`, DIM);
  }
  
  // Load manifest if available
  let manifest: Manifest | null = null;
  if (manifestPath && fs.existsSync(manifestPath)) {
    manifest = loadManifest(manifestPath);
    log(`\nUsing manifest: ${manifestPath}`, BLUE);
  } else if (modifiedFiles.length > 0) {
    manifestPath = findManifestForFile(modifiedFiles[0]);
    if (manifestPath) {
      manifest = loadManifest(manifestPath);
      log(`\nUsing manifest: ${manifestPath}`, BLUE);
    }
  }
  
  // Run checks
  const results: VerificationResult[] = [];
  
  header('RUNNING CHECKS');
  
  log('\n[1/5] Checking permission boundaries...', DIM);
  results.push(checkPermissionBoundaries(modifiedFiles, manifest));
  
  log('[2/5] Checking circular dependencies...', DIM);
  results.push(checkCircularDependencies(strictMode ? null : baseline));
  
  log('[3/5] Checking architectural rules...', DIM);
  results.push(checkArchitecturalRules(strictMode ? null : baseline));
  
  log('[4/5] Checking pattern rules...', DIM);
  results.push(checkPatternViolations(strictMode ? null : baseline));
  
  log('[5/5] Checking TypeScript compilation...', DIM);
  results.push(checkTypeScript());
  
  // Calculate totals
  let totalNew = 0;
  let totalBaselined = 0;
  let allPassed = true;
  
  // Print results
  header('RESULTS');
  
  for (const result of results) {
    const icon = result.passed ? '✅' : '❌';
    const color = result.passed ? GREEN : RED;
    
    console.log('');
    log(`${icon} ${result.check}`, color);
    
    if (result.new_violations.length > 0) {
      log(`   NEW violations: ${result.new_violations.length}`, RED);
      result.new_violations.slice(0, 5).forEach(v => log(`     ${v}`, RED));
      if (result.new_violations.length > 5) {
        log(`     ... and ${result.new_violations.length - 5} more`, DIM);
      }
      totalNew += result.new_violations.length;
    }
    
    if (result.baselined_violations.length > 0) {
      log(`   Baselined (known): ${result.baselined_violations.length}`, YELLOW);
      if (result.baselined_violations.length <= 3) {
        result.baselined_violations.forEach(v => log(`     ${v}`, DIM));
      }
      totalBaselined += result.baselined_violations.length;
    }
    
    if (result.details.length > 0 && result.new_violations.length === 0) {
      result.details.forEach(d => log(`   ${d}`, DIM));
    }
    
    if (!result.passed) allPassed = false;
  }
  
  // Final verdict
  header('VERDICT');
  
  log('');
  log(`📊 Summary:`, BOLD);
  log(`   NEW violations:      ${totalNew}`, totalNew > 0 ? RED : GREEN);
  log(`   Baselined (known):   ${totalBaselined}`, totalBaselined > 0 ? YELLOW : GREEN);
  log('');
  
  if (allPassed) {
    if (totalBaselined > 0) {
      log('✅ PASSED - No new violations introduced', GREEN);
      log(`   (${totalBaselined} known issues tracked in baseline)`, YELLOW);
    } else {
      log('✅ PASSED - DECA COMPLIANT', GREEN);
    }
    process.exit(0);
  } else {
    log('❌ FAILED - New violations detected', RED);
    log('');
    log('To fix:', BOLD);
    log('  1. Review the NEW violations above');
    log('  2. Fix the issues in your code');
    log('  3. Run verification again');
    log('');
    log('If a violation is intentional:', DIM);
    log('  Run `npm run deca:bootstrap` to update the baseline', DIM);
    process.exit(1);
  }
}

main().catch(error => {
  log(`\n❌ Verification failed: ${error.message}`, RED);
  process.exit(1);
});
