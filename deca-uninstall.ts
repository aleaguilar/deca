#!/usr/bin/env npx ts-node
/**
 * DECA Uninstaller
 * 
 * Removes all DECA-related files, configurations, scripts, and git hooks from a project.
 * This is the inverse of deca-init.ts
 * 
 * Usage:
 *   npx ts-node deca-uninstall.ts           # Interactive mode (asks for confirmation)
 *   npx ts-node deca-uninstall.ts --force   # Force mode (no confirmation)
 *   npx ts-node deca-uninstall.ts --dry-run # Preview what would be deleted
 *   npx ts-node deca-uninstall.ts --keep-manifests  # Keep CONTEXT.yaml files
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

const DECA_FILES = {
  // Core manifest files
  manifests: [
    '**/CONTEXT.yaml',
    'CODEBASE_INDEX.yaml',
    'CODEBASE_CONTEXT.yaml',
  ],
  
  // Session and baseline files
  session: [
    'DECA_BASELINE.json',
    'DECA_SESSION_PROMPT.md',
    'DECA_FINDINGS.md',
  ],
  
  // Configuration files
  config: [
    '.dependency-cruiser.js',
    '.dependency-cruiser.cjs',
    'sgconfig.yml',
    '.sgconfig.yml',
  ],
  
  // Scripts (exact matches)
  scripts: [
    'scripts/deca-init.ts',
    'scripts/deca-reconcile.ts',
    'scripts/deca-verify.ts',
    'scripts/deca-bootstrap.ts',
    'scripts/deca-workflows.ts',
    'scripts/deca-post-session.sh',
    'scripts/deca-uninstall.ts',
  ],
  
  // AI rules files
  aiRules: [
    '.cursor/rules/deca-agent.mdc',
    '.cursor/rules/deca.mdc',
    'AGENT.md',
    // Note: .cursorrules may have non-DECA content, handled separately
  ],
  
  // GitHub workflows
  workflows: [
    '.github/workflows/deca-verify.yml',
    '.github/workflows/deca-reconcile.yml',
  ],
  
  // Analysis outputs (directories)
  analysisDirs: [
    '.analysis',
    'deca-workflows',
  ],
  
  // Analysis outputs (files)
  analysisFiles: [
    'deps-report.html',
    'workflow.mmd',
    'workflow.svg',
    'workflow-explorer.html',
  ],
};

// Package.json scripts to remove
const DECA_SCRIPTS = [
  'deca:init',
  'deca:reconcile',
  'deca:reconcile:fix',
  'deca:verify',
  'deca:bootstrap',
  'deca:post-session',
  'deca:workflow',
];

// Git hooks that might be DECA-specific
const GIT_HOOKS = ['pre-commit', 'commit-msg'];

// ═══════════════════════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';

function log(msg: string, style = RESET) {
  console.log(`${style}${msg}${RESET}`);
}

function header(title: string) {
  console.log('');
  log('═'.repeat(60), CYAN);
  log(` ${title}`, CYAN + BOLD);
  log('═'.repeat(60), CYAN);
}

function findFiles(pattern: string, baseDir = '.'): string[] {
  const results: string[] = [];
  
  if (pattern.startsWith('**/')) {
    // Recursive glob
    const filename = pattern.slice(3);
    walkDir(baseDir, (file) => {
      if (path.basename(file) === filename) {
        results.push(file);
      }
    });
  } else {
    // Direct path
    const fullPath = path.join(baseDir, pattern);
    if (fs.existsSync(fullPath)) {
      results.push(fullPath);
    }
  }
  
  return results;
}

function walkDir(dir: string, callback: (file: string) => void, depth = 0) {
  if (depth > 10) return; // Safety limit
  if (!fs.existsSync(dir)) return;
  
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    
    // Skip node_modules and .git internals (but not .git/hooks)
    if (entry.name === 'node_modules') continue;
    if (entry.name === '.git' && depth > 0) continue;
    
    if (entry.isDirectory()) {
      walkDir(fullPath, callback, depth + 1);
    } else {
      callback(fullPath);
    }
  }
}

