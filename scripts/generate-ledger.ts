#!/usr/bin/env node

/**
 * DECA Master Ledger Generator
 * 
 * Creates codebase_context.yaml - the General Ledger that:
 * 1. Aggregates all module context.yaml files (journals)
 * 2. Defines cross-module relationships
 * 3. Establishes architectural rules
 * 4. Tracks baseline violations (can only improve, never regress)
 * 
 * Accounting Analogy:
 * - Individual context.yaml = Journal (per department)
 * - codebase_context.yaml = General Ledger (company-wide)
 * - Code files = Transactions
 * - Reconciliation = Audit
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { spawnSync } from 'child_process';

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
const MAGENTA = '\x1b[35m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

function log(msg: string, color = RESET) {
  console.log(`${color}${msg}${RESET}`);
}

// ============================================================================
// TYPES
// ============================================================================

interface ModuleJournal {
  name: string;
  path: string;
  type: string;
  journalPath: string;
  files: string[];
  dependenciesOut: string[];  // What this module imports
  dependenciesIn: string[];   // What imports this module
  externalDeps: string[];
  exports: string[];
  hash: string;
}

interface CrossModuleRule {
  from: string;
  cannotImport: string[];
  reason: string;
}

interface BaselineViolation {
  id: string;
  type: 'circular' | 'architectural' | 'orphan' | 'pattern';
  description: string;
  location: string;
}

interface CodebaseContext {
  meta: {
    version: string;
    generated: string;
    architecture: string;
    pattern: string;
    framework: string;
    srcRoot: string;
  };
  modules: ModuleJournal[];
  crossModuleRules: CrossModuleRule[];
  dependencyGraph: {
    [module: string]: string[];
  };
  baseline: {
    generatedAt: string;
    totalModules: number;
    totalFiles: number;
    totalViolations: number;
    violations: BaselineViolation[];
    canOnlyImprove: boolean;
  };
  verification: {
    lastRun: string | null;
    status: 'passing' | 'failing' | 'unknown';
    journalsInSync: boolean;
  };
}

// ============================================================================
// JOURNAL DISCOVERY
// ============================================================================

function findAllJournals(srcDir: string): string[] {
  const journals: string[] = [];
  
  function scan(dir: string) {
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    
    // Check for CONTEXT.yaml (journal) in this directory
    if (items.includes('CONTEXT.yaml')) {
      journals.push(path.join(dir, 'CONTEXT.yaml'));
    }
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
        scan(fullPath);
      }
    }
  }
  
  scan(srcDir);
  return journals;
}

function parseJournal(journalPath: string, srcDir: string): ModuleJournal | null {
  try {
    const content = fs.readFileSync(journalPath, 'utf-8');
    const parsed = yaml.parse(content);
    
    const modulePath = path.dirname(journalPath);
    const relativePath = path.relative(srcDir, modulePath);
    
    return {
      name: parsed.meta?.module || relativePath,
      path: relativePath,
      type: parsed.meta?.type || 'module',
      journalPath: path.relative(srcDir, journalPath),
      files: (parsed.files || []).map((f: any) => typeof f === 'object' ? f.path : f),
      dependenciesOut: parsed.dependencies?.internal || [],
      dependenciesIn: parsed.used_by || [],
      externalDeps: parsed.dependencies?.external || [],
      exports: parsed.exports || [],
      hash: parsed.meta?.hash || ''
    };
  } catch (e) {
    return null;
  }
}

// ============================================================================
// CROSS-MODULE RULES GENERATION
// ============================================================================

function generateCrossModuleRules(modules: ModuleJournal[], pattern: string): CrossModuleRule[] {
  const rules: CrossModuleRule[] = [];
  
  if (pattern === 'layered') {
    // Layered architecture rules
    const layers = ['routes', 'controllers', 'services', 'repositories', 'models'];
    
    for (let i = 0; i < layers.length; i++) {
      const currentLayer = layers[i];
      const higherLayers = layers.slice(0, i);
      
      const moduleInLayer = modules.find(m => 
        m.type === currentLayer || m.name.includes(currentLayer)
      );
      
      if (moduleInLayer && higherLayers.length > 0) {
        rules.push({
          from: moduleInLayer.name,
          cannotImport: higherLayers,
          reason: `${currentLayer} cannot import from higher layers (${higherLayers.join(', ')})`
        });
      }
    }
  } else if (pattern === 'feature-based') {
    // Feature-based architecture rules
    const componentModules = modules.filter(m => m.type === 'components');
    const pageModules = modules.filter(m => m.type === 'pages');
    
    // Components cannot import pages
    for (const comp of componentModules) {
      rules.push({
        from: comp.name,
        cannotImport: pageModules.map(p => p.name),
        reason: 'Components cannot import pages (wrong direction)'
      });
    }
    
    // Pages cannot import other pages (unless through routing)
    for (const page of pageModules) {
      const otherPages = pageModules.filter(p => p.name !== page.name).map(p => p.name);
      if (otherPages.length > 0) {
        rules.push({
          from: page.name,
          cannotImport: otherPages,
          reason: 'Pages should not import other pages directly'
        });
      }
    }
  }
  
  return rules;
}

// ============================================================================
// BASELINE DETECTION
// ============================================================================

function detectViolations(srcDir: string, modules: ModuleJournal[], rules: CrossModuleRule[]): BaselineViolation[] {
  const violations: BaselineViolation[] = [];
  
  // Validate srcDir to prevent path traversal
  const resolvedPath = path.resolve(srcDir);
  
  // 1. Check for circular dependencies (secure: uses spawnSync with array args)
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
        violations.push({
          id: generateViolationId('circular', cycle.join(' -> ')),
          type: 'circular',
          description: `Circular dependency: ${cycle.join(' -> ')}`,
          location: cycle[0]
        });
      }
    }
  } catch {}
  
  // 2. Check cross-module rule violations
  for (const rule of rules) {
    const sourceModule = modules.find(m => m.name === rule.from);
    if (!sourceModule) continue;
    
    for (const forbidden of rule.cannotImport) {
      if (sourceModule.dependenciesOut.some(dep => 
        dep === forbidden || dep.startsWith(forbidden + '/')
      )) {
        violations.push({
          id: generateViolationId('architectural', `${rule.from}->${forbidden}`),
          type: 'architectural',
          description: `${rule.from} imports ${forbidden}: ${rule.reason}`,
          location: sourceModule.journalPath
        });
      }
    }
  }
  
  // 3. Check for orphan files (secure: uses spawnSync with array args)
  try {
    const orphanResult = spawnSync('npx', ['madge', '--orphans', '--extensions', 'ts,tsx', resolvedPath], {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      shell: false
    });
    
    const orphanOutput = orphanResult.stdout?.toString() || '';
    if (orphanOutput.trim()) {
      const orphans = orphanOutput.trim()
        .split('\n')
        .filter(f => f.length > 0 && !f.startsWith('Processed') && !f.startsWith('-'));
      
      for (const orphan of orphans) {
        // Skip entry points
        if (orphan.includes('main.') || orphan.includes('index.') || orphan.includes('App.')) {
          continue;
        }
        
        violations.push({
          id: generateViolationId('orphan', orphan),
          type: 'orphan',
          description: `Orphan file (not imported by anything): ${orphan}`,
          location: orphan
        });
      }
    }
  } catch {}
  
  return violations;
}

function generateViolationId(type: string, content: string): string {
  let hash = 0;
  const str = `${type}:${content}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `${type.substring(0, 3).toUpperCase()}-${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

// ============================================================================
// DEPENDENCY GRAPH
// ============================================================================

function buildDependencyGraph(modules: ModuleJournal[]): { [module: string]: string[] } {
  const graph: { [module: string]: string[] } = {};
  
  for (const module of modules) {
    graph[module.name] = module.dependenciesOut;
  }
  
  return graph;
}

// ============================================================================
// ARCHITECTURE DETECTION
// ============================================================================

function detectArchitecture(modules: ModuleJournal[]): { type: string; pattern: string } {
  const types = modules.map(m => m.type);
  
  const hasServices = types.includes('services');
  const hasControllers = types.includes('controllers');
  const hasPages = types.includes('pages');
  const hasComponents = types.includes('components');
  const hasRoutes = types.includes('routes');
  
  let type = 'unknown';
  let pattern = 'unknown';
  
  if (hasControllers || hasRoutes) {
    if (hasPages || hasComponents) {
      type = 'fullstack';
    } else {
      type = 'backend';
    }
  } else if (hasPages || hasComponents) {
    type = 'frontend';
  }
  
  if (hasServices && hasControllers) {
    pattern = 'layered';
  } else if (hasPages && !hasServices) {
    pattern = 'feature-based';
  } else {
    pattern = 'mixed';
  }
  
  return { type, pattern };
}

// ============================================================================
// MAIN: GENERATE CODEBASE CONTEXT
// ============================================================================

export function generateCodebaseContext(srcDir: string): CodebaseContext {
  srcDir = path.resolve(srcDir);
  
  // Find all journal files
  const journalPaths = findAllJournals(srcDir);
  
  // Parse each journal
  const modules: ModuleJournal[] = [];
  for (const jp of journalPaths) {
    const journal = parseJournal(jp, srcDir);
    if (journal) {
      modules.push(journal);
    }
  }
  
  // Detect architecture
  const { type, pattern } = detectArchitecture(modules);
  
  // Generate cross-module rules
  const rules = generateCrossModuleRules(modules, pattern);
  
  // Build dependency graph
  const graph = buildDependencyGraph(modules);
  
  // Detect violations
  const violations = detectViolations(srcDir, modules, rules);
  
  // Count files
  const totalFiles = modules.reduce((sum, m) => sum + m.files.length, 0);
  
  // Detect framework from package.json
  let framework = 'unknown';
  const packageJsonPath = path.join(path.dirname(srcDir), 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      
      if (deps['next']) framework = 'next';
      else if (deps['@remix-run/react']) framework = 'remix';
      else if (deps['vue']) framework = 'vue';
      else if (deps['@angular/core']) framework = 'angular';
      else if (deps['express']) framework = 'express';
      else if (deps['fastify']) framework = 'fastify';
      else if (deps['react']) framework = 'react';
    } catch {}
  }
  
  const context: CodebaseContext = {
    meta: {
      version: '1.0',
      generated: new Date().toISOString(),
      architecture: type,
      pattern: pattern,
      framework: framework,
      srcRoot: path.relative(path.dirname(srcDir), srcDir)
    },
    modules: modules,
    crossModuleRules: rules,
    dependencyGraph: graph,
    baseline: {
      generatedAt: new Date().toISOString(),
      totalModules: modules.length,
      totalFiles: totalFiles,
      totalViolations: violations.length,
      violations: violations,
      canOnlyImprove: true
    },
    verification: {
      lastRun: null,
      status: 'unknown',
      journalsInSync: false
    }
  };
  
  return context;
}

// ============================================================================
// CLI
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
  
  console.log('\n');
  log('╔══════════════════════════════════════════════════════════════════════╗', MAGENTA);
  log('║              DECA MASTER LEDGER GENERATOR                            ║', MAGENTA);
  log('║         Creating codebase_context.yaml (General Ledger)              ║', MAGENTA);
  log('╚══════════════════════════════════════════════════════════════════════╝', MAGENTA);
  
  srcDir = path.resolve(srcDir);
  const projectRoot = path.dirname(srcDir);
  
  log(`\nSource: ${srcDir}`, BLUE);
  
  // Check for journals first
  const journals = findAllJournals(srcDir);
  if (journals.length === 0) {
    log(`\n❌ No journal files (CONTEXT.yaml) found`, RED);
    log(`   Run 'npx ts-node deca-init.ts' first to create journals`, DIM);
    process.exit(1);
  }
  
  log(`\nFound ${journals.length} journal files (CONTEXT.yaml)`, DIM);
  
  // Generate the master ledger
  log(`\nGenerating master ledger...`, CYAN);
  const context = generateCodebaseContext(srcDir);
  
  // Write to file
  const outputPath = path.join(projectRoot, 'codebase_context.yaml');
  const yamlContent = yaml.stringify(context, {
    indent: 2,
    lineWidth: 120
  });
  
  // Add header comments
  const header = `# ═══════════════════════════════════════════════════════════════════════════
# CODEBASE_CONTEXT.YAML - The General Ledger
# ═══════════════════════════════════════════════════════════════════════════
#
# This is the master ledger for the DECA (Double-Entry Coding Architecture).
#
# Accounting Analogy:
#   - Individual CONTEXT.yaml files = Journals (per department/module)
#   - This codebase_context.yaml    = General Ledger (company-wide)
#   - Code changes                  = Transactions
#   - Reconciliation                = Audit
#
# Rules:
#   1. All journals must reconcile with this ledger
#   2. Baseline violations can ONLY IMPROVE, never regress
#   3. Cross-module rules are enforced on every commit
#
# Generated: ${context.meta.generated}
# ═══════════════════════════════════════════════════════════════════════════

`;

  fs.writeFileSync(outputPath, header + yamlContent);
  log(`\n✓ Created: codebase_context.yaml`, GREEN);
  
  // Summary
  console.log('\n' + '═'.repeat(70));
  log(` MASTER LEDGER SUMMARY`, BOLD);
  console.log('═'.repeat(70));
  
  log(`\n📊 Architecture:`, BOLD);
  log(`   Type: ${context.meta.architecture}`, RESET);
  log(`   Pattern: ${context.meta.pattern}`, RESET);
  log(`   Framework: ${context.meta.framework}`, RESET);
  
  log(`\n📁 Modules (Journals):`, BOLD);
  for (const m of context.modules) {
    log(`   - ${m.name} (${m.type}): ${m.files.length} files`, DIM);
  }
  
  log(`\n🔗 Cross-Module Rules:`, BOLD);
  if (context.crossModuleRules.length === 0) {
    log(`   No rules generated`, DIM);
  } else {
    for (const rule of context.crossModuleRules) {
      log(`   - ${rule.from} cannot import: ${rule.cannotImport.join(', ')}`, DIM);
    }
  }
  
  log(`\n⚠️  Baseline Violations:`, BOLD);
  log(`   Total: ${context.baseline.totalViolations}`, context.baseline.totalViolations > 0 ? YELLOW : GREEN);
  if (context.baseline.violations.length > 0) {
    for (const v of context.baseline.violations.slice(0, 5)) {
      log(`   - [${v.id}] ${v.description}`, DIM);
    }
    if (context.baseline.violations.length > 5) {
      log(`   ... and ${context.baseline.violations.length - 5} more`, DIM);
    }
  }
  
  log(`\n✅ Master ledger created. This baseline can only improve, never regress.`, GREEN);
  log(`\n   Commit codebase_context.yaml to version control.`, DIM);
  console.log('');
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    log(`\n❌ Failed: ${error.message}`, RED);
    process.exit(1);
  });
}
