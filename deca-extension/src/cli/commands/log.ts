/**
 * deca log - DEV_LOG management commands
 */

import * as fs from 'fs';
import * as path from 'path';
import { DevLogManager, DEVLOG_FILENAME } from '../../DevLog';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getCommitsSince, GitCommitInfo, isGitAvailable } from '../../utils/git';
import { getLastSession } from '../io/session-store';
import { DevLogSession, SessionCategory } from '../../types';

export async function runLogShow(workspacePath: string, modulePath?: string, showAll: boolean = false): Promise<void> {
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

export async function runLogInit(workspacePath: string, modulePath: string, name?: string): Promise<void> {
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

export async function runLogDecision(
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

export async function runLogDebt(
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

// ============================================================================
// LOG FILL - Auto-generate from git history (v0.8.0)
// ============================================================================

// Files that indicate significant/architectural changes (for decision records)
const SIGNIFICANT_FILE_PATTERNS = [
  /package\.json$/,
  /package-lock\.json$/,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
  /Dockerfile$/,
  /docker-compose\.yml$/,
  /\.github\//,
  /deca\.config\.json$/,
  /tsconfig\.json$/,
  /\.eslintrc/,
  /\.prettierrc/,
  /vite\.config/,
  /webpack\.config/,
  /next\.config/,
  /jest\.config/,
];

// Keywords in commit messages that suggest architectural decisions
const DECISION_KEYWORDS = [
  'refactor', 'breaking', 'migrate', 'architecture', 'decision',
  'redesign', 'restructure', 'overhaul', 'deprecate', 'replace',
];

/**
 * Check if a commit is significant (warrants a decision record)
 */
function isSignificantCommit(commit: GitCommitInfo): boolean {
  // Check commit message keywords
  const lowerSubject = commit.subject.toLowerCase();
  if (DECISION_KEYWORDS.some(kw => lowerSubject.includes(kw))) {
    return true;
  }
  
  // Check files for significant patterns
  for (const file of commit.files) {
    if (SIGNIFICANT_FILE_PATTERNS.some(pattern => pattern.test(file))) {
      return true;
    }
  }
  
  return false;
}

/**
 * TODO/FIXME item found in code
 */
interface TodoItem {
  file: string;
  line: number;
  type: 'TODO' | 'FIXME' | 'HACK' | 'XXX';
  text: string;
}

/**
 * Scan a file for TODO/FIXME comments
 */
function scanFileForTodos(workspacePath: string, filePath: string): TodoItem[] {
  const fullPath = path.join(workspacePath, filePath);
  
  if (!fs.existsSync(fullPath)) {
    return [];
  }
  
  try {
    const content = fs.readFileSync(fullPath, 'utf-8');
    const lines = content.split('\n');
    const items: TodoItem[] = [];
    
    // Pattern to match TODO, FIXME, HACK, XXX comments
    const pattern = /\b(TODO|FIXME|HACK|XXX)\b[:\s]*(.+?)(?:\*\/|-->|$)/gi;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let match;
      
      while ((match = pattern.exec(line)) !== null) {
        const type = match[1].toUpperCase() as 'TODO' | 'FIXME' | 'HACK' | 'XXX';
        const text = match[2].trim();
        
        // Skip empty or very short TODOs
        if (text.length < 3) continue;
        
        items.push({
          file: filePath,
          line: i + 1,
          type,
          text: text.slice(0, 100) // Limit length
        });
      }
      
      // Reset pattern for next line
      pattern.lastIndex = 0;
    }
    
    return items;
  } catch {
    return [];
  }
}

/**
 * Scan changed files for TODO/FIXME comments
 */
function scanFilesForTodos(workspacePath: string, files: string[]): TodoItem[] {
  const allItems: TodoItem[] = [];
  const seen = new Set<string>();
  
  for (const file of files) {
    // Only scan source files
    if (!/\.(ts|tsx|js|jsx|py|go|rs|java|c|cpp|h|hpp)$/.test(file)) {
      continue;
    }
    
    const items = scanFileForTodos(workspacePath, file);
    
    for (const item of items) {
      // De-duplicate by file + text
      const key = `${item.file}:${item.text}`;
      if (!seen.has(key)) {
        seen.add(key);
        allItems.push(item);
      }
    }
  }
  
  return allItems;
}

/**
 * Parse a date string in various formats
 */
function parseDate(dateStr: string): Date | null {
  // Try ISO format first
  const isoDate = new Date(dateStr);
  if (!isNaN(isoDate.getTime())) {
    return isoDate;
  }
  
  // Try common formats: YYYY-MM-DD, MM/DD/YYYY, etc.
  const formats = [
    /^(\d{4})-(\d{2})-(\d{2})$/,           // YYYY-MM-DD
    /^(\d{2})\/(\d{2})\/(\d{4})$/,         // MM/DD/YYYY
    /^(\d{1,2})\s+(days?|weeks?)\s+ago$/i  // N days/weeks ago
  ];
  
  // Handle relative dates
  const relMatch = dateStr.match(/^(\d+)\s+(days?|weeks?|months?)\s+ago$/i);
  if (relMatch) {
    const n = parseInt(relMatch[1], 10);
    const unit = relMatch[2].toLowerCase();
    const now = new Date();
    
    if (unit.startsWith('day')) {
      now.setDate(now.getDate() - n);
    } else if (unit.startsWith('week')) {
      now.setDate(now.getDate() - (n * 7));
    } else if (unit.startsWith('month')) {
      now.setMonth(now.getMonth() - n);
    }
    
    return now;
  }
  
  return null;
}

/**
 * Categorize a commit based on its message
 */
function categorizeCommit(subject: string): SessionCategory {
  const lower = subject.toLowerCase();
  
  if (lower.startsWith('feat') || lower.includes('add') || lower.includes('implement')) {
    return 'feature';
  }
  if (lower.startsWith('fix') || lower.includes('bug') || lower.includes('patch')) {
    return 'fix';
  }
  if (lower.startsWith('refactor') || lower.includes('refactor') || lower.includes('clean')) {
    return 'refactor';
  }
  if (lower.startsWith('docs') || lower.includes('readme') || lower.includes('documentation')) {
    return 'docs';
  }
  if (lower.includes('debug') || lower.includes('investigate')) {
    return 'debug';
  }
  if (lower.includes('upgrade') || lower.includes('update') || lower.includes('bump')) {
    return 'upgrade';
  }
  if (lower.includes('plan') || lower.includes('design')) {
    return 'plan';
  }
  
  return 'feature'; // Default
}

/**
 * Generate DEV_LOG session from a commit
 */
function commitToSession(commit: GitCommitInfo): Omit<DevLogSession, 'id' | 'date'> {
  return {
    category: categorizeCommit(commit.subject),
    description: commit.subject,
    agent: commit.author,
    reasoning: `Auto-generated from commit ${commit.shortHash}`,
    outcome: {
      reconcile_passed: true, // Assume passed since it was committed
      files_added: 0,
      files_modified: commit.files.length
    }
  };
}

/**
 * Run log fill command - auto-generate from git history
 */
export async function runLogFill(
  workspacePath: string,
  options: {
    since?: string;
    auto?: boolean;
    modulePath?: string;
    maxCommits?: number;
  } = {}
): Promise<void> {
  log('\n📓 Auto-filling DEV_LOG from git history...', colors.cyan);
  
  // Check git availability
  if (!isGitAvailable(workspacePath)) {
    logError('Not a git repository or git is not available');
    process.exit(1);
  }
  
  const devLogManager = new DevLogManager(workspacePath);
  
  // Find target module
  const targetPath = options.modulePath || findModuleWithDevLog(workspacePath, devLogManager);
  
  if (!targetPath) {
    logError('No DEV_LOG.yaml found. Run "deca log init <path>" first');
    process.exit(1);
  }
  
  // Determine "since" date
  let sinceDate: Date;
  
  if (options.since) {
    const parsed = parseDate(options.since);
    if (!parsed) {
      logError(`Invalid date format: ${options.since}`);
      log('Use: YYYY-MM-DD, ISO format, or "N days ago"', colors.dim);
      process.exit(1);
    }
    sinceDate = parsed;
    log(`  Since: ${sinceDate.toISOString()}`, colors.dim);
  } else {
    // Try to use last session start time (from session history)
    const lastSession = getLastSession(workspacePath);
    if (lastSession?.startedAt) {
      sinceDate = new Date(lastSession.startedAt);
      log(`  Since last session: ${sinceDate.toISOString()}`, colors.dim);
    } else {
      // Default to 7 days ago
      sinceDate = new Date();
      sinceDate.setDate(sinceDate.getDate() - 7);
      logWarning('No previous session found, using last 7 days');
    }
  }
  
  // Get commits
  const maxCommits = options.maxCommits || 50;
  const commits = getCommitsSince(workspacePath, sinceDate, maxCommits);
  
  if (commits.length === 0) {
    logInfo('No commits found since specified date');
    return;
  }
  
  log(`  Found ${commits.length} commit(s)`, colors.dim);
  
  // Find significant commits for decision records
  const significantCommits = commits.filter(isSignificantCommit);
  
  // Collect all changed files for TODO scanning
  const allChangedFiles = new Set<string>();
  for (const commit of commits) {
    for (const file of commit.files) {
      allChangedFiles.add(file);
    }
  }
  
  // Scan for TODO/FIXME comments
  const todoItems = scanFilesForTodos(workspacePath, Array.from(allChangedFiles));
  
  // Preview commits
  console.log('');
  log('📝 Sessions to add:', colors.bright);
  for (const commit of commits.slice(0, 8)) {
    const category = categorizeCommit(commit.subject);
    const significant = isSignificantCommit(commit) ? ' ⭐' : '';
    log(`  [${category}] ${commit.shortHash} ${commit.subject.slice(0, 55)}${significant}`, colors.dim);
  }
  if (commits.length > 8) {
    log(`  ... and ${commits.length - 8} more`, colors.dim);
  }
  
  // Preview decisions
  if (significantCommits.length > 0) {
    console.log('');
    log('🏛️  Decisions to record:', colors.bright);
    for (const commit of significantCommits.slice(0, 5)) {
      log(`  ⭐ ${commit.shortHash}: ${commit.subject.slice(0, 60)}`, colors.yellow);
      const configFiles = commit.files.filter(f => SIGNIFICANT_FILE_PATTERNS.some(p => p.test(f)));
      if (configFiles.length > 0) {
        log(`     Changed: ${configFiles.slice(0, 3).join(', ')}`, colors.dim);
      }
    }
    if (significantCommits.length > 5) {
      log(`  ... and ${significantCommits.length - 5} more`, colors.dim);
    }
  }
  
  // Preview tech debt
  if (todoItems.length > 0) {
    console.log('');
    log('⚠️  Tech debt found:', colors.bright);
    for (const item of todoItems.slice(0, 5)) {
      const typeColor = item.type === 'FIXME' ? colors.red : colors.yellow;
      log(`  [${item.type}] ${item.file}:${item.line}`, typeColor);
      log(`     ${item.text.slice(0, 70)}`, colors.dim);
    }
    if (todoItems.length > 5) {
      log(`  ... and ${todoItems.length - 5} more`, colors.dim);
    }
  }
  
  // Summary
  console.log('');
  log('Summary:', colors.bright);
  log(`  Sessions:  ${commits.length}`, colors.reset);
  log(`  Decisions: ${significantCommits.length}`, colors.reset);
  log(`  Tech debt: ${todoItems.length}`, colors.reset);
  console.log('');
  
  // Check for --auto flag or prompt
  if (!options.auto) {
    log('Run with --auto to append these entries to DEV_LOG', colors.yellow);
    log(`  deca log fill --auto${options.since ? ` --since "${options.since}"` : ''}`, colors.dim);
    return;
  }
  
  // Add sessions to DEV_LOG
  let sessionsAdded = 0;
  for (const commit of commits) {
    try {
      const sessionData = commitToSession(commit);
      devLogManager.addSession(targetPath, sessionData);
      sessionsAdded++;
    } catch (err) {
      logWarning(`Failed to add commit ${commit.shortHash}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  
  // Add decision records for significant commits
  let decisionsAdded = 0;
  for (const commit of significantCommits) {
    try {
      const configFiles = commit.files.filter(f => SIGNIFICANT_FILE_PATTERNS.some(p => p.test(f)));
      const rationale = configFiles.length > 0 
        ? `Changed config/deps: ${configFiles.slice(0, 3).join(', ')}`
        : `Architectural change (${commit.shortHash})`;
      
      devLogManager.addDecision(targetPath, {
        decision: commit.subject,
        rationale
      });
      decisionsAdded++;
    } catch (err) {
      logWarning(`Failed to add decision for ${commit.shortHash}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  
  // Add tech debt entries
  let debtAdded = 0;
  for (const item of todoItems) {
    try {
      const severity = item.type === 'FIXME' ? 'high' : item.type === 'HACK' ? 'medium' : 'low';
      devLogManager.addDebt(targetPath, {
        description: `[${item.type}] ${item.file}:${item.line} — ${item.text}`,
        severity,
        suggested_fix: `Address ${item.type} comment at ${item.file}:${item.line}`
      });
      debtAdded++;
    } catch (err) {
      logWarning(`Failed to add debt item: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  
  logSuccess(`DEV_LOG updated at ${targetPath}/DEV_LOG.yaml`);
  log(`  Sessions added:  ${sessionsAdded}`, colors.dim);
  log(`  Decisions added: ${decisionsAdded}`, colors.dim);
  log(`  Tech debt added: ${debtAdded}`, colors.dim);
  
  // Show final counts
  const devLog = devLogManager.read(targetPath);
  if (devLog) {
    log(`  Total sessions: ${devLog.sessions.length}`, colors.dim);
    if (devLog.decisions) {
      log(`  Total decisions: ${devLog.decisions.length}`, colors.dim);
    }
    if (devLog.known_issues) {
      log(`  Total debt items: ${devLog.known_issues.length}`, colors.dim);
    }
  }
}

export async function runLogCommand(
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
    
    case 'fill': {
      // Auto-fill from git history (v0.8.0)
      const sinceIndex = args.indexOf('--since');
      const since = sinceIndex !== -1 ? args[sinceIndex + 1] : undefined;
      const pathIndex = args.indexOf('--path');
      const modulePath = pathIndex !== -1 ? args[pathIndex + 1] : undefined;
      const maxIndex = args.indexOf('--max');
      const maxCommits = maxIndex !== -1 ? parseInt(args[maxIndex + 1], 10) : undefined;
      const auto = args.includes('--auto');
      
      await runLogFill(workspacePath, { since, auto, modulePath, maxCommits });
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
      log('  deca log fill                Auto-fill from git commits (preview)', colors.reset);
      log('  deca log fill --auto         Auto-fill and write to DEV_LOG', colors.reset);
      log('\nOptions:', colors.bright);
      log('  --rationale "text"           Decision rationale (for decision)', colors.dim);
      log('  --severity low|medium|high   Debt severity (for debt)', colors.dim);
      log('  --fix "text"                 Suggested fix (for debt)', colors.dim);
      log('  --path <dir>                 Target module path', colors.dim);
      log('  --name "text"                Module name (for init)', colors.dim);
      log('  --since "date"               Start date for fill (ISO, "N days ago")', colors.dim);
      log('  --auto                       Auto-confirm fill (no preview only)', colors.dim);
      log('  --max <n>                    Max commits to process (default: 50)', colors.dim);
      log('\nExamples:', colors.bright);
      log('  deca log show src/features/auth', colors.dim);
      log('  deca log init src/api --name "API Module"', colors.dim);
      log('  deca log decision "Use JWT" --rationale "Stateless"', colors.dim);
      log('  deca log debt "Hardcoded URL" --severity high --fix "Use env var"', colors.dim);
      log('  deca log fill --since "7 days ago" --auto', colors.dim);
      break;
  }
}

