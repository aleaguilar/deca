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

## 🗄️ MIGRATION PROTOCOL (MANDATORY)

Before proposing ANY database schema change (add/rename/remove/modify field):

### Step 1: Run Impact Analysis
\`\`\`bash
deca impact <table>.<field>
# Example: deca impact users.email
\`\`\`

### Step 2: Include Results in Your Response
Always show:
- Files affected (reads and writes)
- Risk level (LOW/MEDIUM/HIGH/CRITICAL)
- Suggested update order

### Step 3: If Risk is HIGH or CRITICAL
- Propose migration in phases
- List breaking changes explicitly
- Suggest safe migration pattern (dual-write → update reads → remove old)

### Step 4: NEVER Propose Migration Without Impact Analysis
If you're about to suggest a schema change, STOP and run:
\`\`\`bash
deca impact <table>.<field>
\`\`\`

### Safe Migration Pattern
\`\`\`
1. Add new field (e.g., users.primary_email)
2. Dual-write to both fields
3. Update all reads to use new field (use impact analysis to find them)
4. Remove old field
\`\`\`

## 🚨 MIGRATION AUTO-DETECTION (CRITICAL)

### Keywords That REQUIRE Impact Analysis BEFORE Proceeding

If you are about to write ANY of these, **STOP** and run \`deca impact\` FIRST:

#### SQL Keywords:
- ALTER TABLE, ADD COLUMN, DROP COLUMN, RENAME COLUMN
- CREATE TABLE, DROP TABLE
- MODIFY, CHANGE
- ADD INDEX, DROP INDEX

#### ORM/Framework Keywords:
- schema.prisma changes (model, field additions/removals)
- createTable, dropTable, addColumn, removeColumn
- migration file creation
- .create(), .drop(), .alter() on tables

#### File Patterns (Any file in these paths):
- \`/migrations/\`, \`/db/migrate/\`
- \`*.migration.ts\`, \`*.migration.js\`
- \`schema.prisma\`, \`schema.sql\`
- \`supabase/migrations/*\`

### Auto-Check Protocol

**BEFORE writing ANY response that mentions database changes:**

1. Ask yourself: "Am I suggesting a schema change?"
2. If YES → Run \`deca impact <table>.<field>\` FIRST
3. Wait for results before proceeding
4. Include the impact analysis in your response
5. If you forgot → STOP and say:
   
   "⚠️ I should run impact analysis first. Let me check..."
   
   Then run the analysis.

### Self-Check Examples

❌ **BAD** - Proposing without impact analysis:
\`\`\`
"Let's rename users.email to users.primary_email..."
[proceeds to show code without impact analysis]
\`\`\`

✅ **GOOD** - Always analyze first:
\`\`\`
"I need to analyze the impact of this change first.

$ deca impact users.email

📖 READ BY (5 locations):
   ├── getUserByEmail() in src/auth/service.ts:42
   ├── sendWelcomeEmail() in src/email/sender.ts:18
   ...

🚨 RISK LEVEL: HIGH

Based on this analysis, here's my phased migration plan..."
\`\`\`

### Migration Trigger Words (Be Alert!)

When you see these words in user requests, enable migration mode:
- "rename", "change field", "update column"
- "add field", "new column", "extend schema"
- "remove", "delete field", "drop column"
- "migrate", "migration", "schema change"
- "refactor database", "update model"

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

  return `# ═══════════════════════════════════════════════════════════════════════════
# DECA PROTOCOL (Auto-generated - Do not edit this section)
# Regenerate with: npm run deca:rules
# ═══════════════════════════════════════════════════════════════════════════

## This project uses DECA (Double-Entry Coding Architecture)

All code changes must be tracked and verified.

### Architecture: ${profile.type} (${profile.pattern})

### Before ANY Code Changes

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

### Modules

${moduleList}

### Cross-Module Rules

${crossModuleRules.map(r => 
  `- ${r.from} → cannot import ${r.cannot_import?.join(', ') || r.cannotImport?.join(', ')}`
).join('\n') || 'None defined.'}

### Commands

- \`npm run deca:taskmaster "request"\` - Plan tasks, get session ID
- \`npm run deca:reconcile\` - Verify changes
- \`npm run deca:reconcile:fix\` - Fix journals

### 🗄️ Migration Protocol

**BEFORE any database schema change:**
1. Run \`deca impact <table>.<field>\`
2. Include results in your response
3. If HIGH/CRITICAL risk → propose phased migration
4. NEVER propose migration without impact analysis

### 🚨 Migration Auto-Detection

**Trigger Words** - When you see these, STOP and run impact analysis:
- "rename", "change field", "update column"
- "add field", "new column", "extend schema"
- "remove", "delete field", "drop column"
- "migrate", "migration", "schema change"

**SQL Keywords** - NEVER write these without impact analysis:
- ALTER TABLE, ADD/DROP/RENAME COLUMN
- CREATE/DROP TABLE

**File Patterns** - Flag these immediately:
- \`/migrations/\`, schema.prisma, *.migration.ts

**Self-Check**: "Am I suggesting a schema change?" → If YES, run \`deca impact\` FIRST.

# ═══════════════════════════════════════════════════════════════════════════
# END DECA PROTOCOL
# ═══════════════════════════════════════════════════════════════════════════

`;
}

