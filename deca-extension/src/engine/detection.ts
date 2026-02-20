/**
 * Detection Module - DECA Engine
 *
 * Extracted from DecaEngine.ts (v0.9.1)
 * Contains all detection/analysis functions:
 * - Broken imports
 * - Orphaned files
 * - Database operations & SSOT violations
 * - External API tracking & SSOT violations
 * - Hot file detection
 * - Stale manifest detection
 */

import * as fs from 'fs';
import * as path from 'path';
import picomatch from 'picomatch';

import * as ConfigUtils from './config';
import * as ImportUtils from './imports';
import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';
import * as gitUtils from '../utils/git';

import {
  DecaConfig,
  ModuleInfo,
  ParsedManifest,
  ManifestScope,
} from '../types';
import {
  DEFAULT_HOT_FILE_THRESHOLD,
} from '../constants';

// ============================================================================
// CONSTANTS
// ============================================================================

const MAX_OWNERSHIP_PATTERN_LENGTH = 256;

// ============================================================================
// BROKEN IMPORT DETECTION
// ============================================================================

export function detectBrokenImports(workspacePath: string): Array<{
  file: string;
  specifier: string;
  resolvedAttempts: string[];
}> {
  const brokenImports: Array<{
    file: string;
    specifier: string;
    resolvedAttempts: string[];
  }> = [];

  const modules = ScannerUtils.scanModules(workspacePath);
  const config = ConfigUtils.loadConfig(workspacePath);
  const useAST = config.importExtraction === 'ast';

  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    const imports = useAST
      ? ScannerUtils.extractImportsAST(fullPath)
      : ScannerUtils.extractImports(fullPath);

    for (const specifier of imports) {
      if (!specifier.startsWith('.') && !specifier.startsWith('@/') && !specifier.startsWith('~/')) {
        continue;
      }

      const resolved = ImportUtils.resolveImport(mod.path, specifier, workspacePath);

      if (resolved === null) {
        const resolvedAttempts = ImportUtils.getResolutionAttempts(mod.path, specifier);

        brokenImports.push({
          file: mod.path,
          specifier,
          resolvedAttempts
        });
      }
    }
  }

  return brokenImports;
}

// ============================================================================
// ORPHANED FILE DETECTION
// ============================================================================

export function detectOrphanedFiles(workspacePath: string): string[] {
  const config = ConfigUtils.loadConfig(workspacePath);
  const orphanConfig = config.orphanDetection;

  if (orphanConfig?.enabled === false) {
    return [];
  }

  const modules = ScannerUtils.scanModules(workspacePath);
  const importedBy = ImportUtils.buildImportedByGraph(workspacePath, modules, (fullPath) => ScannerUtils.extractImports(fullPath));
  const excludePatterns = orphanConfig?.excludePatterns || [];

  const testPatterns = [
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
    '**/__tests__/**',
    '**/__mocks__/**'
  ];

  const orphans: string[] = [];

  for (const mod of modules) {
    const filePath = mod.path;

    const isExcluded = excludePatterns.some(pattern =>
      ConfigUtils.matchGlob(filePath, pattern)
    );
    if (isExcluded) continue;

    const isTestFile = testPatterns.some(pattern =>
      ConfigUtils.matchGlob(filePath, pattern)
    );
    if (isTestFile) continue;

    const importers = importedBy.get(filePath);
    if (!importers || importers.size === 0) {
      orphans.push(filePath);
    }
  }

  return orphans.sort();
}

// ============================================================================
// DATABASE OPERATIONS
// ============================================================================

export function extractDatabaseOperations(
  content: string,
  patterns: { rpc: string; table: string; invoke: string }
): { rpc: string[]; table: string[]; invoke: string[] } {
  const matchAll = (pattern: string, text: string): string[] => {
    try {
      const regex = new RegExp(pattern, 'g');
      const matches: string[] = [];
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match[1]) {
          matches.push(match[1]);
        }
      }
      return [...new Set(matches)];
    } catch {
      return [];
    }
  };

  return {
    rpc: matchAll(patterns.rpc, content),
    table: matchAll(patterns.table, content),
    invoke: matchAll(patterns.invoke, content)
  };
}

