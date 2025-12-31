/**
 * deca update - Update check and installation commands
 */

import { colors, log, logSuccess, logError, logInfo, logWarning } from '../utils';
import { 
  checkForUpdates, 
  getCurrentVersion, 
  runUpdate,
  formatUpdateNotification 
} from '../update-checker';

/**
 * Check for updates
 */
export async function runUpdateCheck(
  workspacePath: string,
  options: { force?: boolean } = {}
): Promise<void> {
  log('\n🔍 Checking for DECA updates...', colors.cyan);
  
  try {
    const result = await checkForUpdates(workspacePath, { force: options.force });
    
    console.log('');
    log('Version Information:', colors.bright);
    log(`  Current:  ${result.current}`, colors.reset);
    log(`  Latest:   ${result.latest}`, result.hasUpdate ? colors.green : colors.dim);
    
    if (result.fromCache) {
      log(`  (cached)`, colors.dim);
    }
    
    console.log('');
    
    if (result.hasUpdate) {
      logInfo(`Update available! Run 'deca update' to upgrade.`);
    } else {
      logSuccess('You are running the latest version.');
    }
    
  } catch (err) {
    logError(`Failed to check for updates: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

/**
 * Run update
 */
export async function runUpdateInstall(workspacePath: string): Promise<void> {
  log('\n📦 Updating DECA...', colors.cyan);
  
  // First check if update is available
  const check = await checkForUpdates(workspacePath);
  
  if (!check.hasUpdate) {
    logInfo(`Already at latest version (${check.current})`);
    return;
  }
  
  log(`  Upgrading ${check.current} → ${check.latest}`, colors.dim);
  console.log('');
  
  const result = runUpdate(workspacePath);
  
  if (result.success) {
    logSuccess(`DECA updated to ${check.latest}`);
    log('  Restart your terminal for changes to take effect.', colors.dim);
  } else {
    logError('Update failed');
    if (result.output) {
      console.log(result.output);
    }
    log('\nTry manually: npm install -g @deca-dev/cli@latest', colors.dim);
    process.exit(1);
  }
}

/**
 * Main update command router
 */
export async function runUpdateCommand(
  workspacePath: string,
  subCommand: string,
  options: { force?: boolean } = {}
): Promise<void> {
  switch (subCommand) {
    case 'check':
      await runUpdateCheck(workspacePath, options);
      break;
    
    case 'install':
    case '':
    case undefined:
      await runUpdateInstall(workspacePath);
      break;
    
    default:
      log('\n📦 DECA Update Commands', colors.cyan);
      console.log('');
      log('  deca update           Install latest version', colors.reset);
      log('  deca update check     Check for available updates', colors.reset);
      console.log('');
      log('Options:', colors.dim);
      log('  --force               Bypass cache and check registry', colors.dim);
  }
}