function removeFile(filePath: string, dryRun: boolean): boolean {
  try {
    if (dryRun) {
      log(`  [DRY RUN] Would delete: ${filePath}`, DIM);
      return true;
    }
    fs.unlinkSync(filePath);
    log(`  ✓ Deleted: ${filePath}`, GREEN);
    return true;
  } catch (err) {
    log(`  ✗ Failed to delete: ${filePath}`, RED);
    return false;
  }
}

function removeDir(dirPath: string, dryRun: boolean): boolean {
  try {
    if (!fs.existsSync(dirPath)) return false;
    
    if (dryRun) {
      log(`  [DRY RUN] Would delete directory: ${dirPath}`, DIM);
      return true;
    }
    
    fs.rmSync(dirPath, { recursive: true, force: true });
    log(`  ✓ Deleted directory: ${dirPath}`, GREEN);
    return true;
  } catch (err) {
    log(`  ✗ Failed to delete directory: ${dirPath}`, RED);
    return false;
  }
}

async function confirm(message: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  
  return new Promise((resolve) => {
    rl.question(`${YELLOW}${message} (y/N): ${RESET}`, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes');
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// COLLECTORS
// ═══════════════════════════════════════════════════════════════════════════════

interface UninstallPlan {
  files: string[];
  directories: string[];
  gitHooks: string[];
  packageJsonChanges: string[];
  cursorruleChanges: boolean;
  total: number;
}

function collectFilesToRemove(keepManifests: boolean): UninstallPlan {
  const plan: UninstallPlan = {
    files: [],
    directories: [],
    gitHooks: [],
    packageJsonChanges: [],
    cursorruleChanges: false,
    total: 0,
  };
  
  // Collect manifest files
  if (!keepManifests) {
    for (const pattern of DECA_FILES.manifests) {
      plan.files.push(...findFiles(pattern));
    }
  }
  
  // Collect session files
  for (const pattern of DECA_FILES.session) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect config files
  for (const pattern of DECA_FILES.config) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect scripts
  for (const pattern of DECA_FILES.scripts) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect AI rules
  for (const pattern of DECA_FILES.aiRules) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect workflows
  for (const pattern of DECA_FILES.workflows) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect analysis files
  for (const pattern of DECA_FILES.analysisFiles) {
    plan.files.push(...findFiles(pattern));
  }
  
  // Collect analysis directories
  for (const dir of DECA_FILES.analysisDirs) {
    if (fs.existsSync(dir)) {
      plan.directories.push(dir);
    }
  }
  
  // Check git hooks
  for (const hook of GIT_HOOKS) {
    const hookPath = `.git/hooks/${hook}`;
    if (fs.existsSync(hookPath)) {
      const content = fs.readFileSync(hookPath, 'utf-8');
      if (content.includes('deca') || content.includes('DECA')) {
        plan.gitHooks.push(hookPath);
      }
    }
  }
  
  // Check package.json
  if (fs.existsSync('package.json')) {
    try {
      const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      if (pkg.scripts) {
        for (const script of DECA_SCRIPTS) {
          if (pkg.scripts[script]) {
            plan.packageJsonChanges.push(script);
          }
        }
      }
    } catch {}
  }
  
  // Check .cursorrules
  if (fs.existsSync('.cursorrules')) {
    const content = fs.readFileSync('.cursorrules', 'utf-8');
    if (content.includes('DECA') || content.includes('CONTEXT.yaml')) {
      plan.cursorruleChanges = true;
    }
  }
  
  // Remove duplicates
  plan.files = [...new Set(plan.files)];
  plan.directories = [...new Set(plan.directories)];
  
  plan.total = plan.files.length + 
               plan.directories.length + 
               plan.gitHooks.length + 
               plan.packageJsonChanges.length +
               (plan.cursorruleChanges ? 1 : 0);
  
  return plan;
}

// ═══════════════════════════════════════════════════════════════════════════════
// UNINSTALL ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

function removePackageJsonScripts(scripts: string[], dryRun: boolean): boolean {
  if (scripts.length === 0) return true;
  
  try {
    const pkgPath = 'package.json';
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    
    if (dryRun) {
      log(`  [DRY RUN] Would remove scripts from package.json:`, DIM);
      for (const script of scripts) {
        log(`    - ${script}`, DIM);
      }
      return true;
    }
    
    for (const script of scripts) {
      if (pkg.scripts && pkg.scripts[script]) {
        delete pkg.scripts[script];
        log(`  ✓ Removed script: ${script}`, GREEN);
      }
    }
    
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
    return true;
  } catch (err) {
    log(`  ✗ Failed to update package.json`, RED);
    return false;
  }
}

function cleanCursorrules(dryRun: boolean): boolean {
  const cursorrules = '.cursorrules';
  if (!fs.existsSync(cursorrules)) return true;
  
  try {
    let content = fs.readFileSync(cursorrules, 'utf-8');
    
    // Remove DECA-specific sections
    const decaPatterns = [
      /# DECA Protocol[\s\S]*?(?=\n# [A-Z]|\n## |\Z)/gi,
      /## DECA [\s\S]*?(?=\n## |\Z)/gi,
      /When working in this codebase:[\s\S]*?CONTEXT\.yaml[\s\S]*?(?=\n# |\n## |\Z)/gi,
    ];
    
    const originalContent = content;
    for (const pattern of decaPatterns) {
      content = content.replace(pattern, '');
    }
    
    // Clean up multiple newlines
    content = content.replace(/\n{3,}/g, '\n\n').trim();
    
    if (content === originalContent) return true;
    
    if (dryRun) {
      log(`  [DRY RUN] Would clean DECA sections from .cursorrules`, DIM);
      return true;
    }
    
    if (content.trim() === '') {
      fs.unlinkSync(cursorrules);
      log(`  ✓ Removed empty .cursorrules`, GREEN);
    } else {
      fs.writeFileSync(cursorrules, content + '\n');
      log(`  ✓ Cleaned DECA sections from .cursorrules`, GREEN);
    }
    
    return true;
  } catch (err) {
    log(`  ✗ Failed to clean .cursorrules`, RED);
    return false;
  }
}

function cleanEmptyDirs(): void {
  // Clean up empty parent directories left behind
  const dirsToCheck = ['.cursor/rules', '.cursor', '.github/workflows', '.github', 'scripts'];
  
  for (const dir of dirsToCheck) {
    if (fs.existsSync(dir)) {
      try {
        const entries = fs.readdirSync(dir);
        if (entries.length === 0) {
          fs.rmdirSync(dir);
          log(`  ✓ Removed empty directory: ${dir}`, DIM);
        }
      } catch {}
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force') || args.includes('-f');
  const dryRun = args.includes('--dry-run') || args.includes('-n');
  const keepManifests = args.includes('--keep-manifests') || args.includes('-k');
  const help = args.includes('--help') || args.includes('-h');
  
  if (help) {
    console.log(`
${CYAN}DECA Uninstaller${RESET}

Removes all DECA-related files, configurations, and scripts from a project.

${BOLD}Usage:${RESET}
  npx ts-node deca-uninstall.ts [options]

${BOLD}Options:${RESET}
  --force, -f         Skip confirmation prompts
  --dry-run, -n       Preview what would be deleted without deleting
  --keep-manifests, -k  Keep CONTEXT.yaml files (remove everything else)
  --help, -h          Show this help message

${BOLD}What gets removed:${RESET}
  • CONTEXT.yaml manifests (unless --keep-manifests)
  • CODEBASE_INDEX.yaml / CODEBASE_CONTEXT.yaml
  • DECA_BASELINE.json, DECA_SESSION_PROMPT.md, DECA_FINDINGS.md
  • .dependency-cruiser.js, sgconfig.yml
  • scripts/deca-*.ts and scripts/deca-*.sh
  • .cursor/rules/deca-*.mdc, AGENT.md
  • .github/workflows/deca-*.yml
  • .analysis/ and deca-workflows/ directories
  • deca:* scripts from package.json
  • DECA-related git hooks
  • DECA sections from .cursorrules
`);
    process.exit(0);
  }
  
  header('DECA UNINSTALLER');
  
  if (dryRun) {
    log('\n📋 DRY RUN MODE - No files will be deleted\n', YELLOW + BOLD);
  }
  
  // Verify we're in a project directory
  if (!fs.existsSync('package.json')) {
    log('\n⚠️  No package.json found. Run this from your project root.', YELLOW);
    process.exit(1);
  }
  
  // Collect what to remove
  log('\n🔍 Scanning for DECA files...', BLUE);
  const plan = collectFilesToRemove(keepManifests);
  
  if (plan.total === 0) {
    log('\n✨ No DECA files found. Your project is already clean!', GREEN);
    process.exit(0);
  }
  
  // Show summary
  header('UNINSTALL PLAN');
  
  if (plan.files.length > 0) {
    log(`\n📁 Files to delete (${plan.files.length}):`, BOLD);
    for (const file of plan.files) {
      log(`   • ${file}`, DIM);
    }
  }
  
  if (plan.directories.length > 0) {
    log(`\n📂 Directories to delete (${plan.directories.length}):`, BOLD);
    for (const dir of plan.directories) {
      log(`   • ${dir}/`, DIM);
    }
  }
  
  if (plan.gitHooks.length > 0) {
    log(`\n🪝 Git hooks to remove (${plan.gitHooks.length}):`, BOLD);
    for (const hook of plan.gitHooks) {
      log(`   • ${hook}`, DIM);
    }
  }
  
  if (plan.packageJsonChanges.length > 0) {
    log(`\n📦 package.json scripts to remove (${plan.packageJsonChanges.length}):`, BOLD);
    for (const script of plan.packageJsonChanges) {
      log(`   • ${script}`, DIM);
    }
  }
  
  if (plan.cursorruleChanges) {
    log(`\n📝 Will clean DECA sections from .cursorrules`, BOLD);
  }
  
  log(`\n${YELLOW}Total: ${plan.total} items to remove${RESET}`, BOLD);
  
  // Confirm
  if (!force && !dryRun) {
    console.log('');
    const proceed = await confirm('Proceed with uninstall?');
    if (!proceed) {
      log('\n❌ Uninstall cancelled.', YELLOW);
      process.exit(0);
    }
  }
  
  // Execute uninstall
  header('REMOVING DECA FILES');
  
  let success = 0;
  let failed = 0;
  
  // Remove files
  for (const file of plan.files) {
    if (removeFile(file, dryRun)) success++;
    else failed++;
  }
  
  // Remove directories
  for (const dir of plan.directories) {
    if (removeDir(dir, dryRun)) success++;
    else failed++;
  }
  
  // Remove git hooks
  for (const hook of plan.gitHooks) {
    if (removeFile(hook, dryRun)) success++;
    else failed++;
  }
  
  // Update package.json
  if (plan.packageJsonChanges.length > 0) {
    if (removePackageJsonScripts(plan.packageJsonChanges, dryRun)) {
      success += plan.packageJsonChanges.length;
    } else {
      failed += plan.packageJsonChanges.length;
    }
  }
  
  // Clean .cursorrules
  if (plan.cursorruleChanges) {
    if (cleanCursorrules(dryRun)) success++;
    else failed++;
  }
  
  // Clean empty directories
  if (!dryRun) {
    cleanEmptyDirs();
  }
  
  // Summary
  header('UNINSTALL COMPLETE');
  
  if (dryRun) {
    log(`\n📋 Dry run complete. Would remove ${success} items.`, BLUE);
    log(`   Run without --dry-run to actually delete files.`, DIM);
  } else {
    log(`\n✅ Removed: ${success} items`, GREEN);
    if (failed > 0) {
      log(`❌ Failed: ${failed} items`, RED);
    }
    
    log(`\n💡 Next steps:`, BOLD);
    log(`   1. Review changes with: git status`, DIM);
    log(`   2. Commit cleanup: git add -A && git commit -m "chore: Remove DECA"`, DIM);
    
    if (keepManifests) {
      log(`\n📝 Note: CONTEXT.yaml files were preserved (--keep-manifests)`, YELLOW);
    }
  }
  
  console.log('');
}

main().catch((err) => {
  console.error(`${RED}Error: ${err.message}${RESET}`);
  process.exit(1);
});