export function buildDatabaseOperationsMap(workspacePath: string): Map<string, { rpc: string[]; table: string[]; invoke: string[] }> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const dbTracking = config.databaseTracking;

  if (!dbTracking?.enabled) {
    return new Map();
  }

  const patterns = dbTracking.patterns;
  const modules = ScannerUtils.scanModules(workspacePath);
  const opsMap = new Map<string, { rpc: string[]; table: string[]; invoke: string[] }>();

  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const ops = extractDatabaseOperations(content, patterns);

      if (ops.rpc.length > 0 || ops.table.length > 0 || ops.invoke.length > 0) {
        opsMap.set(mod.path, ops);
      }
    } catch {
      // Skip unreadable files
    }
  }

  return opsMap;
}

// ============================================================================
// OWNERSHIP MATCHING
// ============================================================================

export function fileMatchesOwnership(filePath: string, ownerPattern: string): boolean {
  if (!ownerPattern || ownerPattern.length > MAX_OWNERSHIP_PATTERN_LENGTH) {
    console.warn(
      `[DECA] Ownership pattern rejected: ${ownerPattern ? 'exceeds max length' : 'empty pattern'} ` +
      `(max: ${MAX_OWNERSHIP_PATTERN_LENGTH} chars)`
    );
    return false;
  }

  try {
    const isMatch = picomatch(ownerPattern, {
      matchBase: false,
      posix: true,
      strictBrackets: true
    });
    return isMatch(filePath);
  } catch (error) {
    console.warn(
      `[DECA] Failed to compile ownership pattern "${ownerPattern}": ${error instanceof Error ? error.message : 'unknown error'}`
    );
    return false;
  }
}

export function getResourceOwner(
  config: DecaConfig,
  resourceType: 'tables' | 'rpc' | 'apis',
  resourceName: string
): string | undefined {
  const ownership = config.ownership || [];
  for (const decl of ownership) {
    const resources = decl[resourceType];
    if (resources && resources.includes(resourceName)) {
      return decl.owner;
    }
  }
  return undefined;
}

// ============================================================================
// SSOT VIOLATION DETECTION
// ============================================================================

export function detectSSOTViolations(workspacePath: string): Array<{
  operationType: 'rpc' | 'table' | 'invoke';
  operationName: string;
  files: string[];
  owner?: string;
  violators?: string[];
}> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const opsMap = buildDatabaseOperationsMap(workspacePath);
  const violations: Array<{
    operationType: 'rpc' | 'table' | 'invoke';
    operationName: string;
    files: string[];
    owner?: string;
    violators?: string[];
  }> = [];

  const index = new Map<string, string[]>();

  for (const [filePath, ops] of opsMap) {
    for (const rpc of ops.rpc) {
      const key = `rpc:${rpc}`;
      if (!index.has(key)) index.set(key, []);
      index.get(key)!.push(filePath);
    }
    for (const table of ops.table) {
      const key = `table:${table}`;
      if (!index.has(key)) index.set(key, []);
      index.get(key)!.push(filePath);
    }
    for (const invoke of ops.invoke) {
      const key = `invoke:${invoke}`;
      if (!index.has(key)) index.set(key, []);
      index.get(key)!.push(filePath);
    }
  }

  for (const [key, files] of index) {
    if (files.length > 1) {
      const [type, name] = key.split(':');
      const resourceType = type === 'table' ? 'tables' : type as 'rpc';

      const owner = getResourceOwner(config, resourceType, name);

      if (owner) {
        const violators = files.filter(f => !fileMatchesOwnership(f, owner));

        if (violators.length > 0) {
          violations.push({
            operationType: type as 'rpc' | 'table' | 'invoke',
            operationName: name,
            files: files.sort(),
            owner,
            violators: violators.sort()
          });
        }
      } else {
        violations.push({
          operationType: type as 'rpc' | 'table' | 'invoke',
          operationName: name,
          files: files.sort()
        });
      }
    }
  }

  return violations.sort((a, b) =>
    `${a.operationType}:${a.operationName}`.localeCompare(`${b.operationType}:${b.operationName}`)
  );
}

// ============================================================================
// STALE MANIFEST DETECTION
// ============================================================================

