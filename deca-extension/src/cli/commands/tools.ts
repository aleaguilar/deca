/**
 * deca tools / analyze - Analysis tools management
 */

import { spawnSync } from 'child_process';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';
import { getTaskmasterStatus, type TaskmasterStatus } from '../io/taskmaster';

export async function runToolsCheck(workspacePath: string, install: boolean): Promise<void> {
  log('\nChecking analysis tools...', colors.cyan);
  
  const engine = new DecaEngine();
  const { installed, missing } = engine.getToolStatus(workspacePath);
  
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

export async function runFullAnalysis(workspacePath: string): Promise<void> {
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

    if (!toolResults) {
      console.log('');
      logWarning('No analysis tools available. Install tools for enhanced analysis.');
      return;
    }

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

// ============================================================================
// TASKMASTER CHECK
// ============================================================================

/**
 * Check Taskmaster integration status
 */
export async function runTaskmasterCheck(workspacePath: string): Promise<void> {
  log('\n🔧 Taskmaster Integration Status', colors.cyan);
  console.log('');
  
  const status = getTaskmasterStatus(workspacePath);
  
  // Installation status
  if (status.installed) {
    log(`  ✓ Installed: v${status.version}`, colors.green);
    
    if (status.outdated) {
      logWarning(`    Outdated! Minimum recommended: v${status.minVersion}`);
      log('    Run: npm install -g task-master-ai@latest', colors.dim);
    }
  } else {
    log('  ○ Not installed (or version not detected)', colors.yellow);
    log('    Install: npm install -g task-master-ai', colors.dim);
  }
  
  console.log('');
  
  // Config files
  log('Configuration Files:', colors.bright);
  log(`  ${status.configExists ? '✓' : '○'} .taskmaster/config.json`, 
      status.configExists ? colors.green : colors.yellow);
  log(`  ${status.mcpExists ? '✓' : '○'} .mcp.json`, 
      status.mcpExists ? colors.green : colors.yellow);
  
  if (!status.configExists || !status.mcpExists) {
    log('', colors.reset);
    log('  To create config files:', colors.dim);
    log('    deca init --taskmaster', colors.dim);
    log('  Or let Taskmaster manage its own config:', colors.dim);
    log('    deca init --taskmaster-self-config', colors.dim);
  }
  
  console.log('');
  
  // DECA integration
  log('DECA Integration:', colors.bright);
  log(`  ${status.enabled ? '✓' : '○'} Enabled in deca.config.json`, 
      status.enabled ? colors.green : colors.dim);
  log(`  ${status.tasksCount} task(s) in project`, colors.dim);
  
  console.log('');
  
  // Summary and recommendations
  if (status.installed && status.configExists && status.mcpExists && status.enabled) {
    if (status.outdated) {
      logWarning('Taskmaster is configured but outdated');
    } else {
      logSuccess('Taskmaster is fully configured!');
    }
  } else {
    const missing: string[] = [];
    if (!status.installed) missing.push('install Taskmaster');
    if (!status.configExists || !status.mcpExists) missing.push('create config files');
    if (!status.enabled) missing.push('enable in deca.config.json');
    
    logInfo(`To complete setup: ${missing.join(', ')}`);
  }
}

