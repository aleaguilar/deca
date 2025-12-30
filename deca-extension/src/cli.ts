#!/usr/bin/env node

/**
 * DECA CLI - Command Line Interface
 * Works alongside VS Code extension, uses the same DecaEngine
 */

import { DecaEngine } from './DecaEngine';
import { DecaAudit } from './audit';
import { DevLogManager, DEVLOG_FILENAME } from './DevLog';
import { SessionCategory } from './types';
import { logDebug } from './utils/errors';
import * as path from 'path';
import * as fs from 'fs';
import { spawnSync } from 'child_process';

const engine = new DecaEngine();

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

function log(message: string, color: string = colors.reset): void {
  console.log(`${color}${message}${colors.reset}`);
}

function logSuccess(message: string): void {
  log(`✓ ${message}`, colors.green);
}

function logError(message: string): void {
  log(`✗ ${message}`, colors.red);
}

function logWarning(message: string): void {
  log(`⚠ ${message}`, colors.yellow);
}

function logInfo(message: string): void {
  log(`ℹ ${message}`, colors.cyan);
}

// ==========================================================================
// TASKMASTER INTEGRATION
// ==========================================================================

/**
 * Check if Taskmaster is enabled in deca.config.json
 */
function isTaskmasterEnabled(workspacePath: string): boolean {
  const configPath = path.join(workspacePath, 'deca.config.json');
  if (!fs.existsSync(configPath)) return false;
  
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    return config.taskmaster?.enabled === true;
  } catch {
    return false;
  }
}

/**
 * Setup Taskmaster integration files
 */
function setupTaskmaster(workspacePath: string): void {
  // Create .taskmaster/config.json
  const taskmasterDir = path.join(workspacePath, '.taskmaster');
  fs.mkdirSync(taskmasterDir, { recursive: true });
  
  const taskmasterConfig = {
    models: {
      main: {
        provider: "anthropic",
        modelId: "claude-sonnet-4-20250514",
        maxTokens: 64000,
        temperature: 0.2
      },
      research: {
        provider: "openai",
        modelId: "gpt-4o",
        maxTokens: 16000,
        temperature: 0.1
      },
      fallback: {
        provider: "anthropic",
        modelId: "claude-sonnet-4-20250514",
        maxTokens: 64000,
        temperature: 0.2
      }
    },
    global: {
      logLevel: "info",
      defaultNumTasks: 10,
      defaultSubtasks: 5,
      defaultPriority: "medium"
    }
  };
  
  fs.writeFileSync(
    path.join(taskmasterDir, 'config.json'),
    JSON.stringify(taskmasterConfig, null, 2)
  );
  
  // Create .mcp.json with env var references
  const mcpConfig = {
    mcpServers: {
      "taskmaster-ai": {
        command: "npx",
        args: ["-y", "--package=task-master-ai", "task-master-ai"],
        env: {
          ANTHROPIC_API_KEY: "${ANTHROPIC_API_KEY}",
          OPENAI_API_KEY: "${OPENAI_API_KEY}"
        }
      }
    }
  };
  
  fs.writeFileSync(
    path.join(workspacePath, '.mcp.json'),
    JSON.stringify(mcpConfig, null, 2)
  );
  
  // Update deca.config.json to enable taskmaster
  const decaConfigPath = path.join(workspacePath, 'deca.config.json');
  let decaConfig: Record<string, unknown> = {};
  
  if (fs.existsSync(decaConfigPath)) {
    try {
      decaConfig = JSON.parse(fs.readFileSync(decaConfigPath, 'utf-8'));
    } catch {
      // ignore
    }
  }
  
  decaConfig.taskmaster = {
    enabled: true,
    showOnStart: true
  };
  
  fs.writeFileSync(decaConfigPath, JSON.stringify(decaConfig, null, 2));
}

/**
 * Get pending tasks from Taskmaster (if available)
 */
function getTaskmasterTasks(workspacePath: string): { id: string; title: string; priority: string }[] {
  const tasksPath = path.join(workspacePath, '.taskmaster', 'tasks', 'tasks.json');
  
  if (!fs.existsSync(tasksPath)) {
    return [];
  }
  
  try {
    const data = JSON.parse(fs.readFileSync(tasksPath, 'utf-8'));
    const tasks = data.tasks || [];
    
    return tasks
      .filter((t: any) => t.status === 'pending' || t.status === 'in-progress')
      .slice(0, 5) // Show max 5 tasks
      .map((t: any) => ({
        id: t.id,
        title: t.title?.slice(0, 50) + (t.title?.length > 50 ? '...' : ''),
        priority: t.priority || 'medium'
      }));
  } catch {
    return [];
  }
}

/**
 * Display pending tasks summary
 */
function showPendingTasks(workspacePath: string): void {
  const tasks = getTaskmasterTasks(workspacePath);
  
  if (tasks.length === 0) {
    log('  No pending tasks in Taskmaster', colors.dim);
    return;
  }
  
  log('📋 Pending Tasks:', colors.bright);
  console.log('');
  
  const priorityColors: Record<string, string> = {
    high: colors.red,
    critical: colors.red,
    medium: colors.yellow,
    low: colors.dim
  };
  
  for (const task of tasks) {
    const color = priorityColors[task.priority] || colors.reset;
    const priorityLabel = task.priority.toUpperCase().padEnd(6);
    log(`  #${task.id} ${color}[${priorityLabel}]${colors.reset} ${task.title}`, colors.reset);
  }
  
  console.log('');
  log('  → task-master next          (recommended task)', colors.dim);
  log('  → task-master get-task <id> (task details)', colors.dim);
}

function printBanner(): void {
  console.log(`
${colors.cyan}╔════════════════════════════════════════════════════════════╗
║                                                              ║
║   ${colors.bright}DECA${colors.reset}${colors.cyan} - Double-Entry Coding Architecture               ║
║   ${colors.dim}Verified AI Development${colors.reset}${colors.cyan}                                 ║
║                                                              ║
╚════════════════════════════════════════════════════════════╝${colors.reset}
`);
}

function printChecklist(): void {
  console.log(`
${colors.cyan}╔═══════════════════════════════════════════════════════════════╗
║                 ${colors.bright}DECA DAILY CHECKLIST${colors.reset}${colors.cyan}                          ║
╠═══════════════════════════════════════════════════════════════╣
║                                                               ║
║  ${colors.green}▢ START SESSION${colors.reset}${colors.cyan}                                              ║
║    ${colors.dim}$ deca reconcile${colors.reset}${colors.cyan}                                           ║
║    ${colors.dim}$ deca start --description "What I'm working on"${colors.reset}${colors.cyan}           ║
║                                                               ║
║  ${colors.yellow}▢ DURING WORK${colors.reset}${colors.cyan}                                                ║
║    ${colors.dim}- New file? → Update CONTEXT.yaml${colors.reset}${colors.cyan}                          ║
║    ${colors.dim}- New import? → Add to dependencies${colors.reset}${colors.cyan}                        ║
║    ${colors.dim}- New export? → Add to exports${colors.reset}${colors.cyan}                             ║
║                                                               ║
║  ${colors.magenta}▢ BEFORE COMMIT${colors.reset}${colors.cyan}                                              ║
║    ${colors.dim}$ deca reconcile${colors.reset}${colors.cyan}                                           ║
║    ${colors.dim}$ git commit -m "feat: ... (session: XXXXXX)"${colors.reset}${colors.cyan}              ║
║                                                               ║
║  ${colors.red}▢ END SESSION${colors.reset}${colors.cyan}                                                ║
║    ${colors.dim}$ deca reconcile --strict${colors.reset}${colors.cyan}                                  ║
║    ${colors.dim}$ deca end${colors.reset}${colors.cyan}                                                 ║
║                                                               ║
╠═══════════════════════════════════════════════════════════════╣
║  ${colors.bright}Mantra:${colors.reset}${colors.cyan} "Reconcile before you start,                       ║
║           reconcile before you commit."                       ║
╚═══════════════════════════════════════════════════════════════╝${colors.reset}

${colors.dim}AI Session Prompt:${colors.reset}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
We're working under DECA (Double-Entry Coding Architecture).

Before making changes:
1. Read CONTEXT.yaml in the affected directory
2. Verify imports you need are declared in dependencies
3. If adding new imports, tell me and I'll update the manifest

After changes, I will run 'deca reconcile' to verify.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${colors.dim}More info: See docs/DECA_ADOPTION_SOP.md${colors.reset}
`);
}

