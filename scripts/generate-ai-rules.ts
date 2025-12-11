#!/usr/bin/env node

/**
 * DECA AI Rules Generator
 * 
 * Automatically generates rules files for AI coding assistants:
 * - .cursorrules (Cursor)
 * - CLAUDE.md (Claude Code)
 * - .aider (Aider)
 * - .github/copilot-instructions.md (GitHub Copilot)
 * 
 * These rules ensure AI agents follow DECA protocol automatically.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';

function log(msg: string, color = RESET) {
  console.log(`${color}${msg}${RESET}`);
}

interface ArchitectureProfile {
  type: string;
  pattern: string;
  framework: string;
}

interface ModuleInfo {
  name: string;
  type: string;
  path: string;
}

// ============================================================================
// LOAD PROJECT INFO
// ============================================================================

function loadLedger(projectRoot: string): any | null {
  const ledgerPath = path.join(projectRoot, 'codebase_context.yaml');
  if (!fs.existsSync(ledgerPath)) return null;
  
  try {
    return yaml.parse(fs.readFileSync(ledgerPath, 'utf-8'));
  } catch {
    return null;
  }
}

function loadBaseline(projectRoot: string): any | null {
  const baselinePath = path.join(projectRoot, 'DECA_BASELINE.json');
  if (!fs.existsSync(baselinePath)) return null;
  
  try {
    return JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
  } catch {
    return null;
  }
}

// ============================================================================
// GENERATE CURSOR RULES
// ============================================================================

function generateCursorRules(
  profile: ArchitectureProfile,
  modules: ModuleInfo[],
  crossModuleRules: any[]
): string {
  const moduleList = modules.map(m => `- ${m.name} (${m.type})`).join('\n');
  const rulesList = crossModuleRules.map(r => 
    `- ${r.from} cannot import: ${r.cannot_import?.join(', ') || r.cannotImport?.join(', ')}`
  ).join('\n');

  return `# ═══════════════════════════════════════════════════════════════════════════
# DECA PROTOCOL RULES (Auto-generated - Do not edit this section)
# Regenerate with: npm run deca:rules
# ═══════════════════════════════════════════════════════════════════════════

## CRITICAL: This project uses DECA (Double-Entry Coding Architecture)

All code changes must be tracked and verified like financial transactions.

## Architecture

- **Type**: ${profile.type}
- **Pattern**: ${profile.pattern}
- **Framework**: ${profile.framework}

## Modules

${moduleList}

## Cross-Module Rules

${rulesList || 'No cross-module rules defined.'}

## MANDATORY WORKFLOW

### 1. Before Modifying ANY File:

Read the module's journal first:
\`\`\`bash
cat src/[module]/CONTEXT.yaml
\`\`\`

Check:
- \`allowed_to_modify\` - what you CAN change
- \`forbidden\` - what you CANNOT change
- \`dependencies\` - what imports are allowed

### 2. After Making Changes:

Run reconciliation to verify books balance:
\`\`\`bash
npm run deca:reconcile
\`\`\`

If you added new imports, update the CONTEXT.yaml or run:
\`\`\`bash
npm run deca:reconcile:fix
\`\`\`

### 3. Commit Format:

Always include a DECA session ID:
\`\`\`bash
git commit -m "[DECA-XXXXXXXX] Description of changes"
\`\`\`

Generate a session ID with: \`npm run deca:taskmaster "your request"\`

## The Double-Entry Principle

\`\`\`
CONTEXT.yaml (Ledger)     ←→     Actual Code (Cash)

dependencies:                   import { x } from 'lib/api'
  - lib/api              MUST   import { y } from 'stores/auth'
  - stores/auth          MATCH
\`\`\`

If they don't match → reconciliation fails → commit blocked.

## Forbidden Actions

- ❌ Never modify files without reading CONTEXT.yaml first
- ❌ Never add imports without updating the journal
- ❌ Never commit without a DECA session ID
- ❌ Never skip reconciliation after changes
- ❌ Never modify .env*, *.config.*, node_modules/**

## Quick Commands

| Command | Purpose |
|---------|---------|
| \`npm run deca:taskmaster "request"\` | Plan tasks, get session ID |
| \`cat src/[module]/CONTEXT.yaml\` | Read module permissions |
| \`npm run deca:reconcile\` | Verify changes |
| \`npm run deca:reconcile:fix\` | Auto-fix journals |

# ═══════════════════════════════════════════════════════════════════════════
# END DECA PROTOCOL RULES
# ═══════════════════════════════════════════════════════════════════════════

`;
}

// ============================================================================
// GENERATE CLAUDE.MD
// ============================================================================

function generateClaudeMd(
  profile: ArchitectureProfile,
  modules: ModuleInfo[],
  crossModuleRules: any[]
): string {
  const moduleList = modules.map(m => `- \`${m.path}/\` - ${m.type}`).join('\n');

  return `# DECA Protocol for Claude Code

This project uses DECA (Double-Entry Coding Architecture).
All code changes must be tracked and verified.

## Architecture: ${profile.type} (${profile.pattern})

## Before ANY Code Changes

1. Run taskmaster to plan and get session ID:
   \`\`\`
   npm run deca:taskmaster "your request"
   \`\`\`

2. Read the module's CONTEXT.yaml:
   \`\`\`
   cat src/[module]/CONTEXT.yaml
   \`\`\`

3. After changes, run:
   \`\`\`
   npm run deca:reconcile
   \`\`\`

4. Commit with session ID:
   \`\`\`
   git commit -m "[DECA-XXXXXXXX] Description"
   \`\`\`

## Modules

${moduleList}

## Cross-Module Rules

${crossModuleRules.map(r => 
  `- ${r.from} → cannot import ${r.cannot_import?.join(', ') || r.cannotImport?.join(', ')}`
).join('\n') || 'None defined.'}

## Commands

- \`npm run deca:taskmaster "request"\` - Plan tasks, get session ID
- \`npm run deca:reconcile\` - Verify changes
- \`npm run deca:reconcile:fix\` - Fix journals
`;
}

// ============================================================================
// GENERATE AIDER RULES
// ============================================================================

function generateAiderRules(
  profile: ArchitectureProfile,
  modules: ModuleInfo[]
): string {
  return `# DECA Protocol for Aider
# Architecture: ${profile.type} (${profile.pattern})

# MANDATORY RULES:
# 1. Run: npm run deca:taskmaster "request" to plan and get session ID
# 2. Read CONTEXT.yaml before modifying any module
# 3. Run: npm run deca:reconcile after changes
# 4. Commit with: [DECA-XXXXXXXX] in message

# Modules:
${modules.map(m => `# - ${m.name} (${m.type}): ${m.path}/CONTEXT.yaml`).join('\n')}

# Quick commands:
# npm run deca:taskmaster "request" - Plan and get session ID
# npm run deca:reconcile - Verify changes
# npm run deca:reconcile:fix - Auto-fix journals

# NEVER modify without checking CONTEXT.yaml first
`;
}

// ============================================================================
// GENERATE COPILOT INSTRUCTIONS
// ============================================================================

function generateCopilotInstructions(
  profile: ArchitectureProfile,
  modules: ModuleInfo[],
  crossModuleRules: any[]
): string {
  return `# GitHub Copilot Instructions - DECA Protocol

## Project Architecture

- Type: ${profile.type}
- Pattern: ${profile.pattern}
- Framework: ${profile.framework}

## Rules

This project uses Double-Entry Coding Architecture (DECA).
Every code change must be verified against manifest files.

### Before making changes:
1. Run \`npm run deca:taskmaster "request"\` to plan and get session ID
2. Check the module's CONTEXT.yaml file
3. Verify the change is within \`allowed_to_modify\`

### After making changes:
1. Update CONTEXT.yaml if new imports were added
2. Run \`npm run deca:reconcile\` to verify
3. Commit with \`[DECA-XXXXXXXX]\` prefix

## Module Structure

${modules.map(m => `- **${m.name}** (${m.type}): \`${m.path}/CONTEXT.yaml\``).join('\n')}

## Import Rules

${crossModuleRules.map(r => 
  `- \`${r.from}\` cannot import from: ${r.cannot_import?.join(', ') || r.cannotImport?.join(', ')}`
).join('\n') || 'No restrictions defined.'}

## Forbidden Files

Never modify:
- \`.env*\`
- \`*.config.*\`
- \`node_modules/**\`
- Files outside \`allowed_to_modify\` in CONTEXT.yaml
`;
}

// ============================================================================
// MAIN GENERATOR
// ============================================================================

export function generateAIRules(projectRoot: string): { created: string[], updated: string[] } {
  const created: string[] = [];
  const updated: string[] = [];
  
  // Load project info
  const ledger = loadLedger(projectRoot);
  const baseline = loadBaseline(projectRoot);
  
  if (!ledger) {
    throw new Error('codebase_context.yaml not found. Run deca:init first.');
  }
  
  const profile: ArchitectureProfile = {
    type: ledger.meta?.architecture || 'unknown',
    pattern: ledger.meta?.pattern || 'unknown',
    framework: ledger.meta?.framework || 'unknown'
  };
  
  const modules: ModuleInfo[] = (ledger.modules || []).map((m: any) => ({
    name: m.name,
    type: m.type,
    path: m.path
  }));
  
  const crossModuleRules = ledger.cross_module_rules || ledger.crossModuleRules || [];
  
  // Generate .cursorrules - PREPEND to existing
  const cursorRulesPath = path.join(projectRoot, '.cursorrules');
  const decaRulesBlock = generateCursorRules(profile, modules, crossModuleRules);
  
  let existingCursorRules = '';
  if (fs.existsSync(cursorRulesPath)) {
    existingCursorRules = fs.readFileSync(cursorRulesPath, 'utf-8');
    
    // Remove any existing DECA block
    const decaStartMarker = '# ═══════════════════════════════════════════════════════════════════════════\n# DECA PROTOCOL RULES';
    const decaEndMarker = '# END DECA PROTOCOL RULES\n# ═══════════════════════════════════════════════════════════════════════════';
    
    const startIdx = existingCursorRules.indexOf(decaStartMarker);
    const endIdx = existingCursorRules.indexOf(decaEndMarker);
    
    if (startIdx !== -1 && endIdx !== -1) {
      // Remove old DECA block
      existingCursorRules = existingCursorRules.substring(0, startIdx) + 
                           existingCursorRules.substring(endIdx + decaEndMarker.length);
      existingCursorRules = existingCursorRules.trim();
    }
    
    updated.push('.cursorrules');
  } else {
    created.push('.cursorrules');
  }
  
  // Prepend DECA rules
  const newCursorContent = existingCursorRules 
    ? decaRulesBlock + '\n' + existingCursorRules 
    : decaRulesBlock;
  
  fs.writeFileSync(cursorRulesPath, newCursorContent);
  
  // Generate CLAUDE.md
  const claudeMdPath = path.join(projectRoot, 'CLAUDE.md');
  const claudeContent = generateClaudeMd(profile, modules, crossModuleRules);
  const claudeExists = fs.existsSync(claudeMdPath);
  fs.writeFileSync(claudeMdPath, claudeContent);
  (claudeExists ? updated : created).push('CLAUDE.md');
  
  // Generate .aider
  const aiderPath = path.join(projectRoot, '.aider');
  const aiderContent = generateAiderRules(profile, modules);
  const aiderExists = fs.existsSync(aiderPath);
  fs.writeFileSync(aiderPath, aiderContent);
  (aiderExists ? updated : created).push('.aider');
  
  // Generate .github/copilot-instructions.md - PREPEND to existing
  const githubDir = path.join(projectRoot, '.github');
  if (!fs.existsSync(githubDir)) {
    fs.mkdirSync(githubDir, { recursive: true });
  }
  const copilotPath = path.join(githubDir, 'copilot-instructions.md');
  const copilotDecaBlock = generateCopilotInstructions(profile, modules, crossModuleRules);
  
  let existingCopilot = '';
  if (fs.existsSync(copilotPath)) {
    existingCopilot = fs.readFileSync(copilotPath, 'utf-8');
    // Remove old DECA block if present (starts with "# GitHub Copilot Instructions - DECA")
    if (existingCopilot.startsWith('# GitHub Copilot Instructions - DECA')) {
      const endMarker = '- Files outside `allowed_to_modify` in CONTEXT.yaml\n';
      const endIdx = existingCopilot.indexOf(endMarker);
      if (endIdx !== -1) {
        existingCopilot = existingCopilot.substring(endIdx + endMarker.length).trim();
      }
    }
    updated.push('.github/copilot-instructions.md');
  } else {
    created.push('.github/copilot-instructions.md');
  }
  
  const newCopilotContent = existingCopilot 
    ? copilotDecaBlock + '\n---\n\n' + existingCopilot 
    : copilotDecaBlock;
  
  fs.writeFileSync(copilotPath, newCopilotContent);
  
  return { created, updated };
}

// ============================================================================
// CLI
// ============================================================================

async function main() {
  const projectRoot = process.cwd();
  
  console.log('\n');
  log('═══════════════════════════════════════════════════════════════════════', GREEN);
  log(' DECA AI Rules Generator', GREEN);
  log('═══════════════════════════════════════════════════════════════════════', GREEN);
  
  try {
    const { created, updated } = generateAIRules(projectRoot);
    
    console.log('');
    if (created.length > 0) {
      log('Created:', GREEN);
      for (const file of created) {
        log(`  ✓ ${file}`, DIM);
      }
    }
    
    if (updated.length > 0) {
      log('Updated:', YELLOW);
      for (const file of updated) {
        log(`  ✓ ${file}`, DIM);
      }
    }
    
    console.log('');
    log('AI assistants will now follow DECA protocol automatically.', GREEN);
    console.log('');
    log('Supported tools:', DIM);
    log('  - Cursor (.cursorrules)', DIM);
    log('  - Claude Code (CLAUDE.md)', DIM);
    log('  - Aider (.aider)', DIM);
    log('  - GitHub Copilot (.github/copilot-instructions.md)', DIM);
    console.log('');
    
  } catch (error: any) {
    log(`\n❌ Error: ${error.message}`, '\x1b[31m');
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
