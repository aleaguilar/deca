/**
 * CLI Help System
 * Banner, help text, and checklist display
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { colors, log, logSuccess, logError } from './utils';

export function printBanner(): void {
  console.log(`
${colors.cyan}╔════════════════════════════════════════════════════════════╗
║                                                              ║
║   ${colors.bright}DECA${colors.reset}${colors.cyan} - Double-Entry Coding Architecture               ║
║   ${colors.dim}Verified AI Development${colors.reset}${colors.cyan}                                 ║
║                                                              ║
╚════════════════════════════════════════════════════════════╝${colors.reset}
`);
}

export function printChecklist(): void {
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

export function printHelp(): void {
  printBanner();
  console.log(`
${colors.bright}USAGE:${colors.reset}
  deca <command> [options]

${colors.bright}PROJECT SETUP:${colors.reset}
  ${colors.cyan}new <name>${colors.reset}         Create new project with DECA
  ${colors.cyan}init${colors.reset}              Initialize DECA in current project
  ${colors.cyan}install${colors.reset}           Regenerate baseline and manifests (full)
  ${colors.cyan}baseline${colors.reset}          Update baseline incrementally (fast)
  ${colors.cyan}uninstall${colors.reset}         Remove DECA from project

${colors.bright}VERSION MANAGEMENT:${colors.reset}
  ${colors.cyan}update${colors.reset}            Update DECA CLI to latest version
  ${colors.cyan}update check${colors.reset}      Check for available updates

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
  ${colors.cyan}tools taskmaster${colors.reset}  Check Taskmaster integration status

${colors.bright}RECIPES (Compound Commands):${colors.reset}
  ${colors.cyan}recipe${colors.reset}            List available recipes
  ${colors.cyan}recipe <name>${colors.reset}     Run a recipe (morning, evening, full, ci, quick)
  ${colors.cyan}run <name>${colors.reset}        Alias for recipe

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
  ${colors.cyan}log fill${colors.reset}           Preview commits, decisions, and tech debt
  ${colors.cyan}log fill --auto${colors.reset}    Auto-fill sessions + decisions + debt

${colors.bright}TASK MANAGEMENT (Session-Aware):${colors.reset}
  ${colors.cyan}task add "title"${colors.reset}   Create task (auto-tagged with session ID)
  ${colors.cyan}task list${colors.reset}          List all tasks
  ${colors.cyan}task list --session${colors.reset} List tasks from current session only
  ${colors.cyan}task next${colors.reset}          Get next recommended task
  ${colors.cyan}task done <id>${colors.reset}     Mark task as done
  ${colors.cyan}task status <id> <s>${colors.reset} Set task status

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
  --taskmaster-self-config  Let Taskmaster manage its own config
  --session-tag     Enable session tagging for tasks (default: true)
  --no-session-tag  Disable session tagging for tasks
  --session         Filter by current session (for task list)
  --install         Install missing tools (for tools command)
  --continue-on-error  Continue recipe even if a step fails
  --rationale       Decision rationale (for log decision)
  --severity        Debt severity: low, medium, high, critical (for log debt)
  --since           Start date for log fill (ISO, "N days ago")
  --auto            Auto-confirm log fill (skip preview)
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

export function runChecklist(args: string[], dirname: string): void {
  const posterFlag = args.includes('--poster') || args.includes('-p');
  const textFlag = args.includes('--text') || args.includes('-t');
  
  if (posterFlag) {
    // Open the HTML poster in browser
    const posterPath = path.join(dirname, '../../docs/DECA_CHECKLIST_POSTER.html');
    if (fs.existsSync(posterPath)) {
      if (process.platform === 'darwin') {
        spawnSync('open', [posterPath], { stdio: 'inherit' });
      } else if (process.platform === 'win32') {
        // 'start' is a shell built-in on Windows, must run through cmd
        spawnSync('cmd', ['/c', 'start', '""', posterPath], { stdio: 'inherit' });
      } else {
        spawnSync('xdg-open', [posterPath], { stdio: 'inherit' });
      }
      logSuccess('Opened DECA Checklist Poster in browser');
      log('Print it (⌘P) and post near your screen!', colors.dim);
    } else {
      logError('Poster not found. Run from DECA project directory.');
    }
  } else if (textFlag) {
    // Print the text version
    const textPath = path.join(dirname, '../../docs/DECA_CHECKLIST_PRINTABLE.txt');
    if (fs.existsSync(textPath)) {
      console.log(fs.readFileSync(textPath, 'utf-8'));
    } else {
      logError('Printable checklist not found.');
    }
  } else {
    printChecklist();
  }
}