function printHelp(): void {
  printBanner();
  console.log(`
${colors.bright}USAGE:${colors.reset}
  deca <command> [options]

${colors.bright}PROJECT SETUP:${colors.reset}
  ${colors.cyan}new <name>${colors.reset}         Create new project with DECA
  ${colors.cyan}init${colors.reset}              Initialize DECA in current project
  ${colors.cyan}install${colors.reset}           Regenerate baseline and manifests (full)
  ${colors.cyan}update${colors.reset}            Update baseline incrementally (fast)
  ${colors.cyan}uninstall${colors.reset}         Remove DECA from project

${colors.bright}VERIFICATION:${colors.reset}
  ${colors.cyan}reconcile${colors.reset}         Verify claims match reality
  ${colors.cyan}status${colors.reset}            Show current DECA status

${colors.bright}SESSIONS (Sandbox by Default):${colors.reset}
  ${colors.cyan}start${colors.reset}             Start session in sandbox (safe, isolated)
  ${colors.cyan}start --direct${colors.reset}    Start session without sandbox (trusted changes)
  ${colors.cyan}review${colors.reset}            Review changes made in sandbox
  ${colors.cyan}merge${colors.reset}             Apply sandbox changes to main branch
  ${colors.cyan}discard${colors.reset}           Discard sandbox changes
  ${colors.cyan}end${colors.reset}               End current session

${colors.bright}AUTOMATION:${colors.reset}
  ${colors.cyan}hooks${colors.reset}             Install git hooks (pre-commit verification)
  ${colors.cyan}ci${colors.reset}                Generate CI/CD workflow (GitHub Actions)

${colors.bright}ANALYSIS TOOLS:${colors.reset}
  ${colors.cyan}tools${colors.reset}             Check/install analysis tools (dep-cruiser, madge, knip)
  ${colors.cyan}analyze${colors.reset}           Run full analysis with all available tools

${colors.bright}SECURITY AUDIT:${colors.reset}
  ${colors.cyan}audit${colors.reset}             Run security & quality audit
  ${colors.cyan}audit rules${colors.reset}       List all available audit rules
  ${colors.cyan}audit cleanup${colors.reset}     Remove old audit reports (keeps last 5)
  ${colors.cyan}audit --json${colors.reset}      Output audit in JSON format
  ${colors.cyan}audit --no-save${colors.reset}   Don't save report to file

${colors.bright}DATABASE IMPACT ANALYSIS:${colors.reset}
  ${colors.cyan}impact <table.field>${colors.reset}  Analyze impact of changing a database field
  ${colors.cyan}impact <table>.*${colors.reset}      Analyze all fields in a table
  ${colors.cyan}impact --report${colors.reset}       Generate full database impact report

${colors.bright}WORKFLOW & DATA LINEAGE (Auto-Discovery):${colors.reset}
  ${colors.cyan}workflow discover${colors.reset}  Auto-discover workflows by scanning code for DB queries
  ${colors.cyan}workflow trace${colors.reset}     Trace a file upstream to its entry point
  ${colors.cyan}workflow tables${colors.reset}    List all detected tables and their usage

${colors.bright}DEV_LOG (Session Continuity):${colors.reset}
  ${colors.cyan}log show [path]${colors.reset}    Show development log for a module
  ${colors.cyan}log show --all${colors.reset}     Show all development logs
  ${colors.cyan}log decision${colors.reset}       Add an architecture decision record
  ${colors.cyan}log debt${colors.reset}           Add a tech debt / known issue
  ${colors.cyan}log init${colors.reset}           Initialize DEV_LOG for a module

${colors.bright}QUICK REFERENCE:${colors.reset}
  ${colors.cyan}checklist${colors.reset}          Display DECA daily checklist and AI prompt
  ${colors.cyan}checklist --poster${colors.reset} Open printable poster in browser
  ${colors.cyan}checklist --text${colors.reset}   Print text-only version for terminal

${colors.bright}OPTIONS:${colors.reset}
  --strict          Use strict mode (warnings become errors)
  --direct          Skip sandbox mode (for trusted changes)
  --description     Session description (for start command)
  --category        Session category: feature, upgrade, debug, refactor, fix, plan, docs
  --template        Project template (for new command): react, next, express, node
  --no-ci           Skip CI workflow generation (for init)
  --no-hooks        Skip git hooks installation (for init)
  --taskmaster      Enable Taskmaster integration (for init)
  --install         Install missing tools (for tools command)
  --rationale       Decision rationale (for log decision)
  --severity        Debt severity: low, medium, high, critical (for log debt)
  --cwd <path>      Override project root (auto-detected by default)
  --help, -h        Show this help message
  --version, -v     Show version

${colors.bright}PROJECT ROOT:${colors.reset}
  DECA auto-detects project root by looking for:
    1. DECA_BASELINE.json (existing DECA project)
    2. .git directory (git repository)
    3. package.json (Node.js project)
  Use --cwd to override if needed.

${colors.bright}EXAMPLES:${colors.reset}
  ${colors.dim}# Create new project with DECA${colors.reset}
  deca new my-app
  deca new my-app --template react

  ${colors.dim}# Initialize DECA in existing project${colors.reset}
  deca init

  ${colors.dim}# Start a coding session${colors.reset}
  deca start --description "Adding user authentication"

  ${colors.dim}# Verify claims match reality${colors.reset}
  deca reconcile

  ${colors.dim}# Install git hooks for auto-verification${colors.reset}
  deca hooks

  ${colors.dim}# Generate GitHub Actions workflow${colors.reset}
  deca ci

  ${colors.dim}# Sandbox mode for risky changes${colors.reset}
  deca sandbox start
  deca sandbox review
  deca sandbox merge

  ${colors.dim}# View development log${colors.reset}
  deca log show src/features/auth
  deca log show --all

  ${colors.dim}# Add architecture decision${colors.reset}
  deca log decision "Use JWT tokens" --rationale "Stateless scaling"

  ${colors.dim}# Track tech debt${colors.reset}
  deca log debt "Hardcoded callback URL" --severity medium

  ${colors.dim}# Analyze database field impact before migration${colors.reset}
  deca impact users.email
  deca impact products.*
  deca impact --report
`);
}

async function runInit(
  workspacePath: string, 
  skipCI: boolean = false, 
  skipHooks: boolean = false,
  enableTaskmaster: boolean = false
): Promise<void> {
  log('\nInitializing DECA...', colors.cyan);
  
  try {
    // Step 0: Install analysis tools for accurate manifest generation (v0.6.0)
    const { installed, missing } = engine.getToolStatus(workspacePath);
    
    if (missing.length > 0) {
      log('  Installing analysis tools for accurate manifests...', colors.cyan);
      
      const packageMap: Record<string, string> = {
        'depcruise': 'dependency-cruiser',
        'madge': 'madge',
        'knip': 'knip',
        'ts-prune': 'ts-prune'
      };
      
      const packagesToInstall = missing.map(t => packageMap[t] || t);
      
      try {
        // Use spawnSync with array arguments to prevent command injection
        const result = spawnSync('npm', ['install', '-D', ...packagesToInstall], { 
          cwd: workspacePath, 
          stdio: 'pipe',  // Suppress npm output for cleaner display
          shell: false
        });
        if (result.status === 0) {
          log(`  ✓ Installed: ${missing.join(', ')}`, colors.green);
        } else {
          throw new Error('npm install failed');
        }
      } catch (err) {
        // Tools are optional - continue without them
        log(`  ⚠ Could not install analysis tools (optional)`, colors.yellow);
        log(`    Run manually: npm install -D ${packagesToInstall.join(' ')}`, colors.dim);
      }
    } else {
      log(`  ✓ Analysis tools already installed`, colors.green);
    }
    
    // Step 1: Create baseline and manifests
    await engine.install(workspacePath);
    log('  ✓ Created DECA_BASELINE.json', colors.green);
    log('  ✓ Created CONTEXT.yaml manifests', colors.green);
    log('  ✓ Created .deca_audit.log', colors.green);
    
    // Step 2: Generate CI workflow (unless --no-ci)
    if (!skipCI) {
      generateCIWorkflow(workspacePath);
      log('  ✓ Created .github/workflows/deca.yml', colors.green);
    }
    
    // Step 3: Install git hooks (unless --no-hooks)
    if (!skipHooks) {
      const gitDir = path.join(workspacePath, '.git');
      if (fs.existsSync(gitDir)) {
        installGitHooks(workspacePath);
        log('  ✓ Installed git hooks (pre-commit, commit-msg)', colors.green);
      } else {
        log('  ⚠ Git not initialized - skipping hooks', colors.yellow);
      }
    }
    
    // Step 4: Setup Taskmaster integration (if --taskmaster flag)
    if (enableTaskmaster) {
      setupTaskmaster(workspacePath);
      log('  ✓ Created .taskmaster/config.json (uses env vars)', colors.green);
      log('  ✓ Created .mcp.json (uses env vars)', colors.green);
      log('  ✓ Enabled Taskmaster in deca.config.json', colors.green);
    }
    
    console.log('');
    logSuccess('DECA initialized successfully!');
    
    console.log('');
    log('📋 What was created:', colors.bright);
    log('  • Analysis tools — dependency-cruiser, madge, knip, ts-prune', colors.dim);
    log('  • DECA_BASELINE.json — signed snapshot of your codebase', colors.dim);
    log('  • CONTEXT.yaml files — module manifests (accurate via tools)', colors.dim);
    if (!skipCI) {
      log('  • .github/workflows/deca.yml — CI verification', colors.dim);
    }
    if (!skipHooks && fs.existsSync(path.join(workspacePath, '.git'))) {
      log('  • Git hooks — auto-verify on commit', colors.dim);
    }
    if (enableTaskmaster) {
      log('  • .taskmaster/config.json — Taskmaster configuration', colors.dim);
      log('  • .mcp.json — MCP server configuration', colors.dim);
    }
    
    // Show env var instructions if Taskmaster enabled
    if (enableTaskmaster) {
      console.log('');
      log('⚠️  Set these environment variables for Taskmaster:', colors.yellow);
      log('  export ANTHROPIC_API_KEY="your-anthropic-key"', colors.cyan);
      log('  export OPENAI_API_KEY="your-openai-key"', colors.cyan);
      console.log('');
      log('  Add to ~/.zshrc or ~/.bashrc for persistence.', colors.dim);
    }
    
    console.log('');
    log('📋 Next steps:', colors.bright);
    log('  1. git add -A && git commit -m "Initialize DECA"', colors.cyan);
    log('  2. git push', colors.cyan);
    log('  3. CI will verify on every PR! ✨', colors.dim);
    
    if (!enableTaskmaster) {
      console.log('');
      log('💡 Enable Taskmaster later with: deca init --taskmaster', colors.dim);
    }
    
  } catch (err: any) {
    logError(`Initialization failed: ${err.message}`);
    process.exit(1);
  }
}

