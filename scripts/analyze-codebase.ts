#!/usr/bin/env node

/**
 * Combined Codebase Analysis Script
 * 
 * Runs all static analysis tools and generates a unified report.
 * 
 * Usage:
 *   npx ts-node scripts/analyze-codebase.ts
 *   npx ts-node scripts/analyze-codebase.ts --json
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

// Safe JSON parse helper to prevent crashes on malformed output
function safeJsonParse<T>(json: string, fallback: T, context: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.warn(`[WARN] Failed to parse JSON from ${context}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

interface AnalysisReport {
  timestamp: string;
  summary: {
    modulesAnalyzed: number;
    circularDeps: number;
    ruleViolations: number;
    unusedFiles: number;
    unusedExports: number;
  };
  circular: string[][];
  violations: any[];
  unused: {
    files: string[];
    exports: string[];
  };
  tsPrune: string[];
}

function runCommand(cmd: string, silent = false): string {
  try {
    return execSync(cmd, { 
      encoding: 'utf-8', 
      maxBuffer: 50 * 1024 * 1024,
      stdio: silent ? 'pipe' : 'inherit'
    });
  } catch (error: any) {
    return error.stdout || '';
  }
}

async function analyze(): Promise<AnalysisReport> {
  console.log('🔍 Running comprehensive codebase analysis...\n');
  
  const report: AnalysisReport = {
    timestamp: new Date().toISOString(),
    summary: {
      modulesAnalyzed: 0,
      circularDeps: 0,
      ruleViolations: 0,
      unusedFiles: 0,
      unusedExports: 0,
    },
    circular: [],
    violations: [],
    unused: { files: [], exports: [] },
    tsPrune: [],
  };

  // 1. Circular dependencies (madge - fast)
  console.log('1/4 Checking circular dependencies (madge)...');
  try {
    const circularJson = runCommand('npx madge --circular --json src/ 2>/dev/null', true);
    if (circularJson) {
      report.circular = safeJsonParse<string[][]>(circularJson, [], 'madge');
      report.summary.circularDeps = report.circular.length;
    }
    console.log(`   Found ${report.summary.circularDeps} circular dependencies`);
  } catch {
    console.log('   Could not run madge');
  }

  // 2. Architectural rules (dependency-cruiser)
  console.log('2/4 Validating architectural rules (dependency-cruiser)...');
  try {
    const depsJson = runCommand(
      'npx depcruise --config .dependency-cruiser.js --output-type json src/ 2>/dev/null',
      true
    );
    if (depsJson) {
      const deps = safeJsonParse<{ modules?: any[]; summary?: { violations?: any[] } }>(depsJson, {}, 'dependency-cruiser');
      report.summary.modulesAnalyzed = deps.modules?.length || 0;
      report.violations = deps.summary?.violations || [];
      report.summary.ruleViolations = report.violations.length;
    }
    console.log(`   Analyzed ${report.summary.modulesAnalyzed} modules`);
    console.log(`   Found ${report.summary.ruleViolations} rule violations`);
  } catch {
    console.log('   Could not run dependency-cruiser');
  }

  // 3. Unused code (knip)
  console.log('3/4 Finding unused code (knip)...');
  try {
    const knipJson = runCommand('npx knip --reporter json 2>/dev/null', true);
    if (knipJson) {
      const knip = safeJsonParse<{ files?: string[]; exports?: string[] }>(knipJson, {}, 'knip');
      report.unused.files = knip.files || [];
      report.unused.exports = knip.exports || [];
      report.summary.unusedFiles = report.unused.files.length;
      report.summary.unusedExports = report.unused.exports.length;
    }
    console.log(`   Found ${report.summary.unusedFiles} unused files`);
    console.log(`   Found ${report.summary.unusedExports} unused exports`);
  } catch {
    console.log('   Could not run knip');
  }

  // 4. TypeScript unused exports (ts-prune)
  console.log('4/4 Checking TypeScript exports (ts-prune)...');
  try {
    const tsPruneOutput = runCommand('npx ts-prune 2>/dev/null', true);
    if (tsPruneOutput) {
      report.tsPrune = tsPruneOutput
        .split('\n')
        .filter(line => line.includes(' - '));
    }
    console.log(`   Found ${report.tsPrune.length} potentially unused TS exports`);
  } catch {
    console.log('   Could not run ts-prune');
  }

  return report;
}

function printSummary(report: AnalysisReport): void {
  console.log('\n' + '═'.repeat(60));
  console.log('  CODEBASE ANALYSIS SUMMARY');
  console.log('═'.repeat(60));
  console.log(`\nTimestamp: ${report.timestamp}`);
  console.log(`\n📦 Modules analyzed: ${report.summary.modulesAnalyzed}`);
  
  if (report.summary.circularDeps > 0) {
    console.log(`\n🔄 Circular dependencies: ${report.summary.circularDeps}`);
    report.circular.slice(0, 5).forEach(cycle => {
      console.log(`   ${cycle.join(' → ')}`);
    });
    if (report.circular.length > 5) {
      console.log(`   ... and ${report.circular.length - 5} more`);
    }
  } else {
    console.log('\n✅ No circular dependencies');
  }
  
  if (report.summary.ruleViolations > 0) {
    console.log(`\n❌ Rule violations: ${report.summary.ruleViolations}`);
    report.violations.slice(0, 5).forEach((v: any) => {
      console.log(`   ${v.from} → ${v.to} (${v.rule?.name})`);
    });
    if (report.violations.length > 5) {
      console.log(`   ... and ${report.violations.length - 5} more`);
    }
  } else {
    console.log('\n✅ No rule violations');
  }
  
  console.log(`\n🗑️  Unused files: ${report.summary.unusedFiles}`);
  console.log(`   Unused exports: ${report.summary.unusedExports}`);
  
  console.log('\n' + '═'.repeat(60));
  
  const hasIssues = report.summary.circularDeps > 0 || 
                    report.summary.ruleViolations > 0;
  
  if (hasIssues) {
    console.log('❌ Issues found - see details above');
  } else {
    console.log('✅ No critical issues found');
  }
  
  console.log('═'.repeat(60) + '\n');
}

// CLI
const args = process.argv.slice(2);
const jsonOutput = args.includes('--json');

analyze().then(report => {
  if (jsonOutput) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printSummary(report);
  }
  
  // Save report
  const outputDir = '.analysis';
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(outputDir, 'report.json'),
    JSON.stringify(report, null, 2)
  );
  
  if (!jsonOutput) {
    console.log(`Report saved to ${outputDir}/report.json`);
  }
  
  // Exit with error if critical issues
  const exitCode = (report.summary.circularDeps > 0 || 
                    report.summary.ruleViolations > 0) ? 1 : 0;
  process.exit(exitCode);
}).catch(error => {
  console.error('Analysis failed:', error);
  process.exit(1);
});
