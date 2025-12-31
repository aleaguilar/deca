/**
 * DECA Engine - Configuration Module
 * Config loading, merging, and glob pattern matching
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  DecaConfig,
  DEFAULT_CONFIG,
  AUTO_DETECT_ROOTS
} from '../types';

/**
 * Load configuration from deca.config.json or auto-detect
 */
export function loadConfig(workspacePath: string): DecaConfig {
  const configPath = path.join(workspacePath, 'deca.config.json');
  
  // Try to load user config
  if (fs.existsSync(configPath)) {
    try {
      const content = fs.readFileSync(configPath, 'utf-8');
      const userConfig = JSON.parse(content);
      return mergeConfig(DEFAULT_CONFIG, userConfig);
    } catch (err: any) {
      console.error(`Invalid deca.config.json: ${err.message}`);
      // Fall through to auto-detect
    }
  }
  
  // Auto-detect source roots
  const detectedRoots = AUTO_DETECT_ROOTS.filter(root => 
    fs.existsSync(path.join(workspacePath, root))
  );
  
  if (detectedRoots.length > 0) {
    return { ...DEFAULT_CONFIG, sourceRoots: detectedRoots };
  }
  
  // Fallback to default
  return DEFAULT_CONFIG;
}

/**
 * Merge user config with defaults, handling nested objects
 */
export function mergeConfig(defaults: DecaConfig, user: Partial<DecaConfig>): DecaConfig {
  return {
    sourceRoots: user.sourceRoots || defaults.sourceRoots,
    exclude: user.exclude || defaults.exclude,
    manifestLocation: user.manifestLocation || defaults.manifestLocation,
    manifestPath: user.manifestPath,
    // v0.4.0 security options
    securityLevel: user.securityLevel || defaults.securityLevel,
    importExtraction: user.importExtraction || defaults.importExtraction,
    requireFullCoverage: user.requireFullCoverage !== undefined ? user.requireFullCoverage : defaults.requireFullCoverage,
    // v0.5.0 options - merge nested objects
    orphanDetection: user.orphanDetection 
      ? { ...defaults.orphanDetection, ...user.orphanDetection }
      : defaults.orphanDetection,
    hotFileThreshold: user.hotFileThreshold ?? defaults.hotFileThreshold,
    maxManifestAge: user.maxManifestAge ?? defaults.maxManifestAge,
    databaseTracking: user.databaseTracking
      ? { 
          enabled: user.databaseTracking.enabled ?? defaults.databaseTracking?.enabled ?? false,
          patterns: {
            rpc: user.databaseTracking.patterns?.rpc ?? defaults.databaseTracking?.patterns?.rpc ?? '',
            table: user.databaseTracking.patterns?.table ?? defaults.databaseTracking?.patterns?.table ?? '',
            invoke: user.databaseTracking.patterns?.invoke ?? defaults.databaseTracking?.patterns?.invoke ?? ''
          }
        }
      : defaults.databaseTracking,
    externalApiTracking: user.externalApiTracking
      ? { ...defaults.externalApiTracking, ...user.externalApiTracking }
      : defaults.externalApiTracking,
    sandbox: user.sandbox
      ? { ...defaults.sandbox, ...user.sandbox }
      : defaults.sandbox
  };
}

/**
 * Simple glob pattern matching
 * Supports: *, **, ?
 */
export function matchGlob(filePath: string, pattern: string): boolean {
  // Normalize path separators
  const normalizedPath = filePath.replace(/\\/g, '/');
  const normalizedPattern = pattern.replace(/\\/g, '/');
  
  // Convert glob to regex
  let regex = normalizedPattern
    // Escape special regex chars (except * and ?)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    // Handle ** (match any path including empty)
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    // Handle * (match anything except /)
    .replace(/\*/g, '[^/]*')
    // Handle ? (match single char)
    .replace(/\?/g, '.')
    // Restore globstar - match any characters including /
    .replace(/{{GLOBSTAR}}/g, '.*');
  
  // For patterns starting with **, allow matching at start
  if (normalizedPattern.startsWith('**')) {
    regex = regex.replace(/^\.\*/, '(.*)?');
  }
  
  // Try full match
  if (new RegExp(`^${regex}$`).test(normalizedPath)) {
    return true;
  }
  
  // Try suffix match for ** patterns (e.g., **/*.test.ts should match file.test.ts)
  if (normalizedPattern.startsWith('**/')) {
    const suffixPattern = normalizedPattern.slice(3); // Remove **/
    const suffixRegex = suffixPattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '.*')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '.');
    
    // Match at end of path or after /
    if (new RegExp(`(^|/)${suffixRegex}$`).test(normalizedPath)) {
      return true;
    }
  }
  
  return false;
}