export function detectStaleManifests(workspacePath: string): Array<{
  manifestPath: string;
  missingPaths: string[];
}> {
  const staleManifests: Array<{
    manifestPath: string;
    missingPaths: string[];
  }> = [];

  const contextFiles = ManifestUtils.findContextFiles(workspacePath);

  for (const manifestFullPath of contextFiles) {
    try {
      const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
      const manifest = ManifestUtils.parseYaml(manifestContent) as ParsedManifest;
      const manifestRelPath = path.relative(workspacePath, manifestFullPath).replace(/\\/g, '/');
      const missingPaths: string[] = [];

      if (manifest.module?.path) {
        const modulePath = manifest.module.path.replace(/\/$/, '');
        const fullModulePath = path.join(workspacePath, modulePath);

        const scope = ManifestUtils.getManifestScope(manifest);
        if (scope === 'directory') {
          if (!fs.existsSync(fullModulePath) || !fs.statSync(fullModulePath).isDirectory()) {
            missingPaths.push(modulePath);
          }
        } else {
          if (!fs.existsSync(fullModulePath)) {
            missingPaths.push(modulePath);
          }
        }
      }

      if (manifest.module?.files && Array.isArray(manifest.module.files)) {
        const basePath = manifest.module?.path?.replace(/\/$/, '') || '';

        for (const file of manifest.module.files) {
          const filePath = basePath ? path.join(basePath, file) : file;
          const fullFilePath = path.join(workspacePath, filePath);

          if (!fs.existsSync(fullFilePath)) {
            missingPaths.push(filePath.replace(/\\/g, '/'));
          }
        }
      }

      if (manifest.modules && Array.isArray(manifest.modules)) {
        for (const mod of manifest.modules) {
          if (mod.path) {
            const fullFilePath = path.join(workspacePath, mod.path);
            if (!fs.existsSync(fullFilePath)) {
              missingPaths.push(mod.path);
            }
          }
        }
      }

      if (missingPaths.length > 0) {
        staleManifests.push({
          manifestPath: manifestRelPath,
          missingPaths
        });
      }
    } catch {
      // Skip manifests that can't be parsed
    }
  }

  return staleManifests;
}

// ============================================================================
// EXTERNAL API TRACKING
// ============================================================================

export function extractExternalApiCalls(
  content: string,
  patterns: Array<{ name: string; pattern: string }>
): Array<{ name: string; matches: string[] }> {
  const results: Array<{ name: string; matches: string[] }> = [];

  for (const { name, pattern } of patterns) {
    try {
      const regex = new RegExp(pattern, 'g');
      const matches: string[] = [];
      let match;
      while ((match = regex.exec(content)) !== null) {
        matches.push(match[1] || match[0]);
      }
      if (matches.length > 0) {
        results.push({
          name,
          matches: [...new Set(matches)]
        });
      }
    } catch {
      // Skip invalid patterns
    }
  }

  return results;
}

export function buildExternalApiCallsMap(workspacePath: string): Map<string, Array<{ name: string; matches: string[] }>> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const apiTracking = config.externalApiTracking;

  if (!apiTracking?.enabled) {
    return new Map();
  }

  const patterns = apiTracking.patterns;
  const modules = ScannerUtils.scanModules(workspacePath);
  const apiMap = new Map<string, Array<{ name: string; matches: string[] }>>();

  for (const mod of modules) {
    const fullPath = path.join(workspacePath, mod.path);
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const calls = extractExternalApiCalls(content, patterns);

      if (calls.length > 0) {
        apiMap.set(mod.path, calls);
      }
    } catch {
      // Skip unreadable files
    }
  }

  return apiMap;
}

export function detectExternalApiSSOTViolations(workspacePath: string): Array<{
  apiName: string;
  endpoint: string;
  files: string[];
}> {
  const apiMap = buildExternalApiCallsMap(workspacePath);
  const violations: Array<{
    apiName: string;
    endpoint: string;
    files: string[];
  }> = [];

  const index = new Map<string, string[]>();

  for (const [filePath, apiCalls] of apiMap) {
    for (const { name, matches } of apiCalls) {
      for (const match of matches) {
        const key = `${name}:${match}`;
        if (!index.has(key)) index.set(key, []);
        index.get(key)!.push(filePath);
      }
    }
  }

  for (const [key, files] of index) {
    if (files.length > 1) {
      const [apiName, ...endpointParts] = key.split(':');
      violations.push({
        apiName,
        endpoint: endpointParts.join(':'),
        files: files.sort()
      });
    }
  }

  return violations.sort((a, b) =>
    `${a.apiName}:${a.endpoint}`.localeCompare(`${b.apiName}:${b.endpoint}`)
  );
}

// ============================================================================
// HOT FILE DETECTION
// ============================================================================