// Helper to generate CI workflow (used by both runInit and runCI)
function generateCIWorkflow(workspacePath: string): void {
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
        run: npm install -g deca-cli
      
      - name: DECA Status
        run: deca status
      
      - name: DECA Reconcile (Strict)
        id: reconcile
        run: deca reconcile --strict
      
      - name: Summary (Success)
        if: always() && steps.reconcile.outcome == 'success'
        run: |
          echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "✅ All claims verified successfully" >> $GITHUB_STEP_SUMMARY

      - name: Summary (Failure)
        if: always() && steps.reconcile.outcome != 'success'
        run: |
          echo "## DECA Verification Results" >> $GITHUB_STEP_SUMMARY
          echo "" >> $GITHUB_STEP_SUMMARY
          echo "❌ Verification failed - see logs above" >> $GITHUB_STEP_SUMMARY
`;

  fs.writeFileSync(workflowPath, workflowContent);
}

async function runInstall(workspacePath: string): Promise<void> {
  log('\nRegenerating DECA baseline...', colors.cyan);
  
  try {
    await engine.install(workspacePath);
    logSuccess('Baseline regenerated successfully!');
  } catch (err: any) {
    logError(`Install failed: ${err.message}`);
    process.exit(1);
  }
}

async function runUpdate(workspacePath: string): Promise<void> {
  log('\nUpdating DECA baseline (incremental)...', colors.cyan);
  
  try {
    const result = await engine.update(workspacePath);
    
    if (result.added.length === 0 && result.removed.length === 0 && result.modified.length === 0) {
      log('  No changes detected — baseline is up to date', colors.green);
      return;
    }
    
    console.log('');
    log('📊 Changes detected:', colors.bright);
    
    if (result.added.length > 0) {
      log(`  ${colors.green}+ Added:${colors.reset} ${result.added.length} file(s)`, colors.reset);
      for (const file of result.added.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.added.length > 5) {
        log(`    ... and ${result.added.length - 5} more`, colors.dim);
      }
    }
    
    if (result.removed.length > 0) {
      log(`  ${colors.red}- Removed:${colors.reset} ${result.removed.length} file(s)`, colors.reset);
      for (const file of result.removed.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.removed.length > 5) {
        log(`    ... and ${result.removed.length - 5} more`, colors.dim);
      }
    }
    
    if (result.modified.length > 0) {
      log(`  ${colors.yellow}~ Modified:${colors.reset} ${result.modified.length} file(s)`, colors.reset);
      for (const file of result.modified.slice(0, 5)) {
        log(`    ${file}`, colors.dim);
      }
      if (result.modified.length > 5) {
        log(`    ... and ${result.modified.length - 5} more`, colors.dim);
      }
    }
    
    log(`  ${colors.dim}○ Unchanged:${colors.reset} ${result.unchanged} file(s)`, colors.reset);
    
    console.log('');
    logSuccess('Baseline updated successfully!');
    
  } catch (err: any) {
    logError(`Update failed: ${err.message}`);
    
    if (err.message.includes('No baseline found')) {
      log('Run "deca init" to create a baseline first.', colors.dim);
    }
    process.exit(1);
  }
}

async function runUninstall(workspacePath: string): Promise<void> {
  log('\nUninstalling DECA...', colors.cyan);
  
  // DECA files to remove
  const decaFiles = [
    'DECA_BASELINE.json',
    '.deca_baseline.sha256',
    '.deca_audit.log',
    '.deca_audit.json',
    '.deca_session.json',
    '.deca_sessions.log',
    'deca.config.json',
    'DECA_SESSION_PROMPT.md',
  ];
  
  let removedCount = 0;
  
  // Remove DECA files from root
  for (const file of decaFiles) {
    const filePath = path.join(workspacePath, file);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      log(`  Removed: ${file}`, colors.dim);
      removedCount++;
    }
  }
  
  // Find and remove CONTEXT.yaml files
  function findContextFiles(dir: string): string[] {
    const results: string[] = [];
    try {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        const fullPath = path.join(dir, item.name);
        if (item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules') {
          results.push(...findContextFiles(fullPath));
        } else if (item.name === 'CONTEXT.yaml') {
          results.push(fullPath);
        }
      }
    } catch (error) {
      logDebug(`Permission error scanning directory: ${dir}`, {
        error: error instanceof Error ? error.message : String(error)
      });
    }
    return results;
  }
  
  const contextFiles = findContextFiles(workspacePath);
  for (const file of contextFiles) {
    fs.unlinkSync(file);
    log(`  Removed: ${path.relative(workspacePath, file)}`, colors.dim);
    removedCount++;
  }
  
  if (removedCount === 0) {
    logWarning('No DECA files found to remove');
  } else {
    logSuccess(`DECA uninstalled (${removedCount} files removed)`);
  }
  
  console.log('');
  log('📋 DECA has been removed from this project.', colors.dim);
  log('   Run "deca init" to reinstall.', colors.dim);
}

async function runReconcile(workspacePath: string, strict: boolean): Promise<void> {
  log('\nReconciling...', colors.cyan);
  
  try {
    // Pass strict mode as an option instead of modifying config file
    const options = strict ? { securityLevel: 'strict' as const } : undefined;
    
    const result = await engine.reconcile(workspacePath, options);
    
    console.log('');
    
    if (result.passed) {
      logSuccess('RECONCILIATION PASSED');
      log(`\n  Modules verified: ${result.mismatches.length === 0 ? 'All' : 'Some'}`, colors.dim);
    } else {
      logError('RECONCILIATION FAILED');
      
      console.log('\nMismatches found:');
      for (const mismatch of result.mismatches) {
        log(`  • ${mismatch.file}: ${mismatch.type}`, colors.red);
        log(`    ${mismatch.details}`, colors.dim);
      }
    }
    
    if (result.warnings && result.warnings.length > 0) {
      console.log('\nWarnings:');
      for (const warning of result.warnings) {
        logWarning(`  ${warning}`);
      }
    }
    
    if (!result.passed) {
      process.exit(1);
    }
  } catch (err: any) {
    logError(`Reconcile failed: ${err.message}`);
    process.exit(1);
  }
}

async function runStatus(workspacePath: string): Promise<void> {
  try {
    const status = await engine.getStatus(workspacePath);
    
    printBanner();
    
    log('Project Status:', colors.bright);
    console.log('');
    
    if (status.installed) {
      logSuccess(`DECA installed`);
    } else {
      logWarning(`DECA not installed (run "deca init")`);
      return;
    }
    
    if (status.hasBaseline) {
      logSuccess(`Baseline exists`);
    } else {
      logWarning(`No baseline (run "deca install")`);
    }
    
    if (status.hasSession) {
      logInfo(`Active session: ${status.sessionId}`);
    } else {
      log(`  No active session`, colors.dim);
    }
    
    console.log('');
    log(`  Modules: ${status.moduleCount}`, colors.dim);
    log(`  Manifests: ${status.manifestCount}`, colors.dim);
    log(`  Issues: ${status.issueCount}`, colors.dim);
    
    // Show session history
    const historyPath = path.join(workspacePath, '.deca_sessions.log');
    if (fs.existsSync(historyPath)) {
      const history = fs.readFileSync(historyPath, 'utf-8').trim().split('\n');
      const recent = history.slice(-5);
      
      console.log('');
      log('Recent sessions:', colors.bright);
      for (const entry of recent) {
        log(`  ${entry}`, colors.dim);
      }
    }
  } catch (err: any) {
    logError(`Status check failed: ${err.message}`);
    process.exit(1);
  }
}

async function runStart(workspacePath: string, description?: string, sandbox: boolean = false): Promise<void> {
  log('\nStarting DECA session...', colors.cyan);
  
  try {
    // Auto-close existing session if one is active
    const sessionPath = path.join(workspacePath, '.deca_session.json');
    if (fs.existsSync(sessionPath)) {
      log('  Closing previous session...', colors.dim);
      try {
        await engine.endSession(workspacePath);
        log('  Previous session closed.', colors.dim);
      } catch {
        // Session file exists but may be stale, remove it
        fs.unlinkSync(sessionPath);
      }
    }
    
    // Run reconcile first to check current state
    log('  Checking current state...', colors.dim);
    const reconcileResult = await engine.reconcile(workspacePath);
    if (!reconcileResult.passed) {
      logWarning('Reconcile found issues (see above). Proceeding anyway...');
    }
    
    let session;
    
    if (sandbox) {
      const config = engine.loadConfig(workspacePath);
      if (!config.sandbox?.enabled) {
        // Enable sandbox temporarily
        const configPath = path.join(workspacePath, 'deca.config.json');
        let existingConfig: Record<string, unknown> = {};
        if (fs.existsSync(configPath)) {
          try {
            existingConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
          } catch (e) {
            logWarning(`Invalid deca.config.json, creating new one`);
          }
        }
        existingConfig.sandbox = { enabled: true, method: 'worktree', autoCleanup: true };
        fs.writeFileSync(configPath, JSON.stringify(existingConfig, null, 2));
      }
      
      session = await engine.startSessionWithSandbox(workspacePath, true);
      logSuccess(`Sandbox session started: ${session.id}`);
      logInfo(`Sandbox path: ${session.sandbox?.path}`);
      log('\n  Work in .deca_sandbox/ directory', colors.dim);
      log('  Run "deca review" when done', colors.dim);
    } else {
      session = await engine.startSession(workspacePath, description);
      logSuccess(`Session started: ${session.id}`);
    }
    
    console.log('');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', colors.cyan);
    log(`  Session ID: ${session.id}`, colors.bright);
    if (description) {
      log(`  Goal: ${description}`, colors.dim);
    }
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', colors.cyan);
    
    // Show pending tasks if Taskmaster is enabled
    if (isTaskmasterEnabled(workspacePath)) {
      console.log('');
      showPendingTasks(workspacePath);
    }
    
    // Show AI prompt
    console.log('');
    log('📋 Copy this to your AI agent:', colors.bright);
    console.log('');
    log('  DECA session active. Before changes:', colors.reset);
    log('  1. Read CONTEXT.yaml in affected directories', colors.dim);
    log('  2. Update dependencies/exports when adding imports', colors.dim);
    log(`  Session: ${session.id}`, colors.dim);
    
  } catch (err: any) {
    logError(`Session start failed: ${err.message}`);
    process.exit(1);
  }
}

async function runEnd(workspacePath: string): Promise<void> {
  log('\nEnding DECA session...', colors.cyan);
  
  try {
    // First reconcile
    const reconcileResult = await engine.reconcile(workspacePath);
    
    if (!reconcileResult.passed) {
      logError('Cannot end session - reconciliation failed!');
      log('\nFix these issues first:', colors.yellow);
      for (const mismatch of reconcileResult.mismatches) {
        log(`  • ${mismatch.file}: ${mismatch.type}`, colors.red);
      }
      process.exit(1);
    }
    
    const result = await engine.endSession(workspacePath);
    
    logSuccess(`Session ended: ${result.session.id}`);
    
    console.log('');
    log('Changes:', colors.bright);
    log(`  Files modified: ${result.changes.files}`, colors.dim);
    log(`  Manifests updated: ${result.changes.manifests}`, colors.dim);
    
    if (result.violations && result.violations.length > 0) {
      logWarning('\nViolations detected during session:');
      for (const v of result.violations) {
        log(`  • ${v}`, colors.yellow);
      }
    }
    
    log('\n📋 Commit suggestion:', colors.bright);
    log(`  git commit -m "feat: [description] — DECA verified (session: ${result.session.id})"`, colors.cyan);
  } catch (err: any) {
    logError(`Session end failed: ${err.message}`);
    process.exit(1);
  }
}

async function runSandboxReview(workspacePath: string): Promise<void> {
  log('\nReviewing sandbox changes...', colors.cyan);
  
  try {
    const review = await engine.reviewSandbox(workspacePath);
    
    if (review.changedFiles.length === 0) {
      logInfo('No changes detected in sandbox');
      return;
    }
    
    log('\nChanged files:', colors.bright);
    for (const file of review.changedFiles) {
      log(`  • ${file}`, colors.yellow);
    }
    
    if (review.diff) {
      console.log('\n--- Diff ---');
      console.log(review.diff);
      console.log('--- End Diff ---');
    }
    
    log('\n📋 Next steps:', colors.bright);
    log('  • Run "deca sandbox merge" to apply changes');
    log('  • Run "deca sandbox discard" to throw away changes');
  } catch (err: any) {
    logError(`Sandbox review failed: ${err.message}`);
    process.exit(1);
  }
}

async function runSandboxMerge(workspacePath: string): Promise<void> {
  log('\nMerging sandbox changes...', colors.cyan);
  
  try {
    const result = await engine.mergeSandbox(workspacePath);
    
    logSuccess(`Merged ${result.mergedFiles.length} files`);
    
    if (result.mergedFiles.length > 0) {
      log('\nMerged files:', colors.dim);
      for (const file of result.mergedFiles) {
        log(`  • ${file}`, colors.green);
      }
    }
  } catch (err: any) {
    logError(`Sandbox merge failed: ${err.message}`);
    process.exit(1);
  }
}

async function runSandboxDiscard(workspacePath: string): Promise<void> {
  log('\nDiscarding sandbox...', colors.cyan);
  
  try {
    await engine.discardSandbox(workspacePath);
    logSuccess('Sandbox discarded (no changes applied)');
  } catch (err: any) {
    logError(`Sandbox discard failed: ${err.message}`);
    process.exit(1);
  }
}

// ==========================================================================
// NEW PROJECT COMMAND
// ==========================================================================

async function runNew(projectName: string, template?: string): Promise<void> {
  log(`\nCreating new project: ${projectName}`, colors.cyan);
  
  const projectPath = path.join(process.cwd(), projectName);
  
  // Check if directory exists
  if (fs.existsSync(projectPath)) {
    logError(`Directory "${projectName}" already exists`);
    process.exit(1);
  }
  
  try {
    // Create directory
    fs.mkdirSync(projectPath, { recursive: true });
    log(`  Created directory: ${projectName}`, colors.dim);
    
    // Initialize based on template (secure: uses spawnSync to prevent command injection)
    if (template === 'react') {
      log('  Initializing React project...', colors.dim);
      const result = spawnSync('npx', ['create-react-app', projectName, '--template', 'typescript'], { 
        cwd: process.cwd(), 
        stdio: 'inherit',
        shell: false 
      });
      if (result.status !== 0) {
        throw new Error('create-react-app failed');
      }
    } else if (template === 'next') {
      log('  Initializing Next.js project...', colors.dim);
      const result = spawnSync('npx', ['create-next-app', projectName, '--typescript', '--tailwind', '--app'], { 
        cwd: process.cwd(), 
        stdio: 'inherit',
        shell: false 
      });
      if (result.status !== 0) {
        throw new Error('create-next-app failed');
      }
    } else if (template === 'express') {
      log('  Initializing Express project with security best practices...', colors.dim);
      spawnSync('npm', ['init', '-y'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('npm', ['install', 'express', 'helmet', 'cors', 'express-rate-limit', 'typescript', 'ts-node', '@types/node', '@types/express', '@types/cors'], { 
        cwd: projectPath, 
        stdio: 'pipe' 
      });
      
      // Create Express structure with security middleware
      fs.mkdirSync(path.join(projectPath, 'src'), { recursive: true });
      fs.writeFileSync(path.join(projectPath, 'src/index.ts'), `import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet()); // Sets security headers (CSP, X-Frame-Options, etc.)
