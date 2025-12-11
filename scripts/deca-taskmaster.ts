#!/usr/bin/env node

/**
 * DECA Taskmaster
 * 
 * Before coding, the agent should:
 * 1. Create a PRD (Product Requirements Document)
 * 2. Break down into discrete tasks
 * 3. Identify affected modules
 * 4. Load relevant CONTEXT.yaml files
 * 5. Verify permissions before starting
 * 
 * This ensures the agent thinks before coding.
 * 
 * Usage:
 *   npx ts-node scripts/deca-taskmaster.ts "Add user authentication"
 *   npx ts-node scripts/deca-taskmaster.ts --interactive
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import * as readline from 'readline';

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

interface Task {
  id: string;
  title: string;
  module: string;
  type: 'create' | 'modify' | 'delete' | 'refactor';
  files: string[];
  dependencies: string[];
  status: 'pending' | 'in-progress' | 'complete' | 'blocked';
}

interface PRD {
  sessionId: string;
  timestamp: string;
  title: string;
  description: string;
  affectedModules: string[];
  tasks: Task[];
  context: {
    [module: string]: any;
  };
  permissions: {
    canModify: string[];
    cannotModify: string[];
    newImportsRequired: string[];
  };
}

// ============================================================================
// MODULE DISCOVERY
// ============================================================================

function findAllModules(srcDir: string): Map<string, any> {
  const modules = new Map<string, any>();
  
  function scan(dir: string) {
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    
    if (items.includes('CONTEXT.yaml')) {
      const contextPath = path.join(dir, 'CONTEXT.yaml');
      try {
        const content = fs.readFileSync(contextPath, 'utf-8');
        const parsed = yaml.parse(content);
        const moduleName = parsed.meta?.module || path.relative(srcDir, dir);
        modules.set(moduleName, {
          path: path.relative(srcDir, dir),
          context: parsed
        });
      } catch {}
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
  return modules;
}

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

// ============================================================================
// TASK ANALYSIS
// ============================================================================

function analyzeRequest(
  request: string,
  modules: Map<string, any>,
  ledger: any
): { suggestedModules: string[]; keywords: string[] } {
  const keywords: string[] = [];
  const suggestedModules: string[] = [];
  
  // Extract keywords from request
  const requestLower = request.toLowerCase();
  
  // Module type keywords
  const moduleKeywords: { [key: string]: string[] } = {
    'pages': ['page', 'screen', 'view', 'route', 'ui'],
    'components': ['component', 'button', 'form', 'input', 'modal', 'dialog'],
    'services': ['service', 'api', 'fetch', 'request', 'backend'],
    'stores': ['store', 'state', 'redux', 'zustand', 'context'],
    'hooks': ['hook', 'usehook', 'custom hook'],
    'lib': ['util', 'helper', 'library', 'function'],
    'controllers': ['controller', 'handler', 'endpoint'],
    'routes': ['route', 'routing', 'path']
  };
  
  // Feature keywords
  const featureKeywords = [
    'auth', 'authentication', 'login', 'logout', 'signup', 'register',
    'user', 'profile', 'account', 'settings',
    'dashboard', 'home', 'landing',
    'product', 'item', 'inventory', 'order', 'cart', 'checkout',
    'payment', 'billing', 'subscription',
    'search', 'filter', 'sort', 'pagination',
    'notification', 'alert', 'message', 'email',
    'upload', 'download', 'file', 'image', 'media',
    'admin', 'management', 'crud', 'list', 'table', 'form'
  ];
  
  // Find matching keywords
  for (const keyword of featureKeywords) {
    if (requestLower.includes(keyword)) {
      keywords.push(keyword);
    }
  }
  
  // Find relevant modules
  for (const [moduleName, moduleData] of modules) {
    const moduleType = moduleData.context?.meta?.type || '';
    const files = moduleData.context?.files || [];
    
    // Check if module type matches keywords
    for (const [type, typeKeywords] of Object.entries(moduleKeywords)) {
      if (moduleType === type || moduleName.includes(type)) {
        for (const kw of typeKeywords) {
          if (requestLower.includes(kw)) {
            if (!suggestedModules.includes(moduleName)) {
              suggestedModules.push(moduleName);
            }
          }
        }
      }
    }
    
    // Check if module files match keywords
    for (const file of files) {
      const fileName = typeof file === 'object' ? file.path : file;
      const fileNameLower = fileName.toLowerCase();
      
      for (const keyword of keywords) {
        if (fileNameLower.includes(keyword)) {
          if (!suggestedModules.includes(moduleName)) {
            suggestedModules.push(moduleName);
          }
        }
      }
    }
  }
  
  // Default suggestions based on common patterns
  if (suggestedModules.length === 0) {
    if (requestLower.includes('page') || requestLower.includes('screen')) {
      const pagesModule = Array.from(modules.keys()).find(m => m.includes('pages'));
      if (pagesModule) suggestedModules.push(pagesModule);
    }
    
    if (requestLower.includes('component')) {
      const componentsModule = Array.from(modules.keys()).find(m => m.includes('components'));
      if (componentsModule) suggestedModules.push(componentsModule);
    }
  }
  
  return { suggestedModules, keywords };
}

function generateTaskId(): string {
  return `TASK-${Date.now().toString(36).toUpperCase().substring(0, 6)}`;
}

function generateSessionId(): string {
  return `DECA-${Date.now().toString(36).toUpperCase()}`;
}

// ============================================================================
// PRD GENERATION
// ============================================================================

function generatePRD(
  request: string,
  sessionId: string,
  modules: Map<string, any>,
  ledger: any
): PRD {
  const { suggestedModules, keywords } = analyzeRequest(request, modules, ledger);
  
  // Load context for suggested modules
  const context: { [module: string]: any } = {};
  const canModify: string[] = [];
  const cannotModify: string[] = [];
  
  for (const moduleName of suggestedModules) {
    const moduleData = modules.get(moduleName);
    if (moduleData) {
      context[moduleName] = {
        type: moduleData.context?.meta?.type,
        files: moduleData.context?.files?.map((f: any) => typeof f === 'object' ? f.path : f),
        dependencies: moduleData.context?.dependencies,
        permissions: moduleData.context?.permissions
      };
      
      const permissions = moduleData.context?.permissions || {};
      if (permissions.allowed_to_modify) {
        canModify.push(...permissions.allowed_to_modify);
      }
      if (permissions.forbidden) {
        cannotModify.push(...permissions.forbidden);
      }
    }
  }
  
  // Generate tasks based on analysis
  const tasks: Task[] = [];
  
  // If creating new feature, likely need multiple tasks
  if (keywords.some(k => ['add', 'create', 'new', 'implement'].some(a => request.toLowerCase().includes(a)))) {
    // Suggest creating tasks for each affected module
    for (const moduleName of suggestedModules) {
      const moduleData = modules.get(moduleName);
      const moduleType = moduleData?.context?.meta?.type || 'module';
      
      tasks.push({
        id: generateTaskId(),
        title: `Create/modify ${moduleType} in ${moduleName}`,
        module: moduleName,
        type: 'modify',
        files: [],
        dependencies: moduleData?.context?.dependencies?.internal || [],
        status: 'pending'
      });
    }
  }
  
  // If no tasks generated, create a generic one
  if (tasks.length === 0) {
    tasks.push({
      id: generateTaskId(),
      title: `Implement: ${request.substring(0, 50)}${request.length > 50 ? '...' : ''}`,
      module: suggestedModules[0] || 'unknown',
      type: 'modify',
      files: [],
      dependencies: [],
      status: 'pending'
    });
  }
  
  return {
    sessionId,
    timestamp: new Date().toISOString(),
    title: request,
    description: `Feature request: ${request}\n\nKeywords detected: ${keywords.join(', ') || 'none'}\nSuggested modules: ${suggestedModules.join(', ') || 'none'}`,
    affectedModules: suggestedModules,
    tasks,
    context,
    permissions: {
      canModify: [...new Set(canModify)],
      cannotModify: [...new Set(cannotModify)],
      newImportsRequired: []
    }
  };
}

// ============================================================================
// OUTPUT FORMATTING
// ============================================================================

function formatPRD(prd: PRD): string {
  const lines: string[] = [];
  
  lines.push('═'.repeat(70));
  lines.push(` DECA TASK PLAN`);
  lines.push('═'.repeat(70));
  lines.push('');
  lines.push(`Session ID: ${prd.sessionId}`);
  lines.push(`Generated:  ${prd.timestamp}`);
  lines.push('');
  lines.push('─'.repeat(70));
  lines.push(' REQUEST');
  lines.push('─'.repeat(70));
  lines.push('');
  lines.push(prd.title);
  lines.push('');
  lines.push('─'.repeat(70));
  lines.push(' AFFECTED MODULES');
  lines.push('─'.repeat(70));
  lines.push('');
  
  if (prd.affectedModules.length === 0) {
    lines.push('  No modules identified - specify modules manually');
  } else {
    for (const mod of prd.affectedModules) {
      const ctx = prd.context[mod];
      lines.push(`  📁 ${mod}`);
      if (ctx) {
        lines.push(`     Type: ${ctx.type || 'unknown'}`);
        lines.push(`     Files: ${ctx.files?.length || 0}`);
        if (ctx.dependencies?.internal?.length > 0) {
          lines.push(`     Dependencies: ${ctx.dependencies.internal.join(', ')}`);
        }
      }
      lines.push('');
    }
  }
  
  lines.push('─'.repeat(70));
  lines.push(' TASKS');
  lines.push('─'.repeat(70));
  lines.push('');
  
  for (const task of prd.tasks) {
    lines.push(`  [ ] ${task.id}: ${task.title}`);
    lines.push(`      Module: ${task.module}`);
    lines.push(`      Type: ${task.type}`);
    if (task.dependencies.length > 0) {
      lines.push(`      Dependencies: ${task.dependencies.join(', ')}`);
    }
    lines.push('');
  }
  
  lines.push('─'.repeat(70));
  lines.push(' PERMISSIONS');
  lines.push('─'.repeat(70));
  lines.push('');
  lines.push('  Can modify:');
  for (const p of prd.permissions.canModify.slice(0, 5)) {
    lines.push(`    ✓ ${p}`);
  }
  if (prd.permissions.canModify.length > 5) {
    lines.push(`    ... and ${prd.permissions.canModify.length - 5} more`);
  }
  lines.push('');
  lines.push('  Cannot modify:');
  for (const p of prd.permissions.cannotModify.slice(0, 5)) {
    lines.push(`    ✗ ${p}`);
  }
  if (prd.permissions.cannotModify.length > 5) {
    lines.push(`    ... and ${prd.permissions.cannotModify.length - 5} more`);
  }
  lines.push('');
  lines.push('─'.repeat(70));
  lines.push(' BEFORE CODING');
  lines.push('─'.repeat(70));
  lines.push('');
  lines.push('  1. Read CONTEXT.yaml for each affected module');
  lines.push('  2. Stay within allowed_to_modify boundaries');
  lines.push('  3. Request MANIFEST_UPDATE for new imports');
  lines.push('  4. Update relevant CONTEXT.yaml after changes');
  lines.push('  5. Run deca:reconcile before committing');
  lines.push('');
  lines.push('═'.repeat(70));
  
  return lines.join('\n');
}

function formatYAML(prd: PRD): string {
  return yaml.stringify({
    session_id: prd.sessionId,
    timestamp: prd.timestamp,
    request: prd.title,
    affected_modules: prd.affectedModules,
    tasks: prd.tasks.map(t => ({
      id: t.id,
      title: t.title,
      module: t.module,
      type: t.type,
      status: t.status
    })),
    permissions: prd.permissions,
    agent_instructions: [
      'Read CONTEXT.yaml for each affected module before coding',
      'Stay within allowed_to_modify boundaries',
      'Request MANIFEST_UPDATE for any new imports',
      'Update relevant CONTEXT.yaml files after changes',
      'Run deca:reconcile before committing',
      `Commit with: [${prd.sessionId}] <description>`
    ]
  });
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  let srcDir = './src';
  let interactive = false;
  let request = '';
  let outputFormat: 'text' | 'yaml' | 'json' = 'text';
  let saveToFile = false;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) {
      srcDir = args[i + 1];
      i++;
    } else if (args[i] === '--interactive' || args[i] === '-i') {
      interactive = true;
    } else if (args[i] === '--yaml') {
      outputFormat = 'yaml';
    } else if (args[i] === '--json') {
      outputFormat = 'json';
    } else if (args[i] === '--save') {
      saveToFile = true;
    } else if (!args[i].startsWith('-')) {
      request = args[i];
    }
  }
  
  srcDir = path.resolve(srcDir);
  const projectRoot = path.dirname(srcDir);
  
  // Load modules
  const modules = findAllModules(srcDir);
  const ledger = loadLedger(projectRoot);
  
  if (modules.size === 0) {
    log(`\n❌ No modules found. Run 'npx ts-node deca-init.ts' first.`, RED);
    process.exit(1);
  }
  
  // Get request
  if (!request && !interactive) {
    console.log('\n');
    log('╔══════════════════════════════════════════════════════════════════════╗', MAGENTA);
    log('║                     DECA TASKMASTER                                  ║', MAGENTA);
    log('║          Think Before You Code - Plan Before You Build              ║', MAGENTA);
    log('╚══════════════════════════════════════════════════════════════════════╝', MAGENTA);
    console.log('');
    log('Usage:', BOLD);
    log('  npx ts-node scripts/deca-taskmaster.ts "Add user authentication"', DIM);
    log('  npx ts-node scripts/deca-taskmaster.ts --interactive', DIM);
    log('  npx ts-node scripts/deca-taskmaster.ts "Request" --yaml --save', DIM);
    console.log('');
    log('Available modules:', BOLD);
    for (const [name, data] of modules) {
      log(`  - ${name} (${data.context?.meta?.type || 'module'})`, DIM);
    }
    console.log('');
    process.exit(0);
  }
  
  // Interactive mode
  if (interactive) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    console.log('\n');
    log('╔══════════════════════════════════════════════════════════════════════╗', MAGENTA);
    log('║                     DECA TASKMASTER                                  ║', MAGENTA);
    log('╚══════════════════════════════════════════════════════════════════════╝', MAGENTA);
    
    request = await new Promise<string>((resolve) => {
      rl.question('\nWhat do you want to build? ', (answer) => {
        rl.close();
        resolve(answer);
      });
    });
  }
  
  // Generate session ID and PRD
  const sessionId = generateSessionId();
  const prd = generatePRD(request, sessionId, modules, ledger);
  
  // Output
  if (outputFormat === 'yaml') {
    console.log(formatYAML(prd));
  } else if (outputFormat === 'json') {
    console.log(JSON.stringify(prd, null, 2));
  } else {
    console.log('\n' + formatPRD(prd));
  }
  
  // Save to file
  if (saveToFile) {
    const filename = `DECA_TASK_${sessionId}.yaml`;
    const filepath = path.join(projectRoot, filename);
    fs.writeFileSync(filepath, formatYAML(prd));
    log(`\n✓ Saved to: ${filename}`, GREEN);
  }
  
  // Print session reminder
  if (outputFormat === 'text') {
    log(`\n💡 Start your AI session with:`, BOLD);
    log(`   "Start DECA session ${sessionId}"`, CYAN);
    console.log('');
  }
}

main().catch(error => {
  log(`\n❌ Error: ${error.message}`, RED);
  process.exit(1);
});