export function detectHotFiles(workspacePath: string): Array<{
  file: string;
  importerCount: number;
  changeCount?: number;
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const threshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
  const riskConfig = config.hotFileRisk ?? {
    useChangeFrequency: true,
    changeWindowDays: 30,
    importerWeight: 0.4,
    changeWeight: 0.6
  };
  const modules = ScannerUtils.scanModules(workspacePath);
  const importedBy = ImportUtils.buildImportedByGraph(workspacePath, modules, (fullPath) => ScannerUtils.extractImports(fullPath));

  const hotFiles: Array<{
    file: string;
    importerCount: number;
    changeCount?: number;
    riskScore: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
  }> = [];

  let maxImporters = 0;
  let maxChanges = 0;
  const fileData: Array<{ file: string; importerCount: number; changeCount: number }> = [];

  for (const [file, importers] of importedBy) {
    if (importers.size >= threshold) {
      const importerCount = importers.size;
      const changeCount = riskConfig.useChangeFrequency
        ? gitUtils.getFileChangeCount(workspacePath, file, riskConfig.changeWindowDays)
        : 0;

      maxImporters = Math.max(maxImporters, importerCount);
      maxChanges = Math.max(maxChanges, changeCount);
      fileData.push({ file, importerCount, changeCount });
    }
  }

  for (const { file, importerCount, changeCount } of fileData) {
    const normalizedImporters = maxImporters > 0 ? importerCount / maxImporters : 0;
    const normalizedChanges = maxChanges > 0 ? changeCount / maxChanges : 0;

    const riskScore = riskConfig.useChangeFrequency
      ? (riskConfig.importerWeight * normalizedImporters) + (riskConfig.changeWeight * normalizedChanges)
      : normalizedImporters;

    let riskLevel: 'low' | 'medium' | 'high' | 'critical';
    if (riskScore >= 0.8) riskLevel = 'critical';
    else if (riskScore >= 0.6) riskLevel = 'high';
    else if (riskScore >= 0.4) riskLevel = 'medium';
    else riskLevel = 'low';

    hotFiles.push({
      file,
      importerCount,
      changeCount: riskConfig.useChangeFrequency ? changeCount : undefined,
      riskScore: Math.round(riskScore * 100) / 100,
      riskLevel
    });
  }

  return hotFiles.sort((a, b) => b.riskScore - a.riskScore);
}

// ============================================================================
// DIP VIOLATION DETECTION (v0.9.2)
// ============================================================================

/**
 * Detect Dependency Inversion Principle violations.
 *
 * The rule: files outside `src/engine/` must NOT import directly from
 * `src/engine/<module>`. They should go through the DecaEngine facade
 * (`src/DecaEngine.ts`) instead.
 *
 * Exceptions:
 *  - Files inside `src/engine/` can import sibling engine modules.
 *  - The facade itself (`DecaEngine.ts`) imports engine modules by design.
 *  - Barrel re-exports (`src/engine/index.ts`) are allowed.
 *  - Test files are excluded by default.
 */
export function detectDIPViolations(workspacePath: string): Array<{
  file: string;
  directImport: string;
  suggestion: string;
}> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const modules = ScannerUtils.scanModules(workspacePath);
  const useAST = config.importExtraction === 'ast';

  const violations: Array<{
    file: string;
    directImport: string;
    suggestion: string;
  }> = [];

  // Patterns for files that are ALLOWED to import engine modules directly
  const allowedPatterns = [
    /src\/engine\//,           // Engine modules can import each other
    /src\/DecaEngine\.ts$/,    // The facade itself
    /\.test\.[jt]sx?$/,        // Test files
    /\.spec\.[jt]sx?$/,        // Spec files
    /__tests__\//,             // Test directories
    /__mocks__\//,             // Mock directories
  ];

  // Pattern that identifies a direct engine import
  const engineImportPattern = /(?:\.\.\/)*engine\/(?!index)/;

  for (const mod of modules) {
    // Skip files that are allowed to import engine modules directly
    const isAllowed = allowedPatterns.some(p => p.test(mod.path));
    if (isAllowed) continue;

    const fullPath = path.join(workspacePath, mod.path);
    if (!fs.existsSync(fullPath)) continue;

    const imports = useAST
      ? ScannerUtils.extractImportsAST(fullPath)
      : ScannerUtils.extractImports(fullPath);

    for (const imp of imports) {
      if (engineImportPattern.test(imp)) {
        // Extract the module name from the import
        const moduleMatch = imp.match(/engine\/([^/]+)/);
        const moduleName = moduleMatch?.[1]?.replace(/\.[jt]sx?$/, '') ?? imp;

        violations.push({
          file: mod.path,
          directImport: imp,
          suggestion: `Import from DecaEngine facade instead of directly from engine/${moduleName}`,
        });
      }
    }
  }

  return violations.sort((a, b) => a.file.localeCompare(b.file));
}
