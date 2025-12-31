/**
 * DECA Update Checker
 * 
 * Checks npm registry for newer DECA versions with 24h caching.
 * Non-intrusive notification on deca start.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import { spawnSync } from 'child_process';
import { safeJsonParse } from '../utils/errors';

// ============================================================================
// CONSTANTS
// ============================================================================

const CACHE_DIR = '.deca/cache';
const CACHE_FILE = 'version-check.json';
const CACHE_TTL_HOURS = 24;
const REGISTRY_URL = 'https://registry.npmjs.org';
const PACKAGE_NAME = '@deca-dev/cli';

// ============================================================================
// TYPES
// ============================================================================

interface VersionCache {
  lastCheckedAt: string;
  latest: string;
}

interface UpdateCheckResult {
  current: string;
  latest: string;
  hasUpdate: boolean;
  fromCache: boolean;
}

// ============================================================================
// VERSION UTILITIES
// ============================================================================

/**
 * Parse semver string into components
 */
function parseSemver(version: string): { major: number; minor: number; patch: number } | null {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return {
    major: parseInt(match[1], 10),
    minor: parseInt(match[2], 10),
    patch: parseInt(match[3], 10)
  };
}

/**
 * Compare two semver strings
 * Returns: 1 if a > b, -1 if a < b, 0 if equal, NaN if parse fails
 */
function compareSemver(a: string, b: string): number {
  const va = parseSemver(a);
  const vb = parseSemver(b);
  
  if (!va) {
    console.debug(`[DECA update-checker] Failed to parse semver: "${a}"`);
  }
  if (!vb) {
    console.debug(`[DECA update-checker] Failed to parse semver: "${b}"`);
  }
  
  if (!va || !vb) return Number.NaN;
  
  if (va.major !== vb.major) return va.major > vb.major ? 1 : -1;
  if (va.minor !== vb.minor) return va.minor > vb.minor ? 1 : -1;
  if (va.patch !== vb.patch) return va.patch > vb.patch ? 1 : -1;
  
  return 0;
}

/**
 * Get current DECA version from package.json
 */
export function getCurrentVersion(): string {
  try {
    // Try to find package.json relative to this file
    const possiblePaths = [
      path.join(__dirname, '../../package.json'),
      path.join(__dirname, '../../../package.json'),
      path.join(process.cwd(), 'node_modules/@deca-dev/cli/package.json'),
    ];
    
    for (const pkgPath of possiblePaths) {
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        if (pkg.version) return pkg.version;
      }
    }
    
    return '0.0.0';
  } catch {
    return '0.0.0';
  }
}

// ============================================================================
// CACHE MANAGEMENT
// ============================================================================

/**
 * Get cache file path
 */
function getCachePath(workspacePath: string): string {
  return path.join(workspacePath, CACHE_DIR, CACHE_FILE);
}

/**
 * Read version cache
 */
function readCache(workspacePath: string): VersionCache | null {
  const cachePath = getCachePath(workspacePath);
  
  if (!fs.existsSync(cachePath)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(cachePath, 'utf-8');
    return safeJsonParse<VersionCache>(content, null as any, 'version cache');
  } catch {
    return null;
  }
}

/**
 * Write version cache
 */
function writeCache(workspacePath: string, cache: VersionCache): void {
  const cacheDir = path.join(workspacePath, CACHE_DIR);
  
  if (!fs.existsSync(cacheDir)) {
    fs.mkdirSync(cacheDir, { recursive: true });
  }
  
  const cachePath = getCachePath(workspacePath);
  fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2));
}

/**
 * Check if cache is still fresh (within TTL)
 */
function isCacheFresh(cache: VersionCache | null): boolean {
  if (!cache || !cache.lastCheckedAt) return false;
  
  const lastChecked = new Date(cache.lastCheckedAt);
  const now = new Date();
  const hoursSinceCheck = (now.getTime() - lastChecked.getTime()) / (1000 * 60 * 60);
  
  return hoursSinceCheck < CACHE_TTL_HOURS;
}

// ============================================================================
// REGISTRY LOOKUP
// ============================================================================

/**
 * Fetch latest version from npm registry
 */