app.disable('x-powered-by'); // Hide server info

// CORS configuration - customize for your allowed origins
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'];
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Body parsing
app.use(express.json());

// Routes
app.get('/', (req, res) => {
  res.json({ message: 'Hello from Express!' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});
`);
      fs.writeFileSync(path.join(projectPath, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
          target: "ES2020",
          module: "commonjs",
          outDir: "./dist",
          rootDir: "./src",
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true
        }
      }, null, 2));
      
      // Create .env.example for documentation
      fs.writeFileSync(path.join(projectPath, '.env.example'), `# Server Configuration
PORT=3000

# CORS - comma-separated list of allowed origins
ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com
`);
    } else {
      // Default: simple Node.js project
      log('  Initializing Node.js project...', colors.dim);
      spawnSync('npm', ['init', '-y'], { cwd: projectPath, stdio: 'pipe' });
      fs.mkdirSync(path.join(projectPath, 'src'), { recursive: true });
      fs.writeFileSync(path.join(projectPath, 'src/index.ts'), `console.log('Hello, DECA!');\n`);
    }
    
    // Initialize git (secure: uses spawnSync to prevent command injection)
    log('  Initializing git...', colors.dim);
    try {
      spawnSync('git', ['init'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['config', 'user.email', 'deca@local'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['config', 'user.name', 'DECA'], { cwd: projectPath, stdio: 'pipe' });
    } catch {
      logWarning('  Git initialization skipped');
    }
    
    // Initialize DECA
    log('  Initializing DECA...', colors.dim);
    try {
      const engine = new DecaEngine();
      await engine.install(projectPath);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logWarning(`  DECA initialization skipped: ${message}`);
    }
    
    // Initial commit (secure: uses spawnSync to prevent command injection)
    log('  Creating initial commit...', colors.dim);
    try {
      spawnSync('git', ['add', '-A'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['commit', '-m', 'Initial commit with DECA verification'], { cwd: projectPath, stdio: 'pipe' });
    } catch {
      logWarning('  Initial commit skipped');
    }
    
    logSuccess(`Project "${projectName}" created successfully!`);
    
    console.log('');
    log('📋 Next steps:', colors.bright);
    log(`  cd ${projectName}`, colors.cyan);
    log('  deca start --description "First coding session"', colors.cyan);
    log('  # ... write code ...', colors.dim);
    log('  deca reconcile', colors.cyan);
    log('  deca end', colors.cyan);
    
  } catch (err: any) {
    logError(`Project creation failed: ${err.message}`);
    // Cleanup on failure
    if (fs.existsSync(projectPath)) {
      fs.rmSync(projectPath, { recursive: true, force: true });
    }
    process.exit(1);
  }
}

// ==========================================================================
// GIT HOOKS COMMAND
// ==========================================================================

function installGitHooks(workspacePath: string): void {
  const gitDir = path.join(workspacePath, '.git');
  const hooksDir = path.join(gitDir, 'hooks');
  
  if (!fs.existsSync(gitDir)) {
    logWarning('Not a git repository. Run "git init" first.');
    return;
  }
  
  // Ensure hooks directory exists
  fs.mkdirSync(hooksDir, { recursive: true });
  
  // Pre-commit hook
  const preCommitPath = path.join(hooksDir, 'pre-commit');
  const preCommitContent = `#!/bin/sh
# DECA Pre-commit Hook
# Verifies that all claims match reality before allowing commit

echo "🔍 DECA: Verifying claims..."

# Run DECA reconcile
if command -v deca &> /dev/null; then
  deca reconcile
else
  npx deca-cli reconcile
fi

# Check exit code
if [ $? -ne 0 ]; then
  echo ""
  echo "❌ DECA: Reconciliation failed!"
  echo "   Fix the mismatches above before committing."
  echo ""
  echo "   To skip this check (not recommended):"
  echo "   git commit --no-verify"
  echo ""
  exit 1
fi

echo "✅ DECA: All claims verified!"
`;

  fs.writeFileSync(preCommitPath, preCommitContent);
  fs.chmodSync(preCommitPath, '755');
  
  // Commit-msg hook (adds session ID)
  const commitMsgPath = path.join(hooksDir, 'commit-msg');
  const commitMsgContent = `#!/bin/sh
# DECA Commit-msg Hook
# Adds session ID to commit message if session is active

SESSION_FILE=".deca_session.json"

if [ -f "$SESSION_FILE" ]; then
  SESSION_ID=$(grep -o '"id": *"[^"]*"' "$SESSION_FILE" | head -1 | cut -d'"' -f4)
  
  if [ -n "$SESSION_ID" ]; then
    # Check if commit message already has session ID
    if ! grep -q "session:" "$1"; then
      # Append session ID to commit message
      echo "" >> "$1"
      echo "DECA session: $SESSION_ID" >> "$1"
    fi
  fi
fi
`;

  fs.writeFileSync(commitMsgPath, commitMsgContent);
  fs.chmodSync(commitMsgPath, '755');
}

async function runHooks(workspacePath: string): Promise<void> {
  log('\nInstalling DECA git hooks...', colors.cyan);
  
  const gitDir = path.join(workspacePath, '.git');
  
  if (!fs.existsSync(gitDir)) {
    logError('Not a git repository. Run "git init" first.');
    process.exit(1);
  }
  
  installGitHooks(workspacePath);
  
  logSuccess('Git hooks installed successfully!');
  log('  Pre-commit: Runs deca reconcile before each commit', colors.dim);
  log('  Commit-msg: Appends DECA session ID to commit messages', colors.dim);
}

// ANALYSIS TOOLS
// ==========================================================================

async function runToolsCheck(workspacePath: string, install: boolean): Promise<void> {
  log('\nChecking analysis tools...', colors.cyan);
  
  const engine = new DecaEngine();
  const { installed, missing, recommendation } = engine.getToolStatus(workspacePath);
  
  console.log('');
  log('📦 Tool Status:', colors.bright);
  
  if (installed.length > 0) {
    log(`  ${colors.green}✓ Installed:${colors.reset} ${installed.join(', ')}`);
  }
  
  if (missing.length > 0) {
    log(`  ${colors.yellow}○ Missing:${colors.reset} ${missing.join(', ')}`);
    
    const packageMap: Record<string, string> = {
      'depcruise': 'dependency-cruiser',
      'madge': 'madge',
      'knip': 'knip',
      'ts-prune': 'ts-prune'
    };
    
    if (install) {
      console.log('');
      log('Installing missing tools...', colors.cyan);
      
      const packagesToInstall = missing.map(t => packageMap[t] || t);
      try {
        // Use spawnSync with array arguments to prevent command injection
        const result = spawnSync('npm', ['install', '-D', ...packagesToInstall], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false 
        });
        if (result.status === 0) {
          logSuccess('Tools installed successfully!');
        } else {
          throw new Error('npm install failed');
        }
      } catch {
        logError('Failed to install some tools');
      }
    } else {
      console.log('');
      log('📋 To install missing tools:', colors.bright);
      const packagesToInstall = missing.map(t => packageMap[t] || t);
      log(`  npm install -D ${packagesToInstall.join(' ')}`, colors.cyan);
      log('  or run: deca tools --install', colors.dim);
    }
  } else {
    console.log('');
    logSuccess('All analysis tools are installed!');
  }
  
  console.log('');
  log('📋 What these tools provide:', colors.bright);
  log('  • dependency-cruiser: Import rules, architectural violations', colors.dim);
  log('  • madge: Circular dependencies, orphan detection', colors.dim);
  log('  • knip: Unused files, exports, dependencies', colors.dim);
  log('  • ts-prune: Unused TypeScript exports', colors.dim);
}

async function runFullAnalysis(workspacePath: string): Promise<void> {
  log('\nRunning full analysis with available tools...', colors.cyan);
  
  const engine = new DecaEngine();
  const { installed, missing } = engine.getToolStatus(workspacePath);
  
  if (missing.length > 0) {
    logWarning(`Some tools not installed: ${missing.join(', ')}`);
    log('Run "deca tools --install" for complete analysis', colors.dim);
  }
  
  try {
    const { modules, toolResults, toolsUsed } = await engine.scanModulesWithTools(workspacePath);
    
    console.log('');
    log('📊 Analysis Results:', colors.bright);
    log(`  Tools used: ${toolsUsed.length > 0 ? toolsUsed.join(', ') : 'built-in only'}`, colors.dim);
    log(`  Modules scanned: ${modules.length}`, colors.dim);
    
    // Show orphans
    if (toolResults.orphans.length > 0) {
      console.log('');
      log('🔍 Orphaned Files (not imported by anything):', colors.yellow);
      for (const orphan of toolResults.orphans.slice(0, 10)) {
        log(`  • ${orphan}`, colors.dim);
      }
      if (toolResults.orphans.length > 10) {
        log(`  ... and ${toolResults.orphans.length - 10} more`, colors.dim);
      }
    }
    
    // Show circular dependencies
    if (toolResults.circular.length > 0) {
      console.log('');
      log('🔄 Circular Dependencies:', colors.red);
      for (const cycle of toolResults.circular.slice(0, 5)) {
        log(`  ${cycle.join(' → ')} → ${cycle[0]}`, colors.dim);
      }
      if (toolResults.circular.length > 5) {
        log(`  ... and ${toolResults.circular.length - 5} more cycles`, colors.dim);
      }
    }
    
    // Show unused exports
    if (toolResults.unusedExports.size > 0) {
      console.log('');
      log('📤 Unused Exports:', colors.yellow);
      let count = 0;
      for (const [file, exports] of toolResults.unusedExports) {
        if (count >= 5) break;
        log(`  ${file}: ${exports.join(', ')}`, colors.dim);
        count++;
      }
      if (toolResults.unusedExports.size > 5) {
        log(`  ... and ${toolResults.unusedExports.size - 5} more files with unused exports`, colors.dim);
      }
    }
    
    // Show violations
    if (toolResults.violations.length > 0) {
      console.log('');
      log('⚠️  Rule Violations:', colors.red);
      for (const v of toolResults.violations.slice(0, 5)) {
        log(`  ${v.rule}: ${v.from} → ${v.to}`, colors.dim);
      }
      if (toolResults.violations.length > 5) {
        log(`  ... and ${toolResults.violations.length - 5} more violations`, colors.dim);
      }
    }
    
    // Summary
    console.log('');
    const issues = toolResults.orphans.length + toolResults.circular.length + 
                   toolResults.violations.length;
    if (issues === 0 && toolResults.unusedExports.size === 0) {
      logSuccess('No issues found! 🎉');
    } else {
      log(`Found ${issues} issues and ${toolResults.unusedExports.size} files with unused exports`, colors.yellow);
    }
    
  } catch (err: any) {
    logError(`Analysis failed: ${err.message}`);
    process.exit(1);
  }
}

// ==========================================================================
// PROJECT ROOT DETECTION
// ==========================================================================

/**
 * Find the project root by walking up the directory tree.
 * Looks for .git, package.json, or deca.config.json
 */
function findProjectRoot(startDir: string): string {
  let currentDir = startDir;
  
  // Walk up the directory tree
  while (currentDir !== path.dirname(currentDir)) {
    // Check for project root indicators (in priority order)
    const indicators = [
      'DECA_BASELINE.json',  // Already a DECA project
      '.git',                // Git repository root
      'package.json',        // Node.js project root
      'deca.config.json',    // DECA config file
    ];
    
    for (const indicator of indicators) {
      const indicatorPath = path.join(currentDir, indicator);
      if (fs.existsSync(indicatorPath)) {
        return currentDir;
      }
    }
    
    // Move up one directory
    currentDir = path.dirname(currentDir);
  }
  
  // No project root found, return original directory
  return startDir;
}

// ==========================================================================
// CI COMMAND
// ==========================================================================

async function runCI(workspacePath: string): Promise<void> {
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

// ==========================================================================
// AUDIT COMMAND (Isolated from core DECA)
// ==========================================================================

async function runAudit(
  workspacePath: string,
  options: {
    rules?: string[];
    output?: string;
    format?: 'markdown' | 'json' | 'console';
    category?: string;
    failOn?: string;
    cleanup?: boolean;
    noSave?: boolean;
  }
): Promise<void> {
  // Handle cleanup command
  if (options.cleanup) {
    const { cleanupOldAudits, AUDIT_DIR, MAX_AUDIT_REPORTS } = await import('./audit/AuditReport');
    const deleted = cleanupOldAudits(workspacePath);
    if (deleted > 0) {
      logSuccess(`Cleaned up ${deleted} old audit report(s)`);
    } else {
      logInfo(`No old reports to clean (keeping last ${MAX_AUDIT_REPORTS} in ${AUDIT_DIR}/)`);
    }
    return;
  }

  log('\nRunning DECA Security & Quality Audit...', colors.cyan);
  log('(This is isolated from core DECA verification)', colors.dim);
  console.log('');
  
  try {
    const audit = new DecaAudit(workspacePath);
    
    // Parse options
    const auditOptions: Parameters<typeof audit.run>[0] = {};
    
    if (options.rules && options.rules.length > 0) {
      auditOptions.rules = options.rules;
    }
    
    if (options.category) {
      auditOptions.categories = [options.category as any];
    }
    
    if (options.failOn) {
      auditOptions.failOn = options.failOn as any;
    }
    
    // Run audit
    const report = await audit.run(auditOptions);
    
    // Console output (always show summary)
    console.log(audit.formatReport(report, 'console'));
    
    // Save report unless --no-save specified
    if (!options.noSave) {
      const { generateReportFilename, saveReport, getAuditPath, cleanupOldAudits, AUDIT_DIR } = await import('./audit/AuditReport');
      
      if (options.output) {
        // Custom output path
        const ext = options.output.endsWith('.json') ? 'json' : 'markdown';
        const outputPath = path.resolve(workspacePath, options.output);
        saveReport(report, outputPath, ext as any);
        log(`📄 Report saved: ${outputPath}`, colors.green);
      } else if (report.findings.length > 0) {
        // Auto-save to .deca/audits/
        const saveFormat = options.format === 'json' ? 'json' : 'markdown';
        const filename = generateReportFilename(saveFormat);
        const outputPath = getAuditPath(workspacePath, filename);
        saveReport(report, outputPath, saveFormat);
        log(`📄 Report saved: ${AUDIT_DIR}/${filename}`, colors.green);
        
        // Auto-cleanup old reports
        const deleted = cleanupOldAudits(workspacePath);
        if (deleted > 0) {
          log(`🧹 Cleaned up ${deleted} old report(s)`, colors.dim);
        }
      }
    }
    
    // Exit code based on severity threshold
    const failOn = options.failOn || 'critical';
    if (!audit.passes(report, failOn as any)) {
      process.exit(1);
    }
    
  } catch (err: any) {
    logError(`Audit failed: ${err.message}`);
    process.exit(1);
  }
}

async function runAuditRules(): Promise<void> {
  log('\nAvailable Audit Rules:', colors.cyan);
  console.log('');
  
  const audit = new DecaAudit(process.cwd());
  const rules = audit.listRules();
  
  // Group by category
  const byCategory = new Map<string, typeof rules>();
  for (const rule of rules) {
    const cat = rule.category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(rule);
  }
  
  const severityColors: Record<string, string> = {
    critical: colors.red,
    warning: colors.yellow,
    info: colors.cyan,
  };
  
  for (const [category, catRules] of byCategory) {
    log(`📁 ${category.toUpperCase()}`, colors.bright);
    for (const rule of catRules) {
      const color = severityColors[rule.severity] || colors.reset;
      log(`  ${color}[${rule.severity.toUpperCase().padEnd(8)}]${colors.reset} ${rule.id}: ${rule.name}`);
    }
    console.log('');
  }
  
  log(`Total: ${rules.length} rules`, colors.dim);
}

// ==========================================================================
// DEV_LOG COMMANDS (v0.7.0 - Session Continuity)
// ==========================================================================

async function runLogShow(workspacePath: string, modulePath?: string, showAll: boolean = false): Promise<void> {
  const devLogManager = new DevLogManager(workspacePath);
  
  if (showAll) {
    log('\n📓 All Development Logs', colors.cyan);
    console.log('');
    
    const devLogs = devLogManager.findAll();
    
    if (devLogs.length === 0) {
      logWarning('No DEV_LOG.yaml files found');
      log('Run "deca log init <path>" to create one', colors.dim);
      return;
    }
    
    for (const logPath of devLogs) {
      const devLog = devLogManager.read(logPath);
      if (devLog) {
        const statusIcon = {
          stable: '✅',
          'in-progress': '🔄',
          'needs-review': '⚠️',
          deprecated: '📦'
        }[devLog.current_state.status];
        
        log(`${statusIcon} ${devLog.module.name}`, colors.bright);
        log(`   Path: ${devLog.module.path}`, colors.dim);
        log(`   Sessions: ${devLog.sessions.length}`, colors.dim);
        
        const lastSession = devLogManager.getLastSession(logPath);
        if (lastSession) {
          log(`   Last: ${lastSession.date} — ${lastSession.description}`, colors.dim);
        }
        console.log('');
      }
    }
    
    // Show modules missing DEV_LOG
    const missing = devLogManager.findMissingDevLogs();
    if (missing.length > 0) {
      log('📋 Modules without DEV_LOG:', colors.yellow);
      for (const m of missing.slice(0, 5)) {
        log(`   ${m}`, colors.dim);
      }
      if (missing.length > 5) {
        log(`   ... and ${missing.length - 5} more`, colors.dim);
      }
      log('\nRun "deca log init <path>" to create logs', colors.dim);
    }
    
  } else if (modulePath) {
    const devLog = devLogManager.read(modulePath);
    
    if (!devLog) {
      logWarning(`No DEV_LOG.yaml found at ${modulePath}`);
      log(`Run "deca log init ${modulePath}" to create one`, colors.dim);
      return;
    }
    
    console.log('');
    console.log(devLogManager.formatForDisplay(devLog));
    
  } else {
    // Try to find DEV_LOG in current directory or src/
    const possiblePaths = ['.', 'src', 'app', 'lib'];
    let found = false;
    
    for (const p of possiblePaths) {
      if (devLogManager.exists(p)) {
        const devLog = devLogManager.read(p);
        if (devLog) {
          console.log('');
          console.log(devLogManager.formatForDisplay(devLog));
          found = true;
          break;
        }
      }
    }
    
    if (!found) {
      logWarning('No DEV_LOG.yaml found');
      log('Usage: deca log show <path>', colors.dim);
      log('       deca log show --all', colors.dim);
    }
  }
}

async function runLogInit(workspacePath: string, modulePath: string, name?: string): Promise<void> {
  const devLogManager = new DevLogManager(workspacePath);
  
  if (devLogManager.exists(modulePath)) {
    logWarning(`DEV_LOG.yaml already exists at ${modulePath}`);
    return;
  }
  
  // Check if CONTEXT.yaml exists (recommended)
  const contextPath = path.join(workspacePath, modulePath, 'CONTEXT.yaml');
  if (!fs.existsSync(contextPath)) {
    logWarning(`No CONTEXT.yaml found at ${modulePath}`);
    log('DEV_LOG works best alongside CONTEXT.yaml', colors.dim);
  }
  
  const devLog = devLogManager.initialize(modulePath, name);
  
  logSuccess(`DEV_LOG.yaml created at ${modulePath}`);
  log(`Module: ${devLog.module.name}`, colors.dim);
}

async function runLogDecision(
  workspacePath: string, 
  decision: string, 
  rationale?: string,
  modulePath?: string
): Promise<void> {
  if (!rationale) {
    logError('Rationale is required: --rationale "reason"');
    process.exit(1);
  }
  
  const devLogManager = new DevLogManager(workspacePath);
  
  // Find module path
  const targetPath = modulePath || findModuleWithDevLog(workspacePath, devLogManager);
  
  if (!targetPath) {
    logError('No DEV_LOG.yaml found. Specify path or run "deca log init"');
    process.exit(1);
  }
  
  const decisionRecord = devLogManager.addDecision(targetPath, {
    decision,
    rationale
  });
  
  logSuccess(`Decision recorded in ${targetPath}`);
  log(`Date: ${decisionRecord.date}`, colors.dim);
  log(`Decision: ${decision}`, colors.dim);
  log(`Rationale: ${rationale}`, colors.dim);
}

async function runLogDebt(
  workspacePath: string,
  description: string,
  severity: 'low' | 'medium' | 'high' | 'critical' = 'medium',
  suggestedFix?: string,
  modulePath?: string
): Promise<void> {
  const devLogManager = new DevLogManager(workspacePath);
  
  // Find module path
  const targetPath = modulePath || findModuleWithDevLog(workspacePath, devLogManager);
  
  if (!targetPath) {
    logError('No DEV_LOG.yaml found. Specify path or run "deca log init"');
    process.exit(1);
  }
  
  const debt = devLogManager.addDebt(targetPath, {
    description,
    severity,
    suggested_fix: suggestedFix
  });
  
  logSuccess(`Tech debt added to ${targetPath}`);
  log(`ID: ${debt.id}`, colors.dim);
  log(`Severity: ${severity}`, colors.dim);
  log(`Description: ${description}`, colors.dim);
  if (suggestedFix) {
    log(`Suggested Fix: ${suggestedFix}`, colors.dim);
  }
}

function findModuleWithDevLog(workspacePath: string, devLogManager: DevLogManager): string | null {
  // Try common paths
  const possiblePaths = ['.', 'src', 'app', 'lib'];
  
  for (const p of possiblePaths) {
    if (devLogManager.exists(p)) {
      return p;
    }
  }
  
  // Try to find any DEV_LOG
  const allLogs = devLogManager.findAll();
  if (allLogs.length > 0) {
    return allLogs[0];
  }
  
  return null;
}

async function runLogCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  switch (subCommand) {
    case 'show': {
      const showAll = args.includes('--all');
      const pathArg = args.find(a => !a.startsWith('-'));
      await runLogShow(workspacePath, pathArg, showAll);
      break;
    }
    
    case 'init': {
      const pathArg = args[0];
      if (!pathArg) {
        logError('Usage: deca log init <path> [--name "Module Name"]');
        process.exit(1);
      }
      const nameIndex = args.indexOf('--name');
      const name = nameIndex !== -1 ? args[nameIndex + 1] : undefined;
      await runLogInit(workspacePath, pathArg, name);
      break;
    }
    
    case 'decision': {
      const decision = args.find(a => !a.startsWith('-'));
      if (!decision) {
        logError('Usage: deca log decision "Decision text" --rationale "Reason"');
        process.exit(1);
      }
      const rationaleIndex = args.indexOf('--rationale');
      const rationale = rationaleIndex !== -1 ? args[rationaleIndex + 1] : undefined;
      const pathIndex = args.indexOf('--path');
      const modulePath = pathIndex !== -1 ? args[pathIndex + 1] : undefined;
      await runLogDecision(workspacePath, decision, rationale, modulePath);
      break;
    }
    
    case 'debt': {
      const description = args.find(a => !a.startsWith('-'));
      if (!description) {
        logError('Usage: deca log debt "Description" --severity medium');
        process.exit(1);
      }
      const severityIndex = args.indexOf('--severity');
      const severityArg = severityIndex !== -1 ? args[severityIndex + 1] : 'medium';
      const severity = severityArg as 'low' | 'medium' | 'high' | 'critical';
      const fixIndex = args.indexOf('--fix');
      const suggestedFix = fixIndex !== -1 ? args[fixIndex + 1] : undefined;
      const pathIndex = args.indexOf('--path');
      const modulePath = pathIndex !== -1 ? args[pathIndex + 1] : undefined;
      await runLogDebt(workspacePath, description, severity, suggestedFix, modulePath);
      break;
    }
    
    case 'help':
    default:
      log('\n📓 DECA DEV_LOG Commands', colors.cyan);
      log('\nUsage:', colors.bright);
      log('  deca log show [path]         Show development log for a module', colors.reset);
      log('  deca log show --all          Show all development logs', colors.reset);
      log('  deca log init <path>         Initialize DEV_LOG for a module', colors.reset);
      log('  deca log decision "text"     Add an architecture decision', colors.reset);
      log('  deca log debt "text"         Add a tech debt item', colors.reset);
      log('\nOptions:', colors.bright);
      log('  --rationale "text"           Decision rationale (for decision)', colors.dim);
      log('  --severity low|medium|high   Debt severity (for debt)', colors.dim);
      log('  --fix "text"                 Suggested fix (for debt)', colors.dim);
      log('  --path <dir>                 Target module path', colors.dim);
      log('  --name "text"                Module name (for init)', colors.dim);
      log('\nExamples:', colors.bright);
      log('  deca log show src/features/auth', colors.dim);
      log('  deca log init src/api --name "API Module"', colors.dim);
      log('  deca log decision "Use JWT" --rationale "Stateless"', colors.dim);
      log('  deca log debt "Hardcoded URL" --severity high --fix "Use env var"', colors.dim);
      break;
  }
}

// ==========================================================================
// WORKFLOW & DATA LINEAGE COMMANDS (v0.7.0)
// ==========================================================================

async function runWorkflowCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  
  // Check if workflow script exists
  if (!fs.existsSync(scriptPath)) {
    logWarning('Workflow script not found at scripts/deca-workflow.ts');
    log('Install with: cp templates/deca-workflow.ts scripts/', colors.dim);
    return;
  }
  
  try {
    // Run the workflow script using spawn to handle paths with spaces
    const { spawnSync } = require('child_process');
    
    switch (subCommand) {
      case 'discover':
      case 'generate':
        log('\n🔍 Auto-discovering workflows from code...', colors.cyan);
        const discoverResult = spawnSync('npx', ['ts-node', scriptPath, 'discover'], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (discoverResult.status !== 0) {
          throw new Error('Workflow discovery failed');
        }
        break;
        
      case 'trace':
        if (!args[0]) {
          logError('Usage: deca workflow trace <file>');
          log('Example: deca workflow trace src/lib/pricing/calculate.ts', colors.dim);
          process.exit(1);
        }
        log(`\n🔗 Tracing upstream from: ${args[0]}`, colors.cyan);
        const traceResult = spawnSync('npx', ['ts-node', scriptPath, 'trace', args[0]], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (traceResult.status !== 0) {
          throw new Error('Trace failed');
        }
        break;
        
      case 'tables':
        log('\n📊 Listing detected tables...', colors.cyan);
        const tablesResult = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (tablesResult.status !== 0) {
          throw new Error('Tables listing failed');
        }
        break;
        
      case 'help':
        log('\n📖 DECA Workflow Discovery (v1.0 - AUTO-DISCOVERY)', colors.cyan);
        log('\nCommands:', colors.bright);
        log('  discover           Auto-discover workflows from code (scans for table queries)', colors.reset);
        log('  trace <file>       Trace a file to its entry point (page/api)', colors.reset);
        log('  tables             List all detected tables and their usage', colors.reset);
        log('  field-impact       Analyze impact of a table.column', colors.reset);
        log('\nDetection Methods:', colors.bright);
        log('  • Supabase: .from("table").select("col1, col2")', colors.dim);
        log('  • Prisma:   prisma.table.findMany({ select: { ... } })', colors.dim);
        log('  • SQL:      SELECT col1, col2 FROM table', colors.dim);
        log('  • madge:    Reverse dependency tracing to entry points', colors.dim);
        log('\nExamples:', colors.bright);
        log('  deca workflow discover', colors.dim);
        log('  deca workflow trace src/lib/pricing/calculate.ts', colors.dim);
        log('  deca workflow tables', colors.dim);
        log('  deca field-impact products.price', colors.dim);
        break;
        
      default:
        logError(`Unknown workflow command: ${subCommand}`);
        log('Available: discover, trace, tables, help', colors.dim);
        log('Run "deca workflow help" for details', colors.dim);
        process.exit(1);
    }
  } catch (err: any) {
    logError(`Workflow command failed: ${err.message}`);
    process.exit(1);
  }
}

async function runFieldImpact(workspacePath: string, fieldSpec: string): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  const { spawnSync } = require('child_process');
  
  try {
    log(`\n🔍 Analyzing impact of: ${fieldSpec}`, colors.cyan);
    const result = spawnSync('npx', ['ts-node', scriptPath, 'field-impact', fieldSpec], { 
      cwd: workspacePath, 
      stdio: 'inherit',
      shell: false
    });
    if (result.status !== 0) {
      throw new Error('Field impact analysis failed');
    }
  } catch (err: any) {
    logError(`Field impact analysis failed: ${err.message}`);
    process.exit(1);
  }
}

// ============================================================================
// IMPACT COMMAND (v0.7.0) - Database Field Impact Analysis
// ============================================================================

async function runImpact(workspacePath: string, args: string[]): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  const { spawnSync } = require('child_process');
  
  const reportMode = args.includes('--report');
  const formatJson = args.includes('--json');
  const fieldSpec = args.find(a => !a.startsWith('--'));
  
  log('\n╔════════════════════════════════════════════════════════════════╗', colors.cyan);
  log('║           DATABASE FIELD IMPACT ANALYSIS                       ║', colors.cyan);
  log('╚════════════════════════════════════════════════════════════════╝', colors.cyan);
  
  if (reportMode) {
    // Full database impact report
    log('\n📊 Generating full database impact report...', colors.bright);
    
    try {
      // First, get all tables
      const tablesResult = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
        cwd: workspacePath, 
        stdio: 'pipe',
        shell: false,
        encoding: 'utf-8'
      });
      
      if (tablesResult.status !== 0) {
        throw new Error('Could not scan for tables');
      }
      
      // Parse tables from output and run impact on each
      log('\n🔍 Scanning codebase for database queries...', colors.dim);
      
      const result = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
        cwd: workspacePath, 
        stdio: 'inherit',
        shell: false
      });
      
      log('\n💡 TIP: Run "deca impact <table.field>" for detailed field analysis', colors.dim);
      log('    Example: deca impact users.email\n', colors.dim);
      
    } catch (err: any) {
      logError(`Impact report failed: ${err.message}`);
      process.exit(1);
    }
    
  } else if (fieldSpec) {
    // Single field or table.* analysis
    const isWildcard = fieldSpec.endsWith('.*');
    
    if (isWildcard) {
      const tableName = fieldSpec.replace('.*', '');
      log(`\n🔍 Analyzing all fields in table: ${tableName}`, colors.bright);
      log('─'.repeat(60), colors.dim);
    } else if (!fieldSpec.includes('.')) {
      logError('Invalid format. Use: deca impact <table.field> or deca impact <table>.*');
      log('Examples:', colors.dim);
      log('  deca impact users.email', colors.dim);
      log('  deca impact products.*', colors.dim);
      log('  deca impact --report', colors.dim);
      process.exit(1);
    }
    
    try {
      const result = spawnSync('npx', ['ts-node', scriptPath, 'field-impact', fieldSpec], { 
        cwd: workspacePath, 
        stdio: 'inherit',
        shell: false
      });
      
      if (result.status !== 0) {
        throw new Error('Field impact analysis failed');
      }
      
      // Show migration advice
      log('\n' + '─'.repeat(60), colors.dim);
      log('💡 MIGRATION ADVICE:', colors.bright);
      log('   If renaming/removing this field:', colors.dim);
      log('   1. Update all READ locations first', colors.dim);
      log('   2. Update all WRITE locations', colors.dim);
      log('   3. Run migration', colors.dim);
      log('   4. Deploy\n', colors.dim);
      
    } catch (err: any) {
      logError(`Field impact analysis failed: ${err.message}`);
      process.exit(1);
    }
    
  } else {
    // No args - show help
    log('\n📖 Usage:', colors.bright);
    log('  deca impact <table.field>   Analyze a specific field', colors.reset);
    log('  deca impact <table>.*       Analyze all fields in a table', colors.reset);
    log('  deca impact --report        Full database impact report', colors.reset);
    log('\n📌 Examples:', colors.bright);
    log('  deca impact users.email', colors.dim);
    log('  deca impact orders.total_amount', colors.dim);
    log('  deca impact products.*', colors.dim);
    log('  deca impact --report\n', colors.dim);
    log('🎯 Use Cases:', colors.bright);
    log('  • Before schema migrations', colors.dim);
    log('  • GDPR/compliance audits', colors.dim);
    log('  • Debugging data corruption', colors.dim);
    log('  • Assessing refactoring risk\n', colors.dim);
  }
}

// Main entry point
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  // Check for explicit --cwd override
  const cwdIndex = args.indexOf('--cwd');
  let workspacePath: string;
  
  if (cwdIndex !== -1 && args[cwdIndex + 1]) {
    // Use explicit path
    workspacePath = path.resolve(args[cwdIndex + 1]);
    log(`Using explicit path: ${workspacePath}`, colors.dim);
  } else {
    // Auto-detect project root
    const cwd = process.cwd();
    workspacePath = findProjectRoot(cwd);
    
    if (workspacePath !== cwd) {
      log(`Found project root: ${workspacePath}`, colors.dim);
    }
  }
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  
  if (args.includes('--version') || args.includes('-v')) {
    const { DECA_VERSION } = require('./types');
    console.log(`DECA v${DECA_VERSION}`);
    return;
  }
  
  const command = args[0];
  const strict = args.includes('--strict');
  const skipCI = args.includes('--no-ci');
  const skipHooks = args.includes('--no-hooks');
  const descriptionIndex = args.indexOf('--description');
  const description = descriptionIndex !== -1 ? args[descriptionIndex + 1] : undefined;
  const templateIndex = args.indexOf('--template');
  const template = templateIndex !== -1 ? args[templateIndex + 1] : undefined;
  
  switch (command) {
    // Project setup
    case 'new': {
      const projectName = args[1];
      if (!projectName) {
        logError('Project name required: deca new <project-name>');
        process.exit(1);
      }
      await runNew(projectName, template);
      break;
    }
      
    case 'init': {
      const enableTaskmaster = args.includes('--taskmaster');
      await runInit(workspacePath, skipCI, skipHooks, enableTaskmaster);
      break;
    }
      
    case 'install':
      await runInstall(workspacePath);
      break;
    
    case 'update':
      await runUpdate(workspacePath);
      break;
      
    case 'uninstall':
      await runUninstall(workspacePath);
      break;
    
    // Verification
    case 'reconcile':
      await runReconcile(workspacePath, strict);
      break;
      
    case 'status':
      await runStatus(workspacePath);
      break;
    
    // Sessions (v0.6.0: sandbox is default for safety)
    case 'start': {
      // --direct bypasses sandbox (for quick trusted changes)
      const useSandbox = !args.includes('--direct');
      await runStart(workspacePath, description, useSandbox);
      break;
    }
      
    case 'end':
      await runEnd(workspacePath);
      break;
    
    case 'review':
      await runSandboxReview(workspacePath);
      break;
      
    case 'merge':
      await runSandboxMerge(workspacePath);
      break;
      
    case 'discard':
      await runSandboxDiscard(workspacePath);
      break;
    
    // Legacy sandbox command (deprecated, redirect to new commands)
    case 'sandbox': {
      const subCommand = args[1];
      log('Note: sandbox is now the default mode. Use "deca start" directly.', colors.dim);
      switch (subCommand) {
        case 'start':
          await runStart(workspacePath, description, true);
          break;
        case 'review':
          await runSandboxReview(workspacePath);
          break;
        case 'merge':
          await runSandboxMerge(workspacePath);
          break;
        case 'discard':
          await runSandboxDiscard(workspacePath);
          break;
        default:
          logError(`Unknown sandbox command: ${subCommand}`);
          log('Available: start, review, merge, discard', colors.dim);
          process.exit(1);
      }
      break;
    }
    
    // Automation
    case 'hooks':
      await runHooks(workspacePath);
      break;
      
    case 'ci':
      await runCI(workspacePath);
      break;
    
    // Analysis tools
    case 'tools':
      await runToolsCheck(workspacePath, args.includes('--install'));
      break;
      
    case 'analyze':
      await runFullAnalysis(workspacePath);
      break;
    
    // Security & Quality Audit (isolated from core DECA)
    case 'audit': {
      // Parse audit-specific options
      const auditSubCommand = args[1];
      
      if (auditSubCommand === 'rules' || auditSubCommand === '--list-rules') {
        await runAuditRules();
        break;
      }
      
      if (auditSubCommand === 'cleanup' || args.includes('--cleanup')) {
        await runAudit(workspacePath, { cleanup: true });
        break;
      }
      
      const outputIndex = args.indexOf('--output');
      const outputPath = outputIndex !== -1 ? args[outputIndex + 1] : undefined;
      
      const rulesIndex = args.indexOf('--rules');
      const rulesArg = rulesIndex !== -1 ? args[rulesIndex + 1] : undefined;
      const rules = rulesArg ? rulesArg.split(',') : undefined;
      
      const categoryIndex = args.indexOf('--category');
      const category = categoryIndex !== -1 ? args[categoryIndex + 1] : undefined;
      
      const failOnIndex = args.indexOf('--fail-on');
      const failOn = failOnIndex !== -1 ? args[failOnIndex + 1] : undefined;
      
      const format = args.includes('--json') ? 'json' as const : 
                     args.includes('--markdown') ? 'markdown' as const : 
                     'console' as const;
      
      const noSave = args.includes('--no-save');
      
      await runAudit(workspacePath, { rules, output: outputPath, format, category, failOn, noSave });
      break;
    }
    
    // Workflow & Data Lineage (v0.7.0)
    case 'workflow': {
      const subCommand = args[1] || 'generate';
      await runWorkflowCommand(workspacePath, subCommand, args.slice(2));
      break;
    }
    
    case 'field-impact': {
      const fieldSpec = args[1];
      if (!fieldSpec) {
        logError('Usage: deca field-impact <table.column>');
        log('Example: deca field-impact users.email', colors.dim);
        process.exit(1);
      }
      await runFieldImpact(workspacePath, fieldSpec);
      break;
    }
    
    // DATABASE IMPACT ANALYSIS (v0.7.0)
    case 'impact': {
      await runImpact(workspacePath, args.slice(1));
      break;
    }
    
    // DECA CHECKLIST (quick reference)
    case 'checklist': {
      const posterFlag = args.includes('--poster') || args.includes('-p');
      const textFlag = args.includes('--text') || args.includes('-t');
      
      if (posterFlag) {
        // Open the HTML poster in browser
        const posterPath = path.join(__dirname, '../../docs/DECA_CHECKLIST_POSTER.html');
        if (fs.existsSync(posterPath)) {
          const openCmd = process.platform === 'darwin' ? 'open' : 
                          process.platform === 'win32' ? 'start' : 'xdg-open';
          spawnSync(openCmd, [posterPath], { stdio: 'inherit' });
          logSuccess('Opened DECA Checklist Poster in browser');
          log('Print it (⌘P) and post near your screen!', colors.dim);
        } else {
          logError('Poster not found. Run from DECA project directory.');
        }
      } else if (textFlag) {
        // Print the text version
        const textPath = path.join(__dirname, '../../docs/DECA_CHECKLIST_PRINTABLE.txt');
        if (fs.existsSync(textPath)) {
          console.log(fs.readFileSync(textPath, 'utf-8'));
        } else {
          logError('Printable checklist not found.');
        }
      } else {
        printChecklist();
      }
      break;
    }
    
    // DEV_LOG Commands (v0.7.0)
    case 'log': {
      const subCommand = args[1] || 'help';
      await runLogCommand(workspacePath, subCommand, args.slice(2));
      break;
    }
      
    default:
      logError(`Unknown command: ${command}`);
      log('Run "deca --help" for usage', colors.dim);
      process.exit(1);
  }
}

main().catch(err => {
  logError(`Unexpected error: ${err.message}`);
  process.exit(1);
});