// ============================================================================
// GENERATE AIDER RULES
// ============================================================================

function generateAiderRules(
  profile: ArchitectureProfile,
  modules: ModuleInfo[]
): string {
  return `# ═══════════════════════════════════════════════════════════════════════════
# DECA PROTOCOL (Auto-generated - Do not edit this section)
# Regenerate with: npm run deca:rules
# ═══════════════════════════════════════════════════════════════════════════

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

# MIGRATION PROTOCOL:
# Before ANY database schema change:
# 1. Run: deca impact <table>.<field>
# 2. Include results in response
# 3. If HIGH/CRITICAL risk: propose phased migration
# NEVER propose migration without impact analysis

# MIGRATION AUTO-DETECTION:
# Trigger words: rename, change field, add field, remove, delete field, migrate
# SQL keywords: ALTER TABLE, ADD/DROP/RENAME COLUMN, CREATE/DROP TABLE
# File patterns: /migrations/, schema.prisma, *.migration.ts
# Self-check: "Am I suggesting a schema change?" → Run deca impact FIRST

# ═══════════════════════════════════════════════════════════════════════════
# END DECA PROTOCOL
# ═══════════════════════════════════════════════════════════════════════════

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

## Migration Protocol

Before ANY database schema change (add/rename/remove field):
1. Run \`deca impact <table>.<field>\`
2. Include impact analysis results in your response
3. If risk is HIGH/CRITICAL, propose phased migration
4. NEVER propose a migration without showing impact analysis first

## Migration Auto-Detection

**Trigger Words**: rename, change field, add field, remove, delete field, migrate
**SQL Keywords**: ALTER TABLE, ADD/DROP/RENAME COLUMN, CREATE/DROP TABLE
**File Patterns**: /migrations/, schema.prisma, *.migration.ts
**Self-Check**: "Am I suggesting a schema change?" → Run \`deca impact\` FIRST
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
  
  // Generate CLAUDE.md - PREPEND to existing
  const claudeMdPath = path.join(projectRoot, 'CLAUDE.md');
  const claudeDecaBlock = generateClaudeMd(profile, modules, crossModuleRules);
  
  let existingClaude = '';
  if (fs.existsSync(claudeMdPath)) {
    existingClaude = fs.readFileSync(claudeMdPath, 'utf-8');
    
    // Remove any existing DECA block
    const decaStartMarker = '# ═══════════════════════════════════════════════════════════════════════════\n# DECA PROTOCOL';
    const decaEndMarker = '# END DECA PROTOCOL\n# ═══════════════════════════════════════════════════════════════════════════';
    
    const startIdx = existingClaude.indexOf(decaStartMarker);
    const endIdx = existingClaude.indexOf(decaEndMarker);
    
    if (startIdx !== -1 && endIdx !== -1) {
      existingClaude = existingClaude.substring(0, startIdx) + 
                       existingClaude.substring(endIdx + decaEndMarker.length);
      existingClaude = existingClaude.trim();
    }
    
    updated.push('CLAUDE.md');
  } else {
    created.push('CLAUDE.md');
  }
  
  const newClaudeContent = existingClaude 
    ? claudeDecaBlock + '\n' + existingClaude 
    : claudeDecaBlock;
  
  fs.writeFileSync(claudeMdPath, newClaudeContent);
  
  // Generate .aider - PREPEND to existing
  const aiderPath = path.join(projectRoot, '.aider');
  const aiderDecaBlock = generateAiderRules(profile, modules);
  
  let existingAider = '';
  if (fs.existsSync(aiderPath)) {
    existingAider = fs.readFileSync(aiderPath, 'utf-8');
    
    // Remove any existing DECA block
    const decaStartMarker = '# ═══════════════════════════════════════════════════════════════════════════\n# DECA PROTOCOL';
    const decaEndMarker = '# END DECA PROTOCOL\n# ═══════════════════════════════════════════════════════════════════════════';
    
    const startIdx = existingAider.indexOf(decaStartMarker);
    const endIdx = existingAider.indexOf(decaEndMarker);
    
    if (startIdx !== -1 && endIdx !== -1) {
      existingAider = existingAider.substring(0, startIdx) + 
                      existingAider.substring(endIdx + decaEndMarker.length);
      existingAider = existingAider.trim();
    }
    
    updated.push('.aider');
  } else {
    created.push('.aider');
  }
  
  const newAiderContent = existingAider 
    ? aiderDecaBlock + '\n' + existingAider 
    : aiderDecaBlock;
  
  fs.writeFileSync(aiderPath, newAiderContent);
  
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