async function fetchLatestVersion(packageName: string = PACKAGE_NAME): Promise<string | null> {
  return new Promise((resolve) => {
    const url = `${REGISTRY_URL}/${packageName}`;
    
    const req = https.get(url, { timeout: 5000 }, (res) => {
      if (res.statusCode !== 200) {
        resolve(null);
        return;
      }
      
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const pkg = JSON.parse(data);
          const latest = pkg['dist-tags']?.latest;
          resolve(latest || null);
        } catch {
          resolve(null);
        }
      });
    });
    
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

// ============================================================================
// UPDATE CHECK
// ============================================================================

/**
 * Check for updates (with caching)
 */
export async function checkForUpdates(
  workspacePath: string,
  options: { force?: boolean } = {}
): Promise<UpdateCheckResult> {
  const current = getCurrentVersion();
  
  // Check cache first (unless forced)
  if (!options.force) {
    const cache = readCache(workspacePath);
    if (isCacheFresh(cache) && cache) {
      const cmpResult = compareSemver(cache.latest, current);
      return {
        current,
        latest: cache.latest,
        hasUpdate: !Number.isNaN(cmpResult) && cmpResult > 0,
        fromCache: true
      };
    }
  }
  
  // Fetch from registry
  const latest = await fetchLatestVersion();
  
  if (!latest) {
    // Registry unavailable, use cache if exists
    const cache = readCache(workspacePath);
    if (cache?.latest) {
      const cmpResult = compareSemver(cache.latest, current);
      return {
        current,
        latest: cache.latest,
        hasUpdate: !Number.isNaN(cmpResult) && cmpResult > 0,
        fromCache: true
      };
    }
    
    // No cache, assume up to date
    return {
      current,
      latest: current,
      hasUpdate: false,
      fromCache: false
    };
  }
  
  // Update cache
  writeCache(workspacePath, {
    lastCheckedAt: new Date().toISOString(),
    latest
  });
  
  const cmpResult = compareSemver(latest, current);
  return {
    current,
    latest,
    hasUpdate: !Number.isNaN(cmpResult) && cmpResult > 0,
    fromCache: false
  };
}

// ============================================================================
// UPDATE COMMANDS
// ============================================================================

/**
 * Detect package manager from lockfiles
 */
function detectPackageManager(workspacePath: string): 'npm' | 'pnpm' | 'yarn' {
  if (fs.existsSync(path.join(workspacePath, 'pnpm-lock.yaml'))) {
    return 'pnpm';
  }
  if (fs.existsSync(path.join(workspacePath, 'yarn.lock'))) {
    return 'yarn';
  }
  return 'npm';
}

/**
 * Run the update command
 */
export function runUpdate(workspacePath: string): { success: boolean; output: string } {
  const pm = detectPackageManager(workspacePath);
  
  let cmd: string;
  let args: string[];
  
  switch (pm) {
    case 'pnpm':
      cmd = 'pnpm';
      args = ['add', '-g', `${PACKAGE_NAME}@latest`];
      break;
    case 'yarn':
      cmd = 'yarn';
      args = ['global', 'add', `${PACKAGE_NAME}@latest`];
      break;
    default:
      cmd = 'npm';
      args = ['install', '-g', `${PACKAGE_NAME}@latest`];
  }
  
  const result = spawnSync(cmd, args, {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: 'pipe'
  });
  
  return {
    success: result.status === 0,
    output: result.stdout || result.stderr || ''
  };
}

// ============================================================================
// NOTIFICATION HELPERS
// ============================================================================

/**
 * Format update notification message (single line, non-intrusive)
 */
export function formatUpdateNotification(result: UpdateCheckResult): string | null {
  if (!result.hasUpdate) return null;
  
  return `💡 DECA update available: ${result.current} → ${result.latest} (run: deca update)`;
}

/**
 * Check and print update notification if available
 * Called from deca start
 */
export async function printUpdateNotificationIfAvailable(
  workspacePath: string,
  checkUpdatesEnabled: boolean = true
): Promise<void> {
  if (!checkUpdatesEnabled) return;
  
  try {
    const result = await checkForUpdates(workspacePath);
    const notification = formatUpdateNotification(result);
    
    if (notification) {
      console.log(`\n${notification}\n`);
    }
  } catch {
    // Silent fail - don't interrupt user workflow
  }
}

