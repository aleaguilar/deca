/**
 * deca init - Initialize DECA in current project
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError, logWarning } from '../utils';
import { setupTaskmaster, taskmasterConfigsExist } from '../io/config';
import { generateCIWorkflow } from './ci';
import { installGitHooks } from './hooks';

export async function runInit(
  workspacePath: string, 
  skipCI: boolean = false, 
  skipHooks: boolean = false,
  enableTaskmaster: boolean = false,
  taskmasterSelfConfig: boolean = false
): Promise<void> {
  log('\nInitializing DECA...', colors.cyan);
  
  const engine = new DecaEngine();
  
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
    
    // Step 4: Setup Taskmaster integration (if --taskmaster or --taskmaster-self-config flag)
    if (enableTaskmaster || taskmasterSelfConfig) {
      const existing = taskmasterConfigsExist(workspacePath);
      const result = setupTaskmaster(workspacePath, { selfConfig: taskmasterSelfConfig });
      
      if (taskmasterSelfConfig) {
        log('  ✓ Enabled Taskmaster in deca.config.json (self-config mode)', colors.green);
        log('    → Taskmaster will manage its own config files', colors.dim);
      } else if (result.merged) {
        log('  ✓ Merged DECA settings into existing Taskmaster config', colors.green);
        log('  ✓ Enabled Taskmaster in deca.config.json', colors.green);
      } else {
        log('  ✓ Created .taskmaster/config.json (uses env vars)', colors.green);
        log('  ✓ Created .mcp.json (uses env vars)', colors.green);
        log('  ✓ Enabled Taskmaster in deca.config.json', colors.green);
      }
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
    if (enableTaskmaster && !taskmasterSelfConfig) {
      log('  • .taskmaster/config.json — Taskmaster configuration', colors.dim);
      log('  • .mcp.json — MCP server configuration', colors.dim);
    }
    if (taskmasterSelfConfig) {
      log('  • deca.config.json updated — Taskmaster enabled (self-config mode)', colors.dim);
    }
    
    // Show env var instructions if Taskmaster enabled
    if (enableTaskmaster || taskmasterSelfConfig) {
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
    
    if (!enableTaskmaster && !taskmasterSelfConfig) {
      console.log('');
      log('💡 Enable Taskmaster later with: deca init --taskmaster', colors.dim);
      log('   Or let Taskmaster manage its own config: deca init --taskmaster-self-config', colors.dim);
    }
    
  } catch (err: any) {
    logError(`Initialization failed: ${err.message}`);
    process.exit(1);
  }
}

