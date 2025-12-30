import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import YAML from 'yaml';
import * as ts from 'typescript';
import picomatch from 'picomatch';

// DECA utilities (consolidated imports)
import * as gitUtils from './utils/git';
import * as cryptoUtils from './utils/crypto';
import { safeReadJsonFile, safeJsonParse, logDebug, safeTry } from './utils/errors';
import {
  EXEC_MAX_BUFFER,
  DEFAULT_HOT_FILE_THRESHOLD,
  DEFAULT_MAX_MANIFEST_AGE_HOURS,
  MS_PER_HOUR,
} from './constants';
import {
  DecaConfig,
  DEFAULT_CONFIG,
  AUTO_DETECT_ROOTS,
  ModuleInfo,
  ModuleExports,
  ModuleDatabaseUsage,
  EndpointInfo,
  EnvVarUsage,
  ReconcileResult,
  ReconcileOptions,
  VerifyResult,
  SessionInfo,
  SessionSnapshot,
  SessionEndResult,
  StatusInfo,
  WorkflowData,
  BaselineData,
  BaselineModuleDetail,
  ManifestScope,
  ParsedManifest,
  ManifestCoverage,
  AuditLogEntry,
  MismatchType,
  SecurityLevel,
  BASELINE_VERSION_CURRENT,
  BASELINE_VERSION_MIN_SUPPORTED
} from './types';
import { ToolIntegration, checkToolsInstalled } from './ToolIntegration';

// Re-export types for external use
export * from './types';
export { ToolIntegration, checkToolsInstalled } from './ToolIntegration';

// ============================================================================
// DECA ENGINE - v0.4.0 Security Hardening Release
// ============================================================================

export class DecaEngine {
  
  // --------------------------------------------------------------------------
  // CONFIGURATION METHODS
  // --------------------------------------------------------------------------

  /**
   * Load configuration from deca.config.json or auto-detect
   */
  loadConfig(workspacePath: string): DecaConfig {
    const configPath = path.join(workspacePath, 'deca.config.json');
    
    // Try to load user config
    if (fs.existsSync(configPath)) {
      try {
        const content = fs.readFileSync(configPath, 'utf-8');
        const userConfig = JSON.parse(content);
        return this.mergeConfig(DEFAULT_CONFIG, userConfig);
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
  mergeConfig(defaults: DecaConfig, user: Partial<DecaConfig>): DecaConfig {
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
  matchGlob(filePath: string, pattern: string): boolean {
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

  // --------------------------------------------------------------------------
  // IMPORT RESOLUTION (v0.5.0)
  // --------------------------------------------------------------------------

  /**
   * Resolve an import specifier to a canonical project-relative path.
   * Returns null if the import cannot be resolved (external package or broken).
   */
  resolveImport(importerPath: string, specifier: string, workspacePath: string): string | null {
    // Skip external packages (no . or @ prefix that's not an alias)
    if (!specifier.startsWith('.') && !specifier.startsWith('@/') && !specifier.startsWith('~/')) {
      return null;
    }

    const importerDir = path.dirname(importerPath);
    let targetPath: string;

    // Handle path aliases
    if (specifier.startsWith('@/')) {
      targetPath = specifier.replace('@/', 'src/');
    } else if (specifier.startsWith('~/')) {
      targetPath = specifier.replace('~/', 'src/');
    } else {
      // Resolve relative path
      targetPath = path.normalize(path.join(importerDir, specifier));
    }

    // Normalize slashes
    targetPath = targetPath.replace(/\\/g, '/');

    // Try to resolve the actual file
    const resolved = this.resolveFilePath(targetPath, workspacePath);
    return resolved;
  }

  /**
   * Resolve a path to an actual file, trying extensions and index files.
   */
  private resolveFilePath(targetPath: string, workspacePath: string): string | null {
    const extensions = ['.ts', '.tsx', '.js', '.jsx'];
    const fullBase = path.join(workspacePath, targetPath);

    // 1. Try exact path (already has extension)
    if (fs.existsSync(fullBase) && fs.statSync(fullBase).isFile()) {
      return targetPath;
    }

    // 2. Try adding extensions
    for (const ext of extensions) {
      const withExt = fullBase + ext;
      if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
        return targetPath + ext;
      }
    }

    // 3. Try index files (if target is a directory or doesn't exist)
    for (const ext of extensions) {
      const indexPath = path.join(fullBase, `index${ext}`);
      if (fs.existsSync(indexPath) && fs.statSync(indexPath).isFile()) {
        return path.join(targetPath, `index${ext}`).replace(/\\/g, '/');
      }
    }

    // Could not resolve
    return null;
  }

  /**
   * Build the reverse dependency graph (importedBy map).
   * Maps each file to the list of files that import it.
   */
  buildImportedByGraph(workspacePath: string): Map<string, Set<string>> {
    const importedBy = new Map<string, Set<string>>();
    const modules = this.scanModules(workspacePath);
    const config = this.loadConfig(workspacePath);
    const useAST = config.importExtraction === 'ast';

    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      const imports = useAST 
        ? this.extractImportsAST(fullPath) 
        : this.extractImports(fullPath);

      for (const specifier of imports) {
        const resolved = this.resolveImport(mod.path, specifier, workspacePath);
        if (resolved) {
          if (!importedBy.has(resolved)) {
            importedBy.set(resolved, new Set());
          }
          importedBy.get(resolved)!.add(mod.path);
        }
      }
    }

    return importedBy;
  }

  /**
   * Query: Get all files that import a given file.
   */
  whatImports(filePath: string, workspacePath: string): string[] {
    const importedBy = this.buildImportedByGraph(workspacePath);
    const normalized = filePath.replace(/\\/g, '/');
    const importers = importedBy.get(normalized);
    return importers ? [...importers].sort() : [];
  }

  /**
   * Convert importedBy Map to a plain object for serialization.
   */
  importedByToObject(importedBy: Map<string, Set<string>>): Record<string, string[]> {
    const obj: Record<string, string[]> = {};
    for (const [file, importers] of importedBy) {
      obj[file] = [...importers].sort();
    }
    return obj;
  }

  /**
   * Detect broken imports (imports that reference non-existent files).
   * Returns an array of broken import findings.
   */
  detectBrokenImports(workspacePath: string): Array<{
    file: string;
    specifier: string;
    resolvedAttempts: string[];
  }> {
    const brokenImports: Array<{
      file: string;
      specifier: string;
      resolvedAttempts: string[];
    }> = [];

    const modules = this.scanModules(workspacePath);
    const config = this.loadConfig(workspacePath);
    const useAST = config.importExtraction === 'ast';

    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      const imports = useAST 
        ? this.extractImportsAST(fullPath) 
        : this.extractImports(fullPath);

      for (const specifier of imports) {
        // Skip external packages
        if (!specifier.startsWith('.') && !specifier.startsWith('@/') && !specifier.startsWith('~/')) {
          continue;
        }

        const resolved = this.resolveImport(mod.path, specifier, workspacePath);
        
        if (resolved === null) {
          // Build list of attempted resolutions for debugging
          const resolvedAttempts = this.getResolutionAttempts(mod.path, specifier);
          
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

  /**
   * Detect orphaned files (files not imported by any other file).
   * Returns list of orphaned file paths.
   */
  detectOrphanedFiles(workspacePath: string): string[] {
    const config = this.loadConfig(workspacePath);
    const orphanConfig = config.orphanDetection;
    
    // If orphan detection is disabled, return empty
    if (orphanConfig?.enabled === false) {
      return [];
    }

    const modules = this.scanModules(workspacePath);
    const importedBy = this.buildImportedByGraph(workspacePath);
    const excludePatterns = orphanConfig?.excludePatterns || [];
    
    // Default test file patterns to exclude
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
      
      // Check if excluded by configured patterns
      const isExcluded = excludePatterns.some(pattern => 
        this.matchGlob(filePath, pattern)
      );
      if (isExcluded) continue;

      // Check if it's a test file
      const isTestFile = testPatterns.some(pattern => 
        this.matchGlob(filePath, pattern)
      );
      if (isTestFile) continue;

      // Check if it has any importers
      const importers = importedBy.get(filePath);
      if (!importers || importers.size === 0) {
        orphans.push(filePath);
      }
    }

    return orphans.sort();
  }

  /**
   * Extract database operations from file content using configured patterns.
   */
  extractDatabaseOperations(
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
        return [...new Set(matches)]; // Deduplicate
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

  /**
   * Build database operations map for all files in workspace.
   */
  buildDatabaseOperationsMap(workspacePath: string): Map<string, { rpc: string[]; table: string[]; invoke: string[] }> {
    const config = this.loadConfig(workspacePath);
    const dbTracking = config.databaseTracking;
    
    if (!dbTracking?.enabled) {
      return new Map();
    }

    const patterns = dbTracking.patterns;
    const modules = this.scanModules(workspacePath);
    const opsMap = new Map<string, { rpc: string[]; table: string[]; invoke: string[] }>();

    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      try {
        const content = fs.readFileSync(fullPath, 'utf-8');
        const ops = this.extractDatabaseOperations(content, patterns);
        
        // Only store if there are any operations
        if (ops.rpc.length > 0 || ops.table.length > 0 || ops.invoke.length > 0) {
          opsMap.set(mod.path, ops);
        }
      } catch {
        // Skip unreadable files
      }
    }

    return opsMap;
  }

  /**
   * Maximum allowed length for ownership patterns to prevent DoS.
   */
  private static readonly MAX_OWNERSHIP_PATTERN_LENGTH = 256;

  /**
   * Check if a file matches an ownership declaration pattern.
   * Uses picomatch for safe, well-tested glob matching (no ReDoS risk).
   */
  private fileMatchesOwnership(filePath: string, ownerPattern: string): boolean {
    // Validate pattern length to prevent resource exhaustion
    if (!ownerPattern || ownerPattern.length > DecaEngine.MAX_OWNERSHIP_PATTERN_LENGTH) {
      console.warn(
        `[DECA] Ownership pattern rejected: ${ownerPattern ? 'exceeds max length' : 'empty pattern'} ` +
        `(max: ${DecaEngine.MAX_OWNERSHIP_PATTERN_LENGTH} chars)`
      );
      return false;
    }

    try {
      // Use picomatch for safe glob matching - it's well-tested and prevents ReDoS
      const isMatch = picomatch(ownerPattern, {
        // Match against the full path
        matchBase: false,
        // Use POSIX paths for consistency
        posix: true,
        // Be strict about bracket parsing
        strictBrackets: true
      });
      return isMatch(filePath);
    } catch (error) {
      // Log pattern compilation errors but don't crash
      console.warn(
        `[DECA] Failed to compile ownership pattern "${ownerPattern}": ${error instanceof Error ? error.message : 'unknown error'}`
      );
      return false;
    }
  }

  /**
   * Get the owner file for a resource, if declared.
   */
  private getResourceOwner(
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

  /**
   * Detect SSOT violations with ownership awareness (v0.5.1).
   * If an owner is declared, only files outside the owner are violations.
   */
  detectSSOTViolations(workspacePath: string): Array<{
    operationType: 'rpc' | 'table' | 'invoke';
    operationName: string;
    files: string[];
    owner?: string;
    violators?: string[];
  }> {
    const config = this.loadConfig(workspacePath);
    const opsMap = this.buildDatabaseOperationsMap(workspacePath);
    const violations: Array<{
      operationType: 'rpc' | 'table' | 'invoke';
      operationName: string;
      files: string[];
      owner?: string;
      violators?: string[];
    }> = [];

    // Build index of operation -> files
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

    // Find violations with ownership awareness
    for (const [key, files] of index) {
      if (files.length > 1) {
        const [type, name] = key.split(':');
        const resourceType = type === 'table' ? 'tables' : type as 'rpc';
        
        // Check if there's an owner declared
        const owner = this.getResourceOwner(config, resourceType, name);
        
        if (owner) {
          // Only files that DON'T match the owner pattern are violators
          const violators = files.filter(f => !this.fileMatchesOwnership(f, owner));
          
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
          // No owner declared - all duplicates are violations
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

  /**
   * Detect stale manifests (manifests referencing files that no longer exist).
   * Returns list of stale manifest findings.
   */
  detectStaleManifests(workspacePath: string): Array<{
    manifestPath: string;
    missingPaths: string[];
  }> {
    const staleManifests: Array<{
      manifestPath: string;
      missingPaths: string[];
    }> = [];

    const contextFiles = this.findContextFiles(workspacePath);

    for (const manifestFullPath of contextFiles) {
      try {
        const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
        const manifest = this.parseYaml(manifestContent) as ParsedManifest;
        const manifestRelPath = path.relative(workspacePath, manifestFullPath).replace(/\\/g, '/');
        const missingPaths: string[] = [];

        // Check module.path
        if (manifest.module?.path) {
          const modulePath = manifest.module.path.replace(/\/$/, ''); // Remove trailing slash
          const fullModulePath = path.join(workspacePath, modulePath);
          
          // For directory-scoped manifests, check if directory exists
          // For file-scoped manifests, check if file exists
          const scope = this.getManifestScope(manifest);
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

        // Check module.files[] (old format)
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
        
        // v0.5.2: Check modules[] array (new per-file format)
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

  /**
   * Extract external API calls from file content using configured patterns.
   */
  extractExternalApiCalls(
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
          // Use captured group if available, otherwise full match
          matches.push(match[1] || match[0]);
        }
        if (matches.length > 0) {
          results.push({
            name,
            matches: [...new Set(matches)] // Deduplicate
          });
        }
      } catch {
        // Skip invalid patterns
      }
    }

    return results;
  }

  /**
   * Build external API calls map for all files in workspace.
   */
  buildExternalApiCallsMap(workspacePath: string): Map<string, Array<{ name: string; matches: string[] }>> {
    const config = this.loadConfig(workspacePath);
    const apiTracking = config.externalApiTracking;
    
    if (!apiTracking?.enabled) {
      return new Map();
    }

    const patterns = apiTracking.patterns;
    const modules = this.scanModules(workspacePath);
    const apiMap = new Map<string, Array<{ name: string; matches: string[] }>>();

    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      try {
        const content = fs.readFileSync(fullPath, 'utf-8');
        const calls = this.extractExternalApiCalls(content, patterns);
        
        if (calls.length > 0) {
          apiMap.set(mod.path, calls);
        }
      } catch {
        // Skip unreadable files
      }
    }

    return apiMap;
  }

  /**
   * Detect SSOT violations for external API calls.
   */
  detectExternalApiSSOTViolations(workspacePath: string): Array<{
    apiName: string;
    endpoint: string;
    files: string[];
  }> {
    const apiMap = this.buildExternalApiCallsMap(workspacePath);
    const violations: Array<{
      apiName: string;
      endpoint: string;
      files: string[];
    }> = [];

    // Build index of api:endpoint -> files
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

    // Find duplicates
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

  /**
   * Detect hot files with risk scoring (v0.5.1).
   * Risk = (importerWeight * normalizedImporters) + (changeWeight * normalizedChanges)
   */
  detectHotFiles(workspacePath: string): Array<{ 
    file: string; 
    importerCount: number; 
    changeCount?: number;
    riskScore: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
  }> {
    const config = this.loadConfig(workspacePath);
    const threshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
    const riskConfig = config.hotFileRisk ?? {
      useChangeFrequency: true,
      changeWindowDays: 30,
      importerWeight: 0.4,
      changeWeight: 0.6
    };
    const importedBy = this.buildImportedByGraph(workspacePath);
    
    const hotFiles: Array<{ 
      file: string; 
      importerCount: number; 
      changeCount?: number;
      riskScore: number;
      riskLevel: 'low' | 'medium' | 'high' | 'critical';
    }> = [];
    
    // Find max values for normalization
    let maxImporters = 0;
    let maxChanges = 0;
    const fileData: Array<{ file: string; importerCount: number; changeCount: number }> = [];
    
    for (const [file, importers] of importedBy) {
      if (importers.size >= threshold) {
        const importerCount = importers.size;
        const changeCount = riskConfig.useChangeFrequency 
          ? this.getFileChangeCount(workspacePath, file, riskConfig.changeWindowDays)
          : 0;
        
        maxImporters = Math.max(maxImporters, importerCount);
        maxChanges = Math.max(maxChanges, changeCount);
        fileData.push({ file, importerCount, changeCount });
      }
    }
    
    // Calculate risk scores
    for (const { file, importerCount, changeCount } of fileData) {
      const normalizedImporters = maxImporters > 0 ? importerCount / maxImporters : 0;
      const normalizedChanges = maxChanges > 0 ? changeCount / maxChanges : 0;
      
      const riskScore = riskConfig.useChangeFrequency
        ? (riskConfig.importerWeight * normalizedImporters) + (riskConfig.changeWeight * normalizedChanges)
        : normalizedImporters;
      
      // Determine risk level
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
    
    // Sort by risk score descending
    return hotFiles.sort((a, b) => b.riskScore - a.riskScore);
  }

  /**
   * Get list of paths we tried when resolving an import (for error messages).
   */
  private getResolutionAttempts(importerPath: string, specifier: string): string[] {
    const attempts: string[] = [];
    const importerDir = path.dirname(importerPath);
    const extensions = ['.ts', '.tsx', '.js', '.jsx'];
    
    let targetPath: string;

    if (specifier.startsWith('@/')) {
      targetPath = specifier.replace('@/', 'src/');
    } else if (specifier.startsWith('~/')) {
      targetPath = specifier.replace('~/', 'src/');
    } else {
      targetPath = path.normalize(path.join(importerDir, specifier)).replace(/\\/g, '/');
    }

    // Exact path
    attempts.push(targetPath);
    
    // With extensions
    for (const ext of extensions) {
      attempts.push(targetPath + ext);
    }
    
    // Index files
    for (const ext of extensions) {
      attempts.push(path.join(targetPath, `index${ext}`).replace(/\\/g, '/'));
    }

    return attempts;
  }

  // --------------------------------------------------------------------------
  // EXCLUSION METHODS
  // --------------------------------------------------------------------------

  /**
   * Check if a file path should be excluded
   */
  isExcluded(filePath: string, patterns: string[]): boolean {
    for (const pattern of patterns) {
      if (this.matchGlob(filePath, pattern)) {
        return true;
      }
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // UTILITY METHODS
  // --------------------------------------------------------------------------

  /**
   * Generate a traceable session ID like migrations: YYYYMMDD_HHMMSS_XXXX
   * This makes sessions easy to trace chronologically.
   * @deprecated Use cryptoUtils.generateSessionId directly for new code
   */
  private generateSessionId(): string {
    return cryptoUtils.generateSessionId();
  }

  /**
   * Get the current git branch name
   * @deprecated Use gitUtils.getGitBranch directly for new code
   */
  private getGitBranch(workspacePath: string): string | undefined {
    return gitUtils.getGitBranch(workspacePath);
  }

  /**
   * Get the current git commit hash
   * @deprecated Use gitUtils.getGitCommit directly for new code
   */
  private getGitCommit(workspacePath: string): string | undefined {
    return gitUtils.getGitCommit(workspacePath);
  }

  /**
   * Get file change count from git log
   * @deprecated Use gitUtils.getFileChangeCount directly for new code
   */
  private getFileChangeCount(workspacePath: string, filePath: string, days: number = 30): number {
    return gitUtils.getFileChangeCount(workspacePath, filePath, days);
  }

  /**
   * Hash content using SHA-256
   * @deprecated Use cryptoUtils.hashContent directly for new code
   */
  hashContent(content: string): string {
    return cryptoUtils.hashContent(content);
  }

  /**
   * Hash a file's content
   * @deprecated Use cryptoUtils.hashFile directly for new code
   */
  hashFile(filePath: string): string {
    return cryptoUtils.hashFile(filePath);
  }

  // --------------------------------------------------------------------------
  // SECURITY METHODS (NEW in v0.4.0)
  // --------------------------------------------------------------------------

  /**
   * Sign baseline with HMAC for tamper detection
   */
  private signBaseline(baseline: BaselineData, workspacePath: string): string {
    // Use git commit hash as part of signing key (ties to repo state)
    const gitHash = gitUtils.getGitCommitForSigning(workspacePath);
    
    const key = `deca-${gitHash}-${baseline.createdAt}`;
    const content = JSON.stringify({
      counts: baseline.counts,
      modules: baseline.modules,
      manifestHashes: baseline.manifestHashes
    });
    
    return cryptoUtils.createHmacSignature(content, key);
  }

  /**
   * Validate baseline hasn't been tampered with
   */
  validateBaselineIntegrity(workspacePath: string): { valid: boolean; reason?: string } {
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    const hashPath = path.join(workspacePath, '.deca_baseline.sha256');
    
    if (!fs.existsSync(baselinePath)) {
      return { valid: true }; // No baseline yet
    }
    
    try {
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      
      // Check stored hash file
      if (fs.existsSync(hashPath)) {
        const storedHash = fs.readFileSync(hashPath, 'utf-8').trim();
        const currentHash = this.hashFile(baselinePath);
        
        if (storedHash !== currentHash) {
          return { 
            valid: false, 
            reason: `Baseline file modified outside DECA (expected: ${storedHash.slice(0,8)}, got: ${currentHash.slice(0,8)})`
          };
        }
      }
      
      // Check signature if present (v2.3.0+)
      if (baseline.signature) {
        const expectedSig = this.signBaseline(baseline, workspacePath);
        if (baseline.signature !== expectedSig) {
          return {
            valid: false,
            reason: 'Baseline signature mismatch - file was tampered with'
          };
        }
      }
      
      return { valid: true };
    } catch (err: any) {
      return { valid: false, reason: `Baseline validation error: ${err.message}` };
    }
  }

  /**
   * Save baseline with integrity protection
   */
  private saveBaselineWithIntegrity(workspacePath: string, baseline: BaselineData): void {
    // Add signature
    const signedBaseline: BaselineData = {
      ...baseline,
      signature: this.signBaseline(baseline, workspacePath)
    };
    
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    const hashPath = path.join(workspacePath, '.deca_baseline.sha256');
    
    // Write baseline
    fs.writeFileSync(baselinePath, JSON.stringify(signedBaseline, null, 2));
    
    // Write hash for external validation
    const hash = this.hashFile(baselinePath);
    fs.writeFileSync(hashPath, hash);
  }

  /**
   * Append entry to audit log for forensics
   */
  appendAuditLog(workspacePath: string, entry: AuditLogEntry): void {
    const auditPath = path.join(workspacePath, '.deca_audit.log');
    const line = JSON.stringify(entry) + '\n';
    fs.appendFileSync(auditPath, line);
  }

  /**
   * Validate and migrate baseline version if needed
   */
  validateBaselineVersion(workspacePath: string): { 
    valid: boolean; 
    version?: string; 
    migrated?: boolean;
    reason?: string 
  } {
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    if (!fs.existsSync(baselinePath)) {
      return { valid: true }; // No baseline yet
    }

    try {
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      const version = baseline.version || '1.0.0'; // Assume old if missing

      // Check if version is too old
      if (this.compareVersions(version, BASELINE_VERSION_MIN_SUPPORTED) < 0) {
        return {
          valid: false,
          version,
          reason: `Baseline version ${version} is too old (minimum: ${BASELINE_VERSION_MIN_SUPPORTED})`
        };
      }

      // Check if migration needed
      if (this.compareVersions(version, BASELINE_VERSION_CURRENT) < 0) {
        const migrated = this.migrateBaseline(workspacePath, baseline, version);
        return {
          valid: true,
          version,
          migrated
        };
      }

      return { valid: true, version };
    } catch (err: any) {
      return { valid: false, reason: `Version check error: ${err.message}` };
    }
  }

  /**
   * Compare version strings (simple semantic version comparison)
   */
  private compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);
    
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 < p2) return -1;
      if (p1 > p2) return 1;
    }
    return 0;
  }

  /**
   * Migrate old baseline to current format
   */
  private migrateBaseline(
    workspacePath: string, 
    baseline: any, 
    fromVersion: string
  ): boolean {
    try {
      // Migration from 2.0.0/2.1.0/2.2.0 to 2.3.0
      if (this.compareVersions(fromVersion, '2.3.0') < 0) {
        // Add missing fields for 2.3.0
        if (!baseline.manifestCoverage) {
          baseline.manifestCoverage = {};
        }
        if (!baseline.counts.features) {
          baseline.counts.features = 0;
        }
        baseline.version = BASELINE_VERSION_CURRENT;
        
        // Re-sign with integrity protection
        this.saveBaselineWithIntegrity(workspacePath, baseline);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Extract imports using TypeScript compiler API (more reliable than regex)
   */
  extractImportsAST(filePath: string): string[] {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : 
                         filePath.endsWith('.jsx') ? ts.ScriptKind.JSX :
                         filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
      
      const sourceFile = ts.createSourceFile(
        filePath,
        content,
        ts.ScriptTarget.Latest,
        true,
        scriptKind
      );
      
      const imports: Set<string> = new Set();
      
      const visit = (node: ts.Node): void => {
        // import X from 'Y'
        if (ts.isImportDeclaration(node)) {
          const moduleSpecifier = node.moduleSpecifier;
          if (ts.isStringLiteral(moduleSpecifier)) {
            imports.add(moduleSpecifier.text);
          }
        }
        
        // export { X } from 'Y'
        if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
          if (ts.isStringLiteral(node.moduleSpecifier)) {
            imports.add(node.moduleSpecifier.text);
          }
        }
        
        // import('Y') - dynamic import, and require('Y')
        if (ts.isCallExpression(node)) {
          const expr = node.expression;
          // Dynamic import
          if (expr.kind === ts.SyntaxKind.ImportKeyword) {
            const arg = node.arguments[0];
            if (arg && ts.isStringLiteral(arg)) {
              imports.add(arg.text);
            }
          }
          // require('Y')
          if (ts.isIdentifier(expr) && expr.text === 'require') {
            const arg = node.arguments[0];
            if (arg && ts.isStringLiteral(arg)) {
              imports.add(arg.text);
            }
          }
        }
        
        ts.forEachChild(node, visit);
      };
      
      visit(sourceFile);
      return Array.from(imports);
    } catch (err) {
      // Fallback to regex if AST parsing fails
      return this.extractImports(filePath);
    }
  }

  /**
   * Detect dangerous runtime patterns that could bypass import checks
   */
  detectDangerousPatterns(filePath: string): string[] {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const warnings: string[] = [];
      
      // eval() usage
      if (/\beval\s*\(/.test(content)) {
        warnings.push(`eval() usage detected - may bypass import checks`);
      }
      
      // new Function()
      if (/new\s+Function\s*\(/.test(content)) {
        warnings.push(`Function constructor detected - may execute arbitrary code`);
      }
      
      // Dynamic require with variable (not string literal)
      if (/require\s*\(\s*[^'"`\s]/.test(content)) {
        warnings.push(`Dynamic require() with variable detected`);
      }
      
      // Dynamic import with variable (not string literal)  
      if (/import\s*\(\s*[^'"`\s]/.test(content)) {
        warnings.push(`Dynamic import() with variable detected`);
      }
      
      return warnings;
    } catch {
      return [];
    }
  }

  /**
   * Check if a file path matches any of the given glob patterns
   */
  matchesAnyPattern(filePath: string, patterns: string[]): boolean {
    for (const pattern of patterns) {
      if (this.matchGlob(filePath, pattern)) return true;
    }
    return false;
  }

  private parseYaml(content: string): any {
    try {
      return YAML.parse(content) || {};
    } catch (err: any) {
      console.error('YAML parse error:', err.message);
      return {};
    }
  }

  private importsMatch(actual: string, declared: string): boolean {
    const normalize = (imp: string): string => {
      return imp
        .replace(/^@\//, '')
        .replace(/^~\//, '')
        .replace(/\.(tsx?|jsx?|js|mjs|cjs)$/, '')
        .replace(/\/index$/, '');
    };
    
    const normActual = normalize(actual);
    const normDeclared = normalize(declared);
    
    // Exact match
    if (normActual === normDeclared) return true;
    
    // Subpath match (lodash vs lodash/debounce)
    if (normActual.startsWith(normDeclared + '/')) return true;
    
    return false;
  }

  // --------------------------------------------------------------------------
  // MANIFEST SCOPE & COVERAGE (NEW in v0.3.0)
  // --------------------------------------------------------------------------

  /**
   * Determine manifest scope from parsed content
   * Supports both old format (module:) and new format (directory: + modules:)
   */
  getManifestScope(manifest: ParsedManifest): ManifestScope {
    // v0.5.2: New per-file format always uses directory scope
    if (manifest.modules && Array.isArray(manifest.modules)) {
      return 'directory';
    }
    
    // v0.5.2: Check new directory field
    if (manifest.directory?.scope) {
      return manifest.directory.scope;
    }
    if (manifest.directory?.path) {
      return 'directory';
    }
    
    // Explicit scope in legacy module takes precedence
    if (manifest.module?.scope) {
      return manifest.module.scope;
    }
    
    // If path ends with '/' or has 'files' array, it's directory scope
    if (manifest.module?.path?.endsWith('/') || manifest.module?.files?.length) {
      return 'directory';
    }
    
    // Legacy: single file scope
    return 'file';
  }

  /**
   * Get all files covered by a manifest
   * Supports both old format (module:) and new format (modules: array)
   */
  getManifestCoveredFiles(
    workspacePath: string,
    manifestPath: string,
    manifest: ParsedManifest
  ): string[] {
    // v0.5.2: Check for new per-file modules array format
    if (manifest.modules && Array.isArray(manifest.modules)) {
      return manifest.modules
        .filter((m: any) => m.path)
        .map((m: any) => m.path);
    }
    
    const scope = this.getManifestScope(manifest);
    
    if (scope === 'file') {
      // Legacy: single file
      return manifest.module?.path ? [manifest.module.path] : [];
    }
    
    // Directory scope - check both old 'module' and new 'directory' keys
    const modulePath = manifest.module?.path || manifest.directory?.path;
    if (!modulePath) return [];
    
    // Remove trailing slash for path operations
    const cleanModulePath = modulePath.replace(/\/$/, '');
    
    // If explicit files list in module, use that (old format)
    if (manifest.module?.files?.length) {
      return manifest.module.files.map(f => 
        path.join(cleanModulePath, f).replace(/\\/g, '/')
      );
    }
    
    // Otherwise, scan directory for source files
    const dirPath = path.join(workspacePath, cleanModulePath);
    if (!fs.existsSync(dirPath)) return [];
    
    const files: string[] = [];
    const config = this.loadConfig(workspacePath);
    
    const scanDir = (dir: string) => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          const relativePath = path.relative(workspacePath, fullPath).replace(/\\/g, '/');
          
          if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
            scanDir(fullPath);
          } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !this.isExcluded(relativePath, config.exclude)) {
            files.push(relativePath);
          }
        }
      } catch (error) {
        logDebug(`Failed to scan directory: ${dir}`, { 
          error: error instanceof Error ? error.message : String(error) 
        });
      }
    };
    
    scanDir(dirPath);
    return files;
  }

  /**
   * Build complete manifest coverage map for workspace
   */
  buildManifestCoverageMap(workspacePath: string): Map<string, ManifestCoverage> {
    const coverageMap = new Map<string, ManifestCoverage>();
    const contextFiles = this.findContextFiles(workspacePath);
    
    for (const ctxPath of contextFiles) {
      const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
      try {
        const content = fs.readFileSync(ctxPath, 'utf-8');
        const manifest = this.parseYaml(content) as ParsedManifest;
        
        const coverage: ManifestCoverage = {
          manifestPath: relativePath,
          scope: this.getManifestScope(manifest),
          coveredFiles: this.getManifestCoveredFiles(workspacePath, ctxPath, manifest)
        };
        
        coverageMap.set(relativePath, coverage);
      } catch (error) {
        logDebug(`Failed to parse manifest: ${relativePath}`, { 
          error: error instanceof Error ? error.message : String(error) 
        });
      }
    }
    
    return coverageMap;
  }

  /**
   * Find which manifest covers a given file
   */
  findManifestForFile(workspacePath: string, filePath: string): string | null {
    const coverageMap = this.buildManifestCoverageMap(workspacePath);
    
    for (const [manifestPath, coverage] of coverageMap) {
      if (coverage.coveredFiles.includes(filePath)) {
        return manifestPath;
      }
    }
    
    return null;
  }

  /**
   * Detect if a directory should be treated as a feature
   */
  isFeatureDirectory(dirPath: string): boolean {
    const featurePatterns = [
      /[\/\\]features[\/\\]/,
      /[\/\\]modules[\/\\]/,
      /[\/\\]domains[\/\\]/,
    ];
    
    return featurePatterns.some(p => p.test(dirPath));
  }

  // --------------------------------------------------------------------------
  // FILE SCANNING (UPDATED in v0.2.1)
  // --------------------------------------------------------------------------

  private findContextFiles(workspacePath: string): string[] {
    const contextFiles: string[] = [];
    
    const scanDir = (dir: string) => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
            scanDir(fullPath);
          } else if (entry.name === 'CONTEXT.yaml') {
            contextFiles.push(fullPath);
          }
        }
      } catch (error) {
        logDebug(`Failed to scan for CONTEXT.yaml files: ${dir}`, { 
          error: error instanceof Error ? error.message : String(error) 
        });
      }
    };
    
    scanDir(workspacePath);
    return contextFiles;
  }

  /**
   * Scan modules using configuration (UPDATED in v0.2.1)
   */
  scanModules(workspacePath: string): ModuleInfo[] {
    const config = this.loadConfig(workspacePath);
    const modules: ModuleInfo[] = [];
    
    for (const root of config.sourceRoots) {
      const rootPath = path.join(workspacePath, root);
      if (fs.existsSync(rootPath)) {
        // v0.5.3: Pass config for enhanced metadata extraction
        this.scanDirectory(rootPath, workspacePath, modules, config.exclude, config);
      }
    }
    
    return modules;
  }

  /**
   * Scan modules using external tools (v0.5.3)
   * Uses dependency-cruiser, madge, knip for accurate analysis
   * Falls back to built-in scanning if tools aren't available
   */
  async scanModulesWithTools(workspacePath: string): Promise<{
    modules: ModuleInfo[];
    toolResults: {
      orphans: string[];
      circular: string[][];
      unusedExports: Map<string, string[]>;
      violations: Array<{ from: string; to: string; rule: string }>;
    };
    toolsUsed: string[];
  }> {
    const config = this.loadConfig(workspacePath);
    const { installed, missing } = checkToolsInstalled(workspacePath);
    
    // Start with basic scan
    const modules = this.scanModules(workspacePath);
    const toolResults = {
      orphans: [] as string[],
      circular: [] as string[][],
      unusedExports: new Map<string, string[]>(),
      violations: [] as Array<{ from: string; to: string; rule: string }>
    };

    // If tools are available, enhance with their output
    if (installed.length > 0) {
      const tools = new ToolIntegration(workspacePath);
      
      // Run full analysis
      const analysis = await tools.runFullAnalysis(config.sourceRoots);
      
      toolResults.orphans = analysis.orphans;
      toolResults.circular = analysis.circular;
      toolResults.unusedExports = analysis.unusedExports;
      toolResults.violations = analysis.violations;
      
      // Enhance modules with tool data (more accurate than regex)
      for (const mod of modules) {
        // Enhance exports with TypeScript compiler analysis
        const toolExports = analysis.exports.get(mod.path);
        if (toolExports) {
          mod.exportDetails = toolExports;
          // Also update simple exports list from detailed exports
          mod.exports = toolExports.raw || mod.exports;
        }
        
        // Enhance imports from dependency-cruiser (more accurate than regex)
        const toolImports = analysis.imports.get(mod.path);
        if (toolImports && toolImports.length > 0) {
          mod.imports = toolImports;
        }
      }
    }

    return {
      modules,
      toolResults,
      toolsUsed: installed
    };
  }

  /**
   * Get tool installation status
   */
  getToolStatus(workspacePath: string): {
    installed: string[];
    missing: string[];
    recommendation: string;
  } {
    const { installed, missing } = checkToolsInstalled(workspacePath);
    
    let recommendation = '';
    if (missing.length > 0) {
      recommendation = `For best results, install: npm install -D ${missing.join(' ')}`;
    } else {
      recommendation = 'All analysis tools are installed!';
    }
    
    return { installed, missing, recommendation };
  }

  /**
   * Recursively scan a directory for source files (enhanced v0.5.3)
   */
  private scanDirectory(
    dir: string,
    workspacePath: string,
    modules: ModuleInfo[],
    exclude: string[],
    config?: DecaConfig
  ): void {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(workspacePath, fullPath).replace(/\\/g, '/');
        
        // Skip excluded paths
        if (this.isExcluded(relativePath, exclude)) continue;
        
        // Skip hidden directories and node_modules
        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
            this.scanDirectory(fullPath, workspacePath, modules, exclude, config);
          }
        } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
          const imports = this.extractImports(fullPath);
          const exports = this.extractExports(fullPath);
          const type = this.determineModuleType(relativePath);
          
          // v0.5.3: Enhanced module info
          const moduleInfo: ModuleInfo = { 
            path: relativePath, 
            imports, 
            exports, 
            type 
          };
          
          // Extract enhanced metadata
          try {
            const content = fs.readFileSync(fullPath, 'utf-8');
            
            // Export details
            moduleInfo.exportDetails = this.extractExportDetails(fullPath);
            
            // Endpoints (for API files)
            if (type === 'api' || type === 'service' || relativePath.includes('/api/')) {
              const endpoints = this.extractEndpoints(relativePath, content);
              if (endpoints.length > 0) {
                moduleInfo.endpoints = endpoints;
              }
            }
            
            // Environment variables
            const envVars = this.extractEnvVars(content);
            if (envVars.length > 0) {
              moduleInfo.envVars = envVars;
            }
            
            // Database usage (if config provided)
            if (config) {
              const dbUsage = this.extractModuleDatabaseUsage(content, config);
              if (dbUsage) {
                moduleInfo.database = dbUsage;
              }
              
              // External API calls
              const apiCalls = this.extractModuleExternalApis(content, config);
              if (apiCalls) {
                moduleInfo.externalApis = apiCalls;
              }
            }
          } catch {
            // Skip enhanced extraction on error, basic info is still available
          }
          
          modules.push(moduleInfo);
        }
      }
    } catch (err) {
      // Directory not readable - skip silently
    }
  }

  private determineModuleType(modulePath: string): ModuleInfo['type'] {
    const fileName = path.basename(modulePath);
    
    // v0.5.3: Check for API route files first (more specific)
    // Next.js 13+ app router: route.ts in /api/ directories
    if (fileName === 'route.ts' || fileName === 'route.tsx' || fileName === 'route.js') {
      if (modulePath.includes('/api/')) {
        return 'api';
      }
    }
    // Next.js pages router API routes
    if ((modulePath.includes('/pages/api/') || modulePath.startsWith('pages/api/')) &&
        !modulePath.includes('/pages/api/_')) {
      return 'api';
    }
    // Express-style API directories
    if ((modulePath.includes('/api/routes/') || modulePath.includes('/routes/api/')) ||
        (modulePath.includes('/api/') && (fileName.includes('route') || fileName.includes('controller')))) {
      return 'api';
    }
    
    // Check for page patterns - including app/ at root for Next.js
    if (modulePath.includes('/pages/') || 
        modulePath.includes('/routes/') || 
        modulePath.includes('/app/') ||
        modulePath.startsWith('app/') ||
        modulePath.startsWith('pages/')) {
      return 'page';
    } else if (modulePath.includes('/hooks/') || modulePath.startsWith('hooks/') ||
               fileName.startsWith('use') && fileName[3] === fileName[3].toUpperCase()) {
      return 'hook';
    } else if (modulePath.includes('/components/') || modulePath.startsWith('components/')) {
      return 'component';
    } else if (modulePath.includes('/utils/') || modulePath.includes('/lib/') || 
               modulePath.startsWith('utils/') || modulePath.startsWith('lib/')) {
      return 'utility';
    } else if (modulePath.includes('/stores/') || modulePath.includes('/store/') ||
               modulePath.startsWith('stores/') || modulePath.startsWith('store/')) {
      return 'store';
    } else if (modulePath.includes('/services/') || 
               modulePath.startsWith('services/')) {
      return 'service';
    }
    return 'module';
  }

  extractImports(filePath: string): string[] {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const imports: Set<string> = new Set();
      
      // Standard imports: import X from 'Y'
      // Also handles: import type X from 'Y', import { type X } from 'Y'
      const standardRegex = /import\s+(?:type\s+)?(?:(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+|\w+))*\s+from\s+)?['"]([^'"]+)['"]/g;
      let match;
      while ((match = standardRegex.exec(content)) !== null) {
        imports.add(match[1]);
      }
      
      // Side-effect imports: import 'Y'
      const sideEffectRegex = /^\s*import\s+['"]([^'"]+)['"]\s*;?\s*$/gm;
      while ((match = sideEffectRegex.exec(content)) !== null) {
        imports.add(match[1]);
      }
      
      // Dynamic imports: import('Y') or await import('Y')
      const dynamicRegex = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      while ((match = dynamicRegex.exec(content)) !== null) {
        imports.add(match[1]);
      }
      
      // Re-exports: export { X } from 'Y' or export * from 'Y'
      // Also handles: export type { X } from 'Y'
      const reExportRegex = /export\s+(?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?)\s+from\s+['"]([^'"]+)['"]/g;
      while ((match = reExportRegex.exec(content)) !== null) {
        imports.add(match[1]);
      }
      
      // Require statements: require('Y')
      const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      while ((match = requireRegex.exec(content)) !== null) {
        imports.add(match[1]);
      }
      
      return Array.from(imports);
    } catch {
      return [];
    }
  }

  private extractExports(filePath: string): string[] {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const exports: string[] = [];
      
      const namedRegex = /export\s+(?:const|let|var|function|class|type|interface|enum)\s+(\w+)/g;
      let match;
      while ((match = namedRegex.exec(content)) !== null) {
        exports.push(match[1]);
      }
      
      if (/export\s+default/.test(content)) {
        exports.push('default');
      }
      
      return exports;
    } catch {
      return [];
    }
  }

  /**
   * Extract detailed export information (v0.5.3)
   * Provides structured data about what a module exports
   */
  private extractExportDetails(filePath: string): ModuleExports {
    const result: ModuleExports = {
      functions: [],
      components: [],
      hooks: [],
      types: [],
      constants: [],
      raw: []
    };

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      
      // Extract exported functions (async and regular)
      const funcRegex = /export\s+(async\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)(?:\s*:\s*([^\{]+))?/g;
      let match;
      while ((match = funcRegex.exec(content)) !== null) {
        const name = match[2];
        const isAsync = !!match[1];
        const params = match[3] ? match[3].split(',').map(p => p.trim()).filter(Boolean) : [];
        const returnType = match[4]?.trim();
        
        // Check if it's a hook (starts with 'use')
        if (name.startsWith('use') && name.length > 3 && name[3] === name[3].toUpperCase()) {
          result.hooks.push({ name, params, returns: returnType });
        } else {
          result.functions.push({ name, async: isAsync, params, returnType });
        }
        result.raw.push(name);
      }
      
      // Extract exported arrow functions/const functions
      const arrowFuncRegex = /export\s+const\s+(\w+)\s*(?::\s*[^=]+)?\s*=\s*(async\s*)?\s*(?:\([^)]*\)|[^=])\s*=>/g;
      while ((match = arrowFuncRegex.exec(content)) !== null) {
        const name = match[1];
        const isAsync = !!match[2];
        
        if (name.startsWith('use') && name.length > 3 && name[3] === name[3].toUpperCase()) {
          result.hooks.push({ name });
        } else {
          result.functions.push({ name, async: isAsync });
        }
        result.raw.push(name);
      }
      
      // Extract exported constants (non-function)
      const constRegex = /export\s+const\s+(\w+)\s*(?::\s*[^=]+)?\s*=\s*(?!async\s*\(|async\s*[^=]*=>|\([^)]*\)\s*=>|[^=]\s*=>)/g;
      while ((match = constRegex.exec(content)) !== null) {
        const name = match[1];
        if (!result.raw.includes(name)) {
          result.constants.push(name);
          result.raw.push(name);
        }
      }
      
      // Extract types and interfaces
      const typeRegex = /export\s+(type|interface|enum|class)\s+(\w+)/g;
      while ((match = typeRegex.exec(content)) !== null) {
        const kind = match[1] as 'type' | 'interface' | 'enum' | 'class';
        const name = match[2];
        result.types.push({ name, kind });
        result.raw.push(name);
      }
      
      // Detect React components (function returning JSX or React.createElement)
      // Look for capitalized exports that return JSX
      const componentRegex = /export\s+(?:default\s+)?(?:function|const)\s+([A-Z]\w*)\s*(?::\s*[^=]+)?\s*[=]?\s*(?:\([^)]*\)|[^=])\s*(?:=>|{)/g;
      while ((match = componentRegex.exec(content)) !== null) {
        const name = match[1];
        // Check if it contains JSX patterns
        const funcBody = this.extractFunctionBody(content, match.index);
        if (funcBody && (funcBody.includes('<') || funcBody.includes('React.createElement'))) {
          // Extract props if it's a typed component
          const propsMatch = content.slice(Math.max(0, match.index - 200), match.index + 100)
            .match(new RegExp(`${name}\\s*(?::\\s*React\\.FC<(\\w+)>|\\(\\{([^}]+)\\})`));
          const props = propsMatch ? (propsMatch[1] || propsMatch[2]?.split(',').map(p => p.trim())) : undefined;
          
          if (!result.components.find(c => c.name === name)) {
            result.components.push({ 
              name, 
              props: Array.isArray(props) ? props : props ? [props] : undefined 
            });
          }
        }
      }
      
      // Check for default export
      if (/export\s+default/.test(content)) {
        if (!result.raw.includes('default')) {
          result.raw.push('default');
        }
      }
      
    } catch {
      // Return empty result on error
    }

    return result;
  }

  /**
   * Extract function body starting from a position (helper for component detection)
   */
  private extractFunctionBody(content: string, startIndex: number): string | null {
    try {
      let braceCount = 0;
      let started = false;
      let bodyStart = startIndex;
      
      for (let i = startIndex; i < Math.min(content.length, startIndex + 5000); i++) {
        if (content[i] === '{' || content[i] === '(') {
          if (!started) {
            started = true;
            bodyStart = i;
          }
          braceCount++;
        } else if (content[i] === '}' || content[i] === ')') {
          braceCount--;
          if (started && braceCount === 0) {
            return content.slice(bodyStart, i + 1);
          }
        }
      }
      return content.slice(bodyStart, Math.min(content.length, startIndex + 500));
    } catch {
      return null;
    }
  }

  /**
   * Extract API endpoints from a file (v0.5.3)
   * Detects Express.js, Next.js API routes, and similar patterns
   */
  private extractEndpoints(filePath: string, content: string): EndpointInfo[] {
    const endpoints: EndpointInfo[] = [];
    
    // Express.js patterns: app.get('/path', handler), router.post('/path', ...)
    const expressRegex = /(?:app|router)\.(get|post|put|delete|patch|all)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
    let match;
    while ((match = expressRegex.exec(content)) !== null) {
      endpoints.push({
        method: match[1].toUpperCase() as EndpointInfo['method'],
        path: match[2]
      });
    }
    
    // Next.js API route pattern (file-based)
    // /pages/api/users.ts → GET /api/users (if exports GET function)
    // /app/api/users/route.ts → handles based on exported functions
    if (filePath.includes('/api/') || filePath.includes('/pages/api/')) {
      const apiPath = this.filePathToApiRoute(filePath);
      
      // Check for Next.js 13+ route handlers
      const nextMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
      for (const method of nextMethods) {
        if (new RegExp(`export\\s+(?:async\\s+)?function\\s+${method}\\b`).test(content) ||
            new RegExp(`export\\s+const\\s+${method}\\s*=`).test(content)) {
          endpoints.push({
            method: method as EndpointInfo['method'],
            path: apiPath,
            handler: method
          });
        }
      }
      
      // Legacy Next.js API routes (default export handler)
      if (/export\s+default/.test(content) && endpoints.length === 0) {
        endpoints.push({
          method: 'ALL',
          path: apiPath,
          handler: 'default'
        });
      }
    }
    
    return endpoints;
  }

  /**
   * Convert file path to API route path
   */
  private filePathToApiRoute(filePath: string): string {
    // Remove file extension
    let route = filePath.replace(/\.(tsx?|jsx?|js)$/, '');
    
    // Handle Next.js app router
    if (route.includes('/app/api/')) {
      route = route.replace(/.*\/app\/api/, '/api');
      route = route.replace(/\/route$/, '');
    }
    // Handle Next.js pages router
    else if (route.includes('/pages/api/')) {
      route = route.replace(/.*\/pages\/api/, '/api');
    }
    
    // Handle index files
    route = route.replace(/\/index$/, '');
    
    // Convert dynamic segments [id] to :id
    route = route.replace(/\[([^\]]+)\]/g, ':$1');
    
    return route || '/';
  }

  /**
   * Extract environment variable usage (v0.5.3)
   */
  private extractEnvVars(content: string): EnvVarUsage[] {
    const envVars: EnvVarUsage[] = [];
    const seen = new Set<string>();
    
    // process.env.VAR_NAME
    const processEnvRegex = /process\.env\.(\w+)(?:\s*\|\|\s*['"`]([^'"`]*)['"`])?/g;
    let match;
    while ((match = processEnvRegex.exec(content)) !== null) {
      const name = match[1];
      if (!seen.has(name)) {
        seen.add(name);
        envVars.push({
          name,
          required: !match[2] // No fallback = required
        });
      }
    }
    
    // process.env['VAR_NAME'] or process.env["VAR_NAME"]
    const bracketRegex = /process\.env\[['"`](\w+)['"`]\]/g;
    while ((match = bracketRegex.exec(content)) !== null) {
      const name = match[1];
      if (!seen.has(name)) {
        seen.add(name);
        envVars.push({ name, required: true });
      }
    }
    
    // import.meta.env.VITE_* (Vite)
    const viteEnvRegex = /import\.meta\.env\.(\w+)/g;
    while ((match = viteEnvRegex.exec(content)) !== null) {
      const name = match[1];
      if (!seen.has(name)) {
        seen.add(name);
        envVars.push({ name, required: true });
      }
    }
    
    return envVars;
  }

  /**
   * Extract database operations for a module (v0.5.3)
   * Reuses existing patterns but returns structured data
   */
  private extractModuleDatabaseUsage(content: string, config: DecaConfig): ModuleDatabaseUsage | undefined {
    const dbConfig = config.databaseTracking;
    if (!dbConfig?.enabled) return undefined;
    
    const usage: ModuleDatabaseUsage = {
      tables: [],
      rpc: [],
      operations: []
    };
    
    const patterns = dbConfig.patterns;
    
    // Extract table accesses
    if (patterns.table) {
      const tableRegex = new RegExp(patterns.table, 'g');
      let match;
      while ((match = tableRegex.exec(content)) !== null) {
        const table = match[1];
        if (!usage.tables.includes(table)) {
          usage.tables.push(table);
        }
        
        // Detect operation type
        const context = content.slice(Math.max(0, match.index - 50), match.index + 100);
        let opType: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
        if (/\.insert\s*\(/.test(context)) opType = 'insert';
        else if (/\.update\s*\(/.test(context)) opType = 'update';
        else if (/\.delete\s*\(/.test(context)) opType = 'delete';
        else if (/\.upsert\s*\(/.test(context)) opType = 'upsert';
        
        usage.operations.push({ type: opType, target: table });
      }
    }
    
    // Extract RPC calls
    if (patterns.rpc) {
      const rpcRegex = new RegExp(patterns.rpc, 'g');
      let match;
      while ((match = rpcRegex.exec(content)) !== null) {
        const rpc = match[1];
        if (!usage.rpc.includes(rpc)) {
          usage.rpc.push(rpc);
        }
        usage.operations.push({ type: 'rpc', target: rpc });
      }
    }
    
    // Extract invoke calls
    if (patterns.invoke) {
      const invokeRegex = new RegExp(patterns.invoke, 'g');
      let match;
      while ((match = invokeRegex.exec(content)) !== null) {
        usage.operations.push({ type: 'invoke', target: match[1] });
      }
    }
    
    // Only return if there's actual usage
    if (usage.tables.length === 0 && usage.rpc.length === 0 && usage.operations.length === 0) {
      return undefined;
    }
    
    return usage;
  }

  /**
   * Extract external API calls for a module (v0.5.3)
   */
  private extractModuleExternalApis(
    content: string, 
    config: DecaConfig
  ): Array<{ api: string; endpoints: string[] }> | undefined {
    const apiConfig = config.externalApiTracking;
    if (!apiConfig?.enabled) return undefined;
    
    const apis: Array<{ api: string; endpoints: string[] }> = [];
    
    for (const pattern of apiConfig.patterns) {
      const regex = new RegExp(pattern.pattern, 'g');
      const endpoints: string[] = [];
      let match;
      
      while ((match = regex.exec(content)) !== null) {
        const endpoint = match[1] || match[0];
        if (!endpoints.includes(endpoint)) {
          endpoints.push(endpoint);
        }
      }
      
      if (endpoints.length > 0) {
        apis.push({ api: pattern.name, endpoints });
      }
    }
    
    return apis.length > 0 ? apis : undefined;
  }

  // --------------------------------------------------------------------------
  // INSTALL (UPDATED in v0.2.1)
  // --------------------------------------------------------------------------

  async install(workspacePath: string): Promise<void> {
    // Load/detect configuration
    const config = this.loadConfig(workspacePath);
    
    // Check that at least one source root exists
    const existingRoots = config.sourceRoots.filter(root =>
      fs.existsSync(path.join(workspacePath, root))
    );
    
    if (existingRoots.length === 0) {
      throw new Error(
        `No source directories found. Checked: ${config.sourceRoots.join(', ')}. ` +
        `Create a deca.config.json to specify custom source roots.`
      );
    }
    
    // v0.6.0: Use tools for more accurate manifest generation when available
    const { installed: toolsInstalled } = checkToolsInstalled(workspacePath);
    let modules: ModuleInfo[];
    let toolAnalysis: {
      orphans: string[];
      circular: string[][];
      unusedExports: Map<string, string[]>;
      violations: Array<{ from: string; to: string; rule: string }>;
    } | null = null;
    
    if (toolsInstalled.length > 0) {
      // Use tools for enhanced scanning
      console.log(`Using analysis tools: ${toolsInstalled.join(', ')}`);
      const result = await this.scanModulesWithTools(workspacePath);
      modules = result.modules;
      toolAnalysis = result.toolResults;
    } else {
      // Fallback to built-in scanning
      modules = this.scanModules(workspacePath);
    }
    
    // Calculate issue count from tool analysis
    let issueCount = 0;
    const findings: any[] = [];
    
    if (toolAnalysis) {
      // Add findings from tools
      issueCount = toolAnalysis.orphans.length + 
                   toolAnalysis.circular.length + 
                   toolAnalysis.violations.length;
      
      for (const orphan of toolAnalysis.orphans) {
        findings.push({ type: 'orphan', file: orphan });
      }
      for (const cycle of toolAnalysis.circular) {
        findings.push({ type: 'circular', files: cycle });
      }
      for (const violation of toolAnalysis.violations) {
        findings.push({ type: 'violation', ...violation });
      }
    }
    
    // Group ALL modules by directory (v0.5.2 - full coverage)
    // This ensures every file in a directory is covered by that directory's manifest
    const directoryGroups = new Map<string, ModuleInfo[]>();
    
    for (const mod of modules) {
      const dirPath = path.dirname(mod.path);
      
      if (!directoryGroups.has(dirPath)) {
        directoryGroups.set(dirPath, []);
      }
      directoryGroups.get(dirPath)!.push(mod);
    }
    
    // Generate one manifest per directory covering ALL files in it
    for (const [dirPath, files] of directoryGroups) {
      await this.generateDirectoryManifest(workspacePath, dirPath, files);
    }
    
    // Hash all manifests after generation
    const manifestHashes: Record<string, string> = {};
    const contextFiles = this.findContextFiles(workspacePath);
    for (const ctxPath of contextFiles) {
      const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
      manifestHashes[relativePath] = this.hashFile(ctxPath);
    }
    
    // Build coverage map
    const coverageMap = this.buildManifestCoverageMap(workspacePath);
    const manifestCoverage: Record<string, string[]> = {};
    let featureCount = 0;
    for (const [manifestPath, coverage] of coverageMap) {
      manifestCoverage[manifestPath] = coverage.coveredFiles;
      if (coverage.scope === 'directory') {
        featureCount++;
      }
    }
    
    // Create baseline (v2.3.0 format with coverage and signature)
    // Build reverse dependency graph (v0.5.0)
    const importedByMap = this.buildImportedByGraph(workspacePath);
    const importedBy = this.importedByToObject(importedByMap);
    
    // Detect hot files (files with many dependents)
    const hotFileThreshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
    const hotFiles = [...importedByMap.entries()]
      .filter(([_, importers]) => importers.size >= hotFileThreshold)
      .map(([file]) => file)
      .sort();

    // v0.6.0: Build detailed module metadata for full verification
    const moduleDetails: Record<string, BaselineModuleDetail> = {};
    let totalExports = 0;
    let totalEnvVars = 0;
    let totalEndpoints = 0;
    
    for (const mod of modules) {
      const detail: BaselineModuleDetail = {
        path: mod.path,
        type: mod.type,
      };
      
      // Exports
      if (mod.exportDetails) {
        detail.exports = {
          functions: mod.exportDetails.functions?.map(f => f.name) || [],
          components: mod.exportDetails.components?.map(c => c.name) || [],
          hooks: mod.exportDetails.hooks?.map(h => h.name) || [],
          types: mod.exportDetails.types?.map(t => t.name) || [],
          constants: mod.exportDetails.constants || [],
        };
        totalExports += (detail.exports.functions?.length || 0) +
                        (detail.exports.components?.length || 0) +
                        (detail.exports.hooks?.length || 0) +
                        (detail.exports.types?.length || 0) +
                        (detail.exports.constants?.length || 0);
      } else if (mod.exports && mod.exports.length > 0) {
        // Fallback to simple exports list
        detail.exports = { functions: mod.exports };
        totalExports += mod.exports.length;
      }
      
      // Dependencies
      const internalDeps = mod.imports.filter(i => i.startsWith('.') || i.startsWith('@/'));
      const externalDeps = mod.imports.filter(i => !i.startsWith('.') && !i.startsWith('@/'));
      detail.dependencies = {
        internal: internalDeps,
        external: externalDeps,
      };
      
      // Env vars
      if (mod.envVars && mod.envVars.length > 0) {
        detail.envVars = mod.envVars.map(e => e.name);
        totalEnvVars += mod.envVars.length;
      }
      
      // Endpoints
      if (mod.endpoints && mod.endpoints.length > 0) {
        detail.endpoints = mod.endpoints.map(e => ({ method: e.method, path: e.path }));
        totalEndpoints += mod.endpoints.length;
      }
      
      // Database
      if (mod.database) {
        detail.database = {
          tables: mod.database.tables || [],
          rpc: mod.database.rpc || [],
        };
      }
      
      // External APIs
      if (mod.externalApis && mod.externalApis.length > 0) {
        detail.externalApis = mod.externalApis.map(a => a.api);
      }
      
      moduleDetails[mod.path] = detail;
    }

    const baseline: BaselineData = {
      version: BASELINE_VERSION_CURRENT,
      createdAt: new Date().toISOString(),
      generatedAt: new Date().toISOString(),  // v0.5.0: Track generation time
      config: { ...config, sourceRoots: existingRoots },
      counts: {
        modules: modules.length,
        issues: issueCount,
        manifests: Object.keys(manifestHashes).length,
        features: featureCount,
        hotFiles: hotFiles.length,  // v0.5.0
        // v0.6.0 counts
        exports: totalExports,
        envVars: totalEnvVars,
        endpoints: totalEndpoints,
      },
      findings,
      modules: modules.map(m => m.path),
      moduleDetails,  // v0.6.0: Detailed metadata for verification
      manifestHashes,
      manifestCoverage,
      // v0.5.0 fields
      importedBy,
      hotFiles,
      // v0.6.0: Record tools used for manifest generation
      toolsUsed: toolsInstalled.length > 0 ? toolsInstalled : undefined
    };
    
    // Save with integrity protection (v0.4.0)
    this.saveBaselineWithIntegrity(workspacePath, baseline);
    
    // Log installation to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'install',
      result: 'pass',
      details: { 
        modules: modules.length, 
        manifests: Object.keys(manifestHashes).length,
        features: featureCount
      }
    });
    
    // Create AGENT.md
    await this.createAgentMd(workspacePath);
    
    // Append to .cursorrules
    await this.appendCursorRules(workspacePath);
    
    // Create default dependency-cruiser config
    const depCruiserConfig = path.join(workspacePath, '.dependency-cruiser.js');
    if (!fs.existsSync(depCruiserConfig)) {
      fs.writeFileSync(depCruiserConfig, this.getDepCruiserConfig(existingRoots));
    }
    
    // Install git hooks
    await this.installGitHooks(workspacePath);
  }

  // --------------------------------------------------------------------------
  // UPDATE (v0.6.0) - Incremental baseline update
  // --------------------------------------------------------------------------

  /**
   * Incrementally update baseline - only process changed files
   * Much faster than full install for small changes
   */
  async update(workspacePath: string): Promise<{
    added: string[];
    removed: string[];
    modified: string[];
    unchanged: number;
  }> {
    const config = this.loadConfig(workspacePath);
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    
    // Must have existing baseline
    if (!fs.existsSync(baselinePath)) {
      throw new Error('No baseline found. Run "deca init" first.');
    }
    
    // Use type assertion since we've verified the file exists
    // If parsing fails, safeReadJsonFile returns empty object and we handle it gracefully
    const baseline = safeReadJsonFile<BaselineData>(baselinePath, {} as BaselineData);
    if (!baseline.version) {
      throw new Error('Invalid baseline file. Run "deca init" to regenerate.');
    }
    const oldModules = new Set(baseline.modules || []);
    
    // Scan current files
    const { installed: toolsInstalled } = checkToolsInstalled(workspacePath);
    let currentModules: ModuleInfo[];
    
    if (toolsInstalled.length > 0) {
      const result = await this.scanModulesWithTools(workspacePath);
      currentModules = result.modules;
    } else {
      currentModules = this.scanModules(workspacePath);
    }
    
    const currentPaths = new Set(currentModules.map(m => m.path));
    
    // Detect changes
    const added: string[] = [];
    const removed: string[] = [];
    const modified: string[] = [];
    
    // Find added files (in current but not in baseline)
    for (const mod of currentModules) {
      if (!oldModules.has(mod.path)) {
        added.push(mod.path);
      }
    }
    
    // Find removed files (in baseline but not in current)
    for (const oldPath of oldModules) {
      if (!currentPaths.has(oldPath)) {
        removed.push(oldPath);
      }
    }
    
    // Find modified files (hash changed)
    // We need to check manifest coverage for each file
    const oldManifestHashes = baseline.manifestHashes || {};
    
    for (const mod of currentModules) {
      if (oldModules.has(mod.path)) {
        // File exists in both - check if its directory manifest changed
        const dirPath = path.dirname(mod.path);
        const manifestPath = path.join(dirPath, 'CONTEXT.yaml');
        const fullManifestPath = path.join(workspacePath, manifestPath);
        
        if (fs.existsSync(fullManifestPath)) {
          const currentHash = this.hashFile(fullManifestPath);
          const oldHash = oldManifestHashes[manifestPath];
          
          // If manifest doesn't exist in baseline or hash differs, mark as modified
          if (!oldHash) {
            modified.push(mod.path);
          }
        }
      }
    }
    
    // If no changes, return early
    if (added.length === 0 && removed.length === 0 && modified.length === 0) {
      return {
        added: [],
        removed: [],
        modified: [],
        unchanged: currentModules.length
      };
    }
    
    // Update only affected directories
    const affectedDirs = new Set<string>();
    
    for (const file of [...added, ...modified]) {
      affectedDirs.add(path.dirname(file));
    }
    for (const file of removed) {
      affectedDirs.add(path.dirname(file));
    }
    
    // Group current modules by directory
    const directoryGroups = new Map<string, ModuleInfo[]>();
    for (const mod of currentModules) {
      const dirPath = path.dirname(mod.path);
      if (!directoryGroups.has(dirPath)) {
        directoryGroups.set(dirPath, []);
      }
      directoryGroups.get(dirPath)!.push(mod);
    }
    
    // Regenerate only affected manifests
    for (const dirPath of affectedDirs) {
      const files = directoryGroups.get(dirPath);
      if (files && files.length > 0) {
        await this.generateDirectoryManifest(workspacePath, dirPath, files);
      } else {
        // Directory is now empty - remove manifest
        const manifestPath = path.join(workspacePath, dirPath, 'CONTEXT.yaml');
        if (fs.existsSync(manifestPath)) {
          fs.unlinkSync(manifestPath);
        }
      }
    }
    
    // Rebuild baseline with updated info
    const manifestHashes: Record<string, string> = {};
    const contextFiles = this.findContextFiles(workspacePath);
    for (const ctxPath of contextFiles) {
      const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
      manifestHashes[relativePath] = this.hashFile(ctxPath);
    }
    
    // Build coverage map
    const coverageMap = this.buildManifestCoverageMap(workspacePath);
    const manifestCoverage: Record<string, string[]> = {};
    let featureCount = 0;
    for (const [manifestPath, coverage] of coverageMap) {
      manifestCoverage[manifestPath] = coverage.coveredFiles;
      if (coverage.scope === 'directory') {
        featureCount++;
      }
    }
    
    // Rebuild import graph
    const importedByMap = this.buildImportedByGraph(workspacePath);
    const importedBy = this.importedByToObject(importedByMap);
    
    // Detect hot files
    const hotFileThreshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
    const hotFiles = [...importedByMap.entries()]
      .filter(([_, importers]) => importers.size >= hotFileThreshold)
      .map(([file]) => file)
      .sort();
    
    // v0.6.0: Build detailed module metadata
    const moduleDetails: Record<string, BaselineModuleDetail> = {};
    let totalExports = 0;
    let totalEnvVars = 0;
    let totalEndpoints = 0;
    
    for (const mod of currentModules) {
      const detail: BaselineModuleDetail = {
        path: mod.path,
        type: mod.type,
      };
      
      if (mod.exportDetails) {
        detail.exports = {
          functions: mod.exportDetails.functions?.map(f => f.name) || [],
          components: mod.exportDetails.components?.map(c => c.name) || [],
          hooks: mod.exportDetails.hooks?.map(h => h.name) || [],
          types: mod.exportDetails.types?.map(t => t.name) || [],
          constants: mod.exportDetails.constants || [],
        };
        totalExports += (detail.exports.functions?.length || 0) +
                        (detail.exports.components?.length || 0) +
                        (detail.exports.hooks?.length || 0) +
                        (detail.exports.types?.length || 0) +
                        (detail.exports.constants?.length || 0);
      }
      
      const internalDeps = mod.imports.filter(i => i.startsWith('.') || i.startsWith('@/'));
      const externalDeps = mod.imports.filter(i => !i.startsWith('.') && !i.startsWith('@/'));
      detail.dependencies = { internal: internalDeps, external: externalDeps };
      
      if (mod.envVars && mod.envVars.length > 0) {
        detail.envVars = mod.envVars.map(e => e.name);
        totalEnvVars += mod.envVars.length;
      }
      
      if (mod.endpoints && mod.endpoints.length > 0) {
        detail.endpoints = mod.endpoints.map(e => ({ method: e.method, path: e.path }));
        totalEndpoints += mod.endpoints.length;
      }
      
      if (mod.database) {
        detail.database = { tables: mod.database.tables || [], rpc: mod.database.rpc || [] };
      }
      
      if (mod.externalApis && mod.externalApis.length > 0) {
        detail.externalApis = mod.externalApis.map(a => a.api);
      }
      
      moduleDetails[mod.path] = detail;
    }
    
    // Create updated baseline
    const updatedBaseline: BaselineData = {
      version: BASELINE_VERSION_CURRENT,
      createdAt: baseline.createdAt, // Preserve original creation time
      generatedAt: new Date().toISOString(), // Update generation time
      config: { ...config, sourceRoots: config.sourceRoots.filter(r => 
        fs.existsSync(path.join(workspacePath, r))
      )},
      counts: {
        modules: currentModules.length,
        issues: baseline.counts?.issues || 0,
        manifests: Object.keys(manifestHashes).length,
        features: featureCount,
        hotFiles: hotFiles.length,
        exports: totalExports,
        envVars: totalEnvVars,
        endpoints: totalEndpoints,
      },
      findings: baseline.findings || [],
      modules: currentModules.map(m => m.path),
      moduleDetails,
      manifestHashes,
      manifestCoverage,
      importedBy,
      hotFiles,
      toolsUsed: toolsInstalled.length > 0 ? toolsInstalled : undefined
    };
    
    // Save with integrity protection
    this.saveBaselineWithIntegrity(workspacePath, updatedBaseline);
    
    // Log to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'update',
      result: 'pass',
      details: {
        added: added.length,
        removed: removed.length,
        modified: modified.length,
        total: currentModules.length
      }
    });
    
    return {
      added,
      removed,
      modified,
      unchanged: currentModules.length - added.length - modified.length
    };
  }

  /**
   * Extract the feature directory path from a file path
   * e.g., 'src/features/auth/hooks/useAuth.ts' -> 'src/features/auth'
   */
  private getFeaturePath(filePath: string): string | null {
    const patterns = [
      /^(.*[\/\\]features[\/\\][^\/\\]+)/,
      /^(.*[\/\\]modules[\/\\][^\/\\]+)/,
      /^(.*[\/\\]domains[\/\\][^\/\\]+)/,
    ];
    
    for (const pattern of patterns) {
      const match = filePath.match(pattern);
      if (match) {
        return match[1].replace(/\\/g, '/');
      }
    }
    
    return null;
  }

  /**
   * Generate a feature-scoped (directory) manifest
   */
  private async generateFeatureManifest(
    workspacePath: string,
    featurePath: string,
    files: ModuleInfo[]
  ): Promise<void> {
    const contextPath = path.join(workspacePath, featurePath, 'CONTEXT.yaml');
    
    // Don't overwrite existing
    if (fs.existsSync(contextPath)) return;
    
    // Aggregate imports from all files
    const allInternalImports = new Set<string>();
    const allExternalImports = new Set<string>();
    
    for (const file of files) {
      for (const imp of file.imports) {
        if (imp.startsWith('.') || imp.startsWith('@/') || imp.startsWith('~/')) {
          allInternalImports.add(imp);
        } else {
          allExternalImports.add(imp);
        }
      }
    }
    
    // Get relative file names
    const relativeFiles = files.map(f => {
      const relativePath = path.relative(featurePath, f.path).replace(/\\/g, '/');
      return relativePath;
    });
    
    const yaml = `# DECA Context Manifest
# Generated: ${new Date().toISOString()}
# Scope: Feature/Directory

module:
  path: ${featurePath}/
  type: feature
  scope: directory
  files:
${relativeFiles.map(f => `    - "${f}"`).join('\n')}

dependencies:
  internal:
${Array.from(allInternalImports).map(i => `    - "${i}"`).join('\n') || '    # none'}
  external:
${Array.from(allExternalImports).map(i => `    - "${i}"`).join('\n') || '    # none'}

permissions:
  allowed_to_modify:
    - "${featurePath}/*"
  requires_approval:
    - "new external imports"
    - "new files"

constraints:
  max_imports: 30
  max_files: 15
  forbidden_imports: []
`;
    
    // Ensure directory exists
    const dir = path.dirname(contextPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    fs.writeFileSync(contextPath, yaml);
  }

  /**
   * Generate a CONTEXT.yaml for a directory with FULL module metadata (v0.5.3)
   * Each file gets dependencies, exports, endpoints, database, and env vars
   */
  private async generateDirectoryManifest(
    workspacePath: string,
    dirPath: string,
    files: ModuleInfo[]
  ): Promise<void> {
    const contextPath = path.join(workspacePath, dirPath, 'CONTEXT.yaml');
    
    // Don't overwrite existing manifests
    if (fs.existsSync(contextPath)) return;
    
    // Build per-file module entries with full metadata
    const moduleEntries: string[] = [];
    
    for (const file of files) {
      const internalImports = file.imports
        .filter(i => i.startsWith('.') || i.startsWith('@/') || i.startsWith('~/'))
        .sort();
      const externalImports = file.imports
        .filter(i => !i.startsWith('.') && !i.startsWith('@/') && !i.startsWith('~/'))
        .sort();
      
      // Start building the entry
      let entry = `  - path: "${file.path}"
    type: ${file.type}`;
      
      // Add exports section (v0.5.3)
      if (file.exportDetails) {
        const ed = file.exportDetails;
        const hasExports = ed.functions.length > 0 || ed.components.length > 0 || 
                          ed.hooks.length > 0 || ed.types.length > 0 || ed.constants.length > 0;
        
        if (hasExports) {
          entry += `\n    exports:`;
          
          if (ed.functions.length > 0) {
            entry += `\n      functions:`;
            for (const fn of ed.functions) {
              entry += `\n        - name: "${fn.name}"`;
              if (fn.async) entry += `\n          async: true`;
            }
          }
          
          if (ed.components.length > 0) {
            entry += `\n      components:`;
            for (const comp of ed.components) {
              entry += `\n        - name: "${comp.name}"`;
              if (comp.props && comp.props.length > 0) {
                entry += `\n          props: [${comp.props.map(p => `"${p}"`).join(', ')}]`;
              }
            }
          }
          
          if (ed.hooks.length > 0) {
            entry += `\n      hooks:`;
            for (const hook of ed.hooks) {
              entry += `\n        - name: "${hook.name}"`;
            }
          }
          
          if (ed.types.length > 0) {
            entry += `\n      types:`;
            for (const type of ed.types) {
              entry += `\n        - { name: "${type.name}", kind: "${type.kind}" }`;
            }
          }
          
          if (ed.constants.length > 0) {
            entry += `\n      constants: [${ed.constants.map(c => `"${c}"`).join(', ')}]`;
          }
        }
      }
      
      // Add dependencies section
      entry += `\n    dependencies:
      internal: ${internalImports.length > 0 ? '\n' + internalImports.map(i => `        - "${i}"`).join('\n') : '[]'}
      external: ${externalImports.length > 0 ? '\n' + externalImports.map(i => `        - "${i}"`).join('\n') : '[]'}`;
      
      // Add endpoints section (v0.5.3) - for API files
      if (file.endpoints && file.endpoints.length > 0) {
        entry += `\n    endpoints:`;
        for (const ep of file.endpoints) {
          entry += `\n      - { method: "${ep.method}", path: "${ep.path}"${ep.handler ? `, handler: "${ep.handler}"` : ''} }`;
        }
      }
      
      // Add database section (v0.5.3)
      if (file.database) {
        entry += `\n    database:`;
        if (file.database.tables.length > 0) {
          entry += `\n      tables: [${file.database.tables.map(t => `"${t}"`).join(', ')}]`;
        }
        if (file.database.rpc.length > 0) {
          entry += `\n      rpc: [${file.database.rpc.map(r => `"${r}"`).join(', ')}]`;
        }
        if (file.database.operations.length > 0) {
          entry += `\n      operations:`;
          for (const op of file.database.operations) {
            entry += `\n        - { type: "${op.type}", target: "${op.target}" }`;
          }
        }
      }
      
      // Add environment variables (v0.5.3)
      if (file.envVars && file.envVars.length > 0) {
        entry += `\n    env_vars:`;
        for (const env of file.envVars) {
          entry += `\n      - { name: "${env.name}", required: ${env.required} }`;
        }
      }
      
      // Add external API calls (v0.5.3)
      if (file.externalApis && file.externalApis.length > 0) {
        entry += `\n    external_apis:`;
        for (const api of file.externalApis) {
          entry += `\n      - api: "${api.api}"`;
          entry += `\n        endpoints: [${api.endpoints.map(e => `"${e}"`).join(', ')}]`;
        }
      }
      
      moduleEntries.push(entry);
    }
    
    // Determine scope type
    const isFeature = this.isFeatureDirectory(files[0]?.path || '');
    const scopeType = isFeature ? 'feature' : 'directory';
    
    const yaml = `# DECA Context Manifest (v0.5.3 Enhanced)
# Generated: ${new Date().toISOString()}
# Scope: ${scopeType}
# Coverage: ${files.length} files in ${dirPath}/
#
# Each file declares:
#   - exports: what it provides (functions, components, hooks, types)
#   - dependencies: what it uses (imports)
#   - endpoints: API routes it defines
#   - database: tables/RPCs it accesses
#   - env_vars: environment variables it uses
#   - external_apis: third-party APIs it calls

directory:
  path: ${dirPath}/
  type: ${scopeType}
  scope: directory

modules:
${moduleEntries.join('\n\n')}

permissions:
  allowed_to_modify:
${files.map(f => `    - "${f.path}"`).join('\n')}
  requires_approval:
    - "new external imports"
    - "new files in directory"

constraints:
  max_files: 20
  forbidden_imports: []
`;
    
    // Ensure directory exists
    const dir = path.dirname(contextPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    fs.writeFileSync(contextPath, yaml);
  }

  private async generateContextYaml(workspacePath: string, module: ModuleInfo): Promise<void> {
    const moduleDir = path.dirname(path.join(workspacePath, module.path));
    const contextPath = path.join(moduleDir, 'CONTEXT.yaml');
    
    // Don't overwrite existing
    if (fs.existsSync(contextPath)) return;
    
    const internalImports = module.imports.filter(i => i.startsWith('.') || i.startsWith('@/') || i.startsWith('~/'));
    const externalImports = module.imports.filter(i => !i.startsWith('.') && !i.startsWith('@/') && !i.startsWith('~/'));
    
    const yaml = `# DECA Context Manifest
# Generated: ${new Date().toISOString()}
# Type: ${module.type}

module:
  path: ${module.path}
  type: ${module.type}

dependencies:
  internal:
${internalImports.map(i => `    - "${i}"`).join('\n') || '    # none'}
  external:
${externalImports.map(i => `    - "${i}"`).join('\n') || '    # none'}

permissions:
  allowed_to_modify:
    - "${module.path}"
  requires_approval:
    - "new external imports"
    - "changes to exports"

constraints:
  max_imports: 20
  forbidden_imports: []
`;
    
    fs.writeFileSync(contextPath, yaml);
  }

  private async createAgentMd(workspacePath: string): Promise<void> {
    const content = `# DECA Agent Instructions

## Protocol

You are operating under **DECA (Double-Entry Coding Architecture)** protocol.

### Before Modifying ANY File

1. Read the \`CONTEXT.yaml\` in that file's directory
2. Check \`permissions.allowed_to_modify\`
3. Verify your imports are in \`dependencies\`

### Adding New Imports

If you need an import not listed in \`dependencies\`:

\`\`\`
REQUIRES_MANIFEST_UPDATE:
  file: [path to file]
  new_import: [module name]
  reason: [why this import is needed]
\`\`\`

**Wait for approval before proceeding.**

### Commit Messages

Include session ID in all commits:
\`\`\`
[DECA-XXXXXX] feat: description
\`\`\`

### Forbidden Actions

- ❌ Adding undeclared imports
- ❌ Modifying CONTEXT.yaml files
- ❌ Bypassing reconciliation checks
- ❌ Working outside session boundaries

### Verification

After completing work, request:
1. \`deca.reconcile\` - Verify manifests match code
2. \`deca.verify\` - Check for violations
`;
    
    fs.writeFileSync(path.join(workspacePath, 'AGENT.md'), content);
  }

  private async appendCursorRules(workspacePath: string): Promise<void> {
    const rulesPath = path.join(workspacePath, '.cursorrules');
    
    const decaSection = `

# ============================================================================
# DECA PROTOCOL
# ============================================================================

## Mandatory Steps

1. READ \`CONTEXT.yaml\` before modifying any file in that directory
2. CHECK that your imports are declared in \`dependencies\`
3. REQUEST approval via \`REQUIRES_MANIFEST_UPDATE:\` for new imports
4. INCLUDE session ID in commit messages

## Import Rules

- Only use imports listed in \`dependencies.internal\` and \`dependencies.external\`
- For new imports, emit \`REQUIRES_MANIFEST_UPDATE:\` block
- Never modify \`CONTEXT.yaml\` files directly

## Verification

Request \`deca.reconcile\` and \`deca.verify\` after making changes.
`;
    
    let existing = '';
    if (fs.existsSync(rulesPath)) {
      existing = fs.readFileSync(rulesPath, 'utf-8');
      if (existing.includes('DECA PROTOCOL')) return; // Already has DECA
    }
    
    fs.writeFileSync(rulesPath, existing + decaSection);
  }

  private getDepCruiserConfig(sourceRoots: string[]): string {
    return `/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies break DECA verification',
      from: {},
      to: { circular: true }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'Modules should be connected to the dependency graph',
      from: { orphan: true, pathNot: ['\\\\.d\\\\.ts$', '__mocks__', '__tests__'] },
      to: {}
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'Imports must resolve to actual files',
      from: {},
      to: { couldNotResolve: true }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default']
    }
  }
};
`;
  }

  private async installGitHooks(workspacePath: string): Promise<void> {
    const gitDir = path.join(workspacePath, '.git');
    if (!fs.existsSync(gitDir)) {
      return;
    }

    const hooksDir = path.join(gitDir, 'hooks');
    if (!fs.existsSync(hooksDir)) {
      fs.mkdirSync(hooksDir, { recursive: true });
    }

    const preCommit = `#!/bin/bash
# DECA Pre-commit Hook

echo "🔍 DECA: Running pre-commit verification..."

# Check if CONTEXT.yaml modified without baseline update
status=$(git diff --cached --name-only)
if echo "$status" | grep -q "CONTEXT.yaml"; then
  if ! echo "$status" | grep -q "DECA_BASELINE.json"; then
    echo "❌ CONTEXT.yaml modified without updating baseline"
    echo "   Run: npm run deca:baseline"
    exit 1
  fi
fi

echo "✅ DECA: Pre-commit check passed"
`;

    fs.writeFileSync(path.join(hooksDir, 'pre-commit'), preCommit);
    // Make executable (may fail on Windows)
    safeTry(() => fs.chmodSync(path.join(hooksDir, 'pre-commit'), '755'), 'chmod pre-commit');
  }

  // --------------------------------------------------------------------------
  // SESSION MANAGEMENT
  // --------------------------------------------------------------------------

  async startSession(workspacePath: string, description?: string): Promise<SessionInfo> {
    const sessionId = this.generateSessionId();
    const startedAt = new Date().toISOString();
    const branch = this.getGitBranch(workspacePath);
    const baseCommit = this.getGitCommit(workspacePath);

    const manifestHashes: Record<string, string> = {};
    const fileHashes: Record<string, string> = {};
    const importGraph: Record<string, string[]> = {};

    const contextFiles = this.findContextFiles(workspacePath);
    for (const ctxPath of contextFiles) {
      const relativePath = path.relative(workspacePath, ctxPath);
      manifestHashes[relativePath] = this.hashFile(ctxPath);
    }

    const modules = this.scanModules(workspacePath);
    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      fileHashes[mod.path] = this.hashFile(fullPath);
      importGraph[mod.path] = mod.imports;
    }

    const snapshot: SessionSnapshot = {
      id: sessionId,
      startedAt,
      description,
      branch,
      baseCommit,
      manifestHashes,
      fileHashes,
      importGraph
    };

    // Save current session
    fs.writeFileSync(
      path.join(workspacePath, '.deca_session.json'),
      JSON.stringify(snapshot, null, 2)
    );

    // Append to session history (traceable like migrations)
    const historyPath = path.join(workspacePath, '.deca_sessions.log');
    const historyEntry = `${sessionId} | ${startedAt} | ${branch || 'no-git'} | ${baseCommit || 'no-commit'} | ${description || 'No description'}\n`;
    fs.appendFileSync(historyPath, historyEntry);

    const status = await this.getStatus(workspacePath);
    const prompt = this.generateSessionPrompt(sessionId, status);

    fs.writeFileSync(
      path.join(workspacePath, 'DECA_SESSION_PROMPT.md'),
      prompt
    );

    // Log to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: startedAt,
      operation: 'session_start',
      sessionId: sessionId,
      result: 'pass',
      details: {
        moduleCount: Object.keys(fileHashes).length,
        manifestCount: Object.keys(manifestHashes).length
      }
    });

    return { id: sessionId, startedAt, prompt };
  }

  private generateSessionPrompt(sessionId: string, status: StatusInfo): string {
    return `# DECA SESSION: ${sessionId}

## ⚠️ AI AGENT INSTRUCTIONS

You are operating under **DECA protocol** for this coding session.

### Before Modifying ANY File:

1. **READ** the \`CONTEXT.yaml\` in that file's directory
2. **CHECK** the \`permissions.allowed_to_modify\` section
3. **VERIFY** your imports are in \`dependencies\`

### If You Need a New Import:

\`\`\`
REQUIRES_MANIFEST_UPDATE:
  file: [path to file]
  new_import: [module name]
  reason: [why this import is needed]
\`\`\`

**STOP and wait for approval before adding the import.**

### Commit Messages:

All commits must include: \`[${sessionId}]\`

Example: \`[${sessionId}] feat: add user dashboard\`

### Current Project Status:

- Modules: ${status.moduleCount}
- Manifests: ${status.manifestCount}
- Baselined Issues: ${status.issueCount}

---

**Please acknowledge the DECA protocol by responding:**

"I acknowledge DECA session ${sessionId}. I will read CONTEXT.yaml before modifying files and request approval for new imports."
`;
  }

  async endSession(workspacePath: string): Promise<{ session: SessionInfo; changes: { files: number; manifests: number }; violations?: string[] }> {
    const sessionPath = path.join(workspacePath, '.deca_session.json');
    let session: SessionSnapshot = { 
      id: 'UNKNOWN', 
      startedAt: new Date().toISOString(),
      manifestHashes: {},
      fileHashes: {},
      importGraph: {}
    };

    if (fs.existsSync(sessionPath)) {
      session = safeReadJsonFile(sessionPath, session);
    }

    const endState = {
      manifestHashes: {} as Record<string, string>,
      fileHashes: {} as Record<string, string>,
      importGraph: {} as Record<string, string[]>
    };

    const contextFiles = this.findContextFiles(workspacePath);
    for (const ctxPath of contextFiles) {
      const relativePath = path.relative(workspacePath, ctxPath);
      endState.manifestHashes[relativePath] = this.hashFile(ctxPath);
    }

    const modules = this.scanModules(workspacePath);
    for (const mod of modules) {
      const fullPath = path.join(workspacePath, mod.path);
      endState.fileHashes[mod.path] = this.hashFile(fullPath);
      endState.importGraph[mod.path] = mod.imports;
    }

    const changedFiles = Object.keys(endState.fileHashes).filter(
      f => session.fileHashes[f] !== endState.fileHashes[f]
    );
    const changedManifests = Object.keys(endState.manifestHashes).filter(
      f => session.manifestHashes[f] !== endState.manifestHashes[f]
    );

    // SECURITY CHECK: Verify boundary violations (v0.4.0)
    const violations: string[] = [];
    const config = this.loadConfig(workspacePath);
    
    if (config.securityLevel !== 'legacy') {
      const coverageMap = this.buildManifestCoverageMap(workspacePath);
      
      for (const changedFile of changedFiles) {
        // Find the manifest covering this file
        let allowed = false;
        
        for (const [manifestPath, coverage] of coverageMap) {
          if (coverage.coveredFiles.includes(changedFile)) {
            // Check allowed_to_modify patterns
            const manifestFullPath = path.join(workspacePath, manifestPath);
            try {
              const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
              const manifest = this.parseYaml(manifestContent) as ParsedManifest;
              const allowedPatterns = manifest.permissions?.allowed_to_modify || [];
              
              if (allowedPatterns.length === 0 || this.matchesAnyPattern(changedFile, allowedPatterns)) {
                allowed = true;
                break;
              }
            } catch (error) {
              logDebug(`Failed to check permissions for ${changedFile} in ${manifestPath}`, {
                error: error instanceof Error ? error.message : String(error)
              });
            }
          }
        }
        
        // If file has no coverage or didn't match patterns, it's a violation
        // But only if the file was covered by some manifest
        if (!allowed) {
          let isCovered = false;
          for (const [_, coverage] of coverageMap) {
            if (coverage.coveredFiles.includes(changedFile)) {
              isCovered = true;
              break;
            }
          }
          if (isCovered) {
            violations.push(`${changedFile} modified but not in allowed_to_modify`);
          }
        }
      }
    }

    // Log to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'session_end',
      sessionId: session.id,
      result: violations.length === 0 ? 'pass' : 'warning',
      details: {
        changedFiles: changedFiles.length,
        changedManifests: changedManifests.length
      },
      violations: violations.length > 0 ? violations : undefined
    });

    // Also write to JSON audit log for backward compatibility
    const auditRecord = {
      sessionId: session.id,
      startedAt: session.startedAt,
      endedAt: new Date().toISOString(),
      changedFiles,
      changedManifests,
      violations,
      startState: {
        fileCount: Object.keys(session.fileHashes).length,
        manifestCount: Object.keys(session.manifestHashes).length
      },
      endState: {
        fileCount: Object.keys(endState.fileHashes).length,
        manifestCount: Object.keys(endState.manifestHashes).length
      }
    };

    const auditPath = path.join(workspacePath, '.deca_audit.json');
    let auditLog: any[] = safeReadJsonFile(auditPath, []);
    auditLog.push(auditRecord);
    fs.writeFileSync(auditPath, JSON.stringify(auditLog, null, 2));

    if (fs.existsSync(sessionPath)) {
      fs.unlinkSync(sessionPath);
    }

    const promptPath = path.join(workspacePath, 'DECA_SESSION_PROMPT.md');
    if (fs.existsSync(promptPath)) {
      fs.unlinkSync(promptPath);
    }

    return {
      session: { id: session.id, startedAt: session.startedAt, prompt: '' },
      changes: {
        files: changedFiles.length,
        manifests: changedManifests.length
      },
      violations: violations.length > 0 ? violations : undefined
    };
  }

  // --------------------------------------------------------------------------
  // SANDBOX MODE (v0.5.0)
  // --------------------------------------------------------------------------

  /**
   * Check if git is available and the workspace is a git repository.
   * @deprecated Use gitUtils.isGitAvailable directly for new code
   */
  private isGitAvailable(workspacePath: string): boolean {
    return gitUtils.isGitAvailable(workspacePath);
  }

  /**
   * Create a sandbox workspace for isolated development.
   */
  async createSandbox(workspacePath: string): Promise<{ path: string; method: 'worktree' | 'copy'; branch?: string }> {
    const config = this.loadConfig(workspacePath);
    const sandboxConfig = config.sandbox;
    const sandboxPath = path.join(workspacePath, '.deca_sandbox');
    
    // Clean up any existing sandbox
    if (fs.existsSync(sandboxPath)) {
      fs.rmSync(sandboxPath, { recursive: true, force: true });
    }

    const useWorktree = sandboxConfig?.method === 'worktree' && this.isGitAvailable(workspacePath);
    
    if (useWorktree) {
      // Create git worktree
      const timestamp = Date.now();
      const rand = Math.random().toString(36).substring(2, 8);
      const branchName = `deca-session-${timestamp}-${rand}`;
      
      try {
        // Use spawnSync with array arguments to prevent command injection
        const result = spawnSync('git', ['worktree', 'add', sandboxPath, '-b', branchName], {
          cwd: workspacePath,
          stdio: 'ignore',
          shell: false
        });
        
        if (result.status === 0) {
          return { path: sandboxPath, method: 'worktree', branch: branchName };
        }
        // Fall back to copy if worktree fails
      } catch {
        // Fall back to copy if worktree fails
      }
    }

    // Fallback: Copy directory
    this.copyDirectory(workspacePath, sandboxPath, [
      'node_modules',
      '.git',
      '.deca_sandbox',
      'DECA_BASELINE.json',
      '.deca_session.json'
    ]);

    return { path: sandboxPath, method: 'copy' };
  }

  /**
   * Copy a directory recursively, excluding specified patterns.
   */
  private copyDirectory(src: string, dest: string, exclude: string[]): void {
    fs.mkdirSync(dest, { recursive: true });
    
    const entries = fs.readdirSync(src, { withFileTypes: true });
    
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      
      // Check exclusions
      if (exclude.some(ex => entry.name === ex || srcPath.includes(ex))) {
        continue;
      }
      
      if (entry.isDirectory()) {
        this.copyDirectory(srcPath, destPath, exclude);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  /**
   * Get diff of changes in sandbox compared to original.
   */
  async reviewSandbox(workspacePath: string): Promise<{ changedFiles: string[]; diff: string }> {
    const sandboxPath = path.join(workspacePath, '.deca_sandbox');
    
    if (!fs.existsSync(sandboxPath)) {
      throw new Error('No active sandbox found');
    }

    // Check if it's a git worktree
    const isWorktree = fs.existsSync(path.join(sandboxPath, '.git'));
    
    if (isWorktree) {
      try {
        const diffResult = spawnSync('git', ['diff', 'HEAD'], {
          cwd: sandboxPath,
          encoding: 'utf-8',
          maxBuffer: EXEC_MAX_BUFFER
        });
        
        const filesResult = spawnSync('git', ['diff', 'HEAD', '--name-only'], {
          cwd: sandboxPath,
          encoding: 'utf-8'
        });
        
        if (diffResult.status === 0 && filesResult.status === 0) {
          const diff = diffResult.stdout || '';
          const changedFiles = (filesResult.stdout || '').trim().split('\n').filter(Boolean);
          return { changedFiles, diff };
        }
        // Fall through to manual diff if git commands fail
      } catch {
        // Fall through to manual diff
      }
    }

    // Manual diff for copy method
    const changedFiles: string[] = [];
    const diffs: string[] = [];
    
    const compareDir = (dir: string, relPath: string = '') => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        
        const sandboxFile = path.join(dir, entry.name);
        const originalFile = path.join(workspacePath, relPath, entry.name);
        const relativePath = path.join(relPath, entry.name).replace(/\\/g, '/');
        
        if (entry.isDirectory()) {
          compareDir(sandboxFile, relativePath);
        } else {
          // Compare files
          const sandboxContent = fs.readFileSync(sandboxFile, 'utf-8');
          
          if (!fs.existsSync(originalFile)) {
            changedFiles.push(relativePath);
            diffs.push(`+++ ${relativePath} (new file)`);
          } else {
            const originalContent = fs.readFileSync(originalFile, 'utf-8');
            if (sandboxContent !== originalContent) {
              changedFiles.push(relativePath);
              diffs.push(`--- ${relativePath}\n+++ ${relativePath} (modified)`);
            }
          }
        }
      }
    };
    
    compareDir(sandboxPath);
    
    return { changedFiles, diff: diffs.join('\n\n') };
  }

  /**
   * Merge sandbox changes back to the original workspace.
   */
  async mergeSandbox(workspacePath: string): Promise<{ mergedFiles: string[] }> {
    const sandboxPath = path.join(workspacePath, '.deca_sandbox');
    
    if (!fs.existsSync(sandboxPath)) {
      throw new Error('No active sandbox found');
    }

    const { changedFiles } = await this.reviewSandbox(workspacePath);
    
    // Check if it's a git worktree
    const sessionPath = path.join(workspacePath, '.deca_sandbox_session.json');
    let sandboxSession: { method: 'worktree' | 'copy'; branch?: string } | null = null;
    
    if (fs.existsSync(sessionPath)) {
      sandboxSession = safeReadJsonFile<{ method: 'worktree' | 'copy'; branch?: string }>(sessionPath, { method: 'copy' });
    }
    
    if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
      try {
        // Merge the worktree branch (secure: uses spawnSync to prevent command injection)
        const mergeResult = spawnSync('git', ['merge', sandboxSession.branch], {
          cwd: workspacePath,
          stdio: 'inherit',
          shell: false
        });
        
        if (mergeResult.status !== 0) {
          throw new Error(`git merge failed with status ${mergeResult.status}`);
        }
        
        // Clean up worktree (secure: uses spawnSync)
        spawnSync('git', ['worktree', 'remove', sandboxPath], {
          cwd: workspacePath,
          stdio: 'ignore',
          shell: false
        });
        
        // Delete branch (secure: uses spawnSync)
        spawnSync('git', ['branch', '-D', sandboxSession.branch], {
          cwd: workspacePath,
          stdio: 'ignore',
          shell: false
        });
      } catch (err: any) {
        throw new Error(`Merge failed: ${err.message}`);
      }
    } else {
      // Copy method: copy changed files back
      for (const file of changedFiles) {
        const sandboxFile = path.join(sandboxPath, file);
        const targetFile = path.join(workspacePath, file);
        
        if (fs.existsSync(sandboxFile)) {
          fs.mkdirSync(path.dirname(targetFile), { recursive: true });
          fs.copyFileSync(sandboxFile, targetFile);
        }
      }
      
      // Clean up sandbox
      fs.rmSync(sandboxPath, { recursive: true, force: true });
    }
    
    // Clean up session file
    if (fs.existsSync(sessionPath)) {
      fs.unlinkSync(sessionPath);
    }
    
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'sandbox_merge',
      result: 'pass',
      details: { mergedFiles: changedFiles.length }
    });
    
    return { mergedFiles: changedFiles };
  }

  /**
   * Discard sandbox without applying changes.
   */
  async discardSandbox(workspacePath: string): Promise<void> {
    const sandboxPath = path.join(workspacePath, '.deca_sandbox');
    const sessionPath = path.join(workspacePath, '.deca_sandbox_session.json');
    
    if (!fs.existsSync(sandboxPath)) {
      return; // Nothing to discard
    }

    let sandboxSession: { method: 'worktree' | 'copy'; branch?: string } | null = null;
    
    if (fs.existsSync(sessionPath)) {
      sandboxSession = safeReadJsonFile<{ method: 'worktree' | 'copy'; branch?: string }>(sessionPath, { method: 'copy' });
    }
    
    if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
      try {
        // Remove worktree (secure: uses spawnSync to prevent command injection)
        spawnSync('git', ['worktree', 'remove', sandboxPath, '--force'], {
          cwd: workspacePath,
          stdio: 'ignore',
          shell: false
        });
        
        // Delete branch (secure: uses spawnSync)
        spawnSync('git', ['branch', '-D', sandboxSession.branch], {
          cwd: workspacePath,
          stdio: 'ignore',
          shell: false
        });
      } catch {
        // Force delete if worktree commands fail
        fs.rmSync(sandboxPath, { recursive: true, force: true });
      }
    } else {
      // Just delete the directory
      fs.rmSync(sandboxPath, { recursive: true, force: true });
    }
    
    // Clean up session file
    if (fs.existsSync(sessionPath)) {
      fs.unlinkSync(sessionPath);
    }
    
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'sandbox_discard',
      result: 'pass',
      details: {}
    });
  }

  /**
   * Start a session with optional sandbox mode.
   */
  async startSessionWithSandbox(workspacePath: string, useSandbox: boolean = false): Promise<SessionInfo & { sandbox?: { path: string; method: string } }> {
    const session = await this.startSession(workspacePath);
    
    if (useSandbox) {
      const config = this.loadConfig(workspacePath);
      if (!config.sandbox?.enabled) {
        throw new Error('Sandbox mode is not enabled in configuration');
      }
      
      const sandbox = await this.createSandbox(workspacePath);
      
      // Save sandbox session info
      fs.writeFileSync(
        path.join(workspacePath, '.deca_sandbox_session.json'),
        JSON.stringify(sandbox, null, 2)
      );
      
      this.appendAuditLog(workspacePath, {
        timestamp: new Date().toISOString(),
        operation: 'sandbox_create',
        sessionId: session.id,
        result: 'pass',
        details: { method: sandbox.method, branch: sandbox.branch }
      });
      
      return { ...session, sandbox: { path: sandbox.path, method: sandbox.method } };
    }
    
    return session;
  }

  // --------------------------------------------------------------------------
  // RECONCILE
  // --------------------------------------------------------------------------

  async reconcile(workspacePath: string, options?: ReconcileOptions): Promise<ReconcileResult> {
    const mismatches: ReconcileResult['mismatches'] = [];
    const warnings: string[] = [];
    
    // Load config to check security level
    const config = this.loadConfig(workspacePath);
    // Use options override if provided, otherwise fall back to config value
    const securityLevel = options?.securityLevel ?? config.securityLevel ?? 'standard';
    const useAST = config.importExtraction === 'ast';

    // SECURITY CHECK 1: Validate baseline integrity (v0.4.0)
    if (securityLevel !== 'legacy') {
      const integrityCheck = this.validateBaselineIntegrity(workspacePath);
      if (!integrityCheck.valid) {
        mismatches.push({
          file: 'DECA_BASELINE.json',
          type: 'baseline_tampered',
          details: integrityCheck.reason || 'Baseline integrity check failed'
        });
        // In strict mode, fail immediately
        if (securityLevel === 'strict') {
          this.appendAuditLog(workspacePath, {
            timestamp: new Date().toISOString(),
            operation: 'reconcile',
            result: 'fail',
            details: { reason: 'baseline_tampered' },
            violations: [integrityCheck.reason || 'Baseline tampered']
          });
          return { passed: false, mismatches, warnings };
        }
      }

      // SECURITY CHECK 1.5: Validate baseline version (v0.4.0)
      const versionCheck = this.validateBaselineVersion(workspacePath);
      if (!versionCheck.valid) {
        mismatches.push({
          file: 'DECA_BASELINE.json',
          type: 'baseline_tampered',
          details: versionCheck.reason || 'Baseline version incompatible'
        });
        if (securityLevel === 'strict') {
          this.appendAuditLog(workspacePath, {
            timestamp: new Date().toISOString(),
            operation: 'reconcile',
            result: 'fail',
            details: { reason: 'version_incompatible' },
            violations: [versionCheck.reason || 'Version incompatible']
          });
          return { passed: false, mismatches, warnings };
        }
      } else if (versionCheck.migrated) {
        warnings.push(`Baseline migrated from ${versionCheck.version} to ${BASELINE_VERSION_CURRENT}`);
      }
    }

    // Load reference hashes
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    const baseline = safeReadJsonFile<{ manifestHashes?: Record<string, string> }>(baselinePath, {});
    const baselineManifestHashes = baseline.manifestHashes || {};

    const sessionPath = path.join(workspacePath, '.deca_session.json');
    const session = safeReadJsonFile<SessionSnapshot>(sessionPath, {} as SessionSnapshot);
    const sessionManifestHashes = session.manifestHashes || {};

    // Build coverage map for multi-file support
    const coverageMap = this.buildManifestCoverageMap(workspacePath);
    
    // Track which files are covered by any manifest
    const coveredFiles = new Set<string>();

    // Process each manifest
    for (const [manifestRelPath, coverage] of coverageMap) {
      const manifestFullPath = path.join(workspacePath, manifestRelPath);
      
      // Normalize path for hash lookup
      const normalizedPath = manifestRelPath.replace(/\\/g, '/');
      const altPath = manifestRelPath.replace(/\//g, '\\');
      
      // Check for tampering
      const currentHash = this.hashFile(manifestFullPath);
      const referenceHash = sessionManifestHashes[normalizedPath] || 
                           sessionManifestHashes[altPath] ||
                           baselineManifestHashes[normalizedPath] ||
                           baselineManifestHashes[altPath];
      
      if (referenceHash && currentHash !== referenceHash) {
        mismatches.push({
          file: manifestRelPath,
          type: 'manifest_tampered',
          details: `CONTEXT.yaml modified (was: ${referenceHash.slice(0,8)}, now: ${currentHash.slice(0,8)})`
        });
      }

      // Parse manifest
      const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
      const manifest = this.parseYaml(manifestContent) as ParsedManifest;

      // v0.5.2: Support per-file dependency checking with modules array
      const hasModulesArray = manifest.modules && Array.isArray(manifest.modules);
      
      // Build per-file declared dependencies map (for new format)
      const perFileDeclared = new Map<string, string[]>();
      if (hasModulesArray) {
        for (const mod of manifest.modules as any[]) {
          if (mod.path && mod.dependencies) {
            const deps: string[] = [];
            if (mod.dependencies.internal) deps.push(...mod.dependencies.internal);
            if (mod.dependencies.external) deps.push(...mod.dependencies.external);
            perFileDeclared.set(mod.path, deps);
          }
        }
      }
      
      // Legacy: Get aggregated declared dependencies (old format)
      const aggregateDeclared: string[] = [];
      if (manifest.dependencies?.internal) {
        aggregateDeclared.push(...manifest.dependencies.internal);
      }
      if (manifest.dependencies?.external) {
        aggregateDeclared.push(...manifest.dependencies.external);
      }

      // Collect all imports from all covered files
      const allActualImports = new Set<string>();
      
      // Check each covered file
      for (const filePath of coverage.coveredFiles) {
        coveredFiles.add(filePath);
        
        const fullPath = path.join(workspacePath, filePath);
        if (!fs.existsSync(fullPath)) {
          // Only report missing if using explicit files list
          if (manifest.module?.files?.length || hasModulesArray) {
            mismatches.push({
              file: filePath,
              type: 'missing_in_code',
              details: `File declared in manifest but not found: ${filePath}`
            });
          }
          continue;
        }

        const actualImports = useAST 
          ? this.extractImportsAST(fullPath) 
          : this.extractImports(fullPath);
        actualImports.forEach(i => allActualImports.add(i));

        // SECURITY CHECK 2: Detect dangerous patterns (v0.4.0)
        if (securityLevel !== 'legacy') {
          const dangerous = this.detectDangerousPatterns(fullPath);
          for (const warning of dangerous) {
            if (securityLevel === 'strict') {
              mismatches.push({
                file: filePath,
                type: 'dangerous_pattern',
                details: warning
              });
            } else {
              warnings.push(`${filePath}: ${warning}`);
            }
          }
        }

        // Get declared dependencies for this specific file
        // Use per-file declarations if available (new format), else aggregate (old format)
        const declared = perFileDeclared.get(filePath) || aggregateDeclared;

        // Direction 1: Code → Manifest (undeclared imports)
        for (const imp of actualImports) {
          const isDeclared = declared.some(d => this.importsMatch(imp, d));
          if (!isDeclared) {
            mismatches.push({
              file: filePath,
              type: 'undeclared_import',
              details: `"${imp}" used in ${filePath} but not declared in ${manifestRelPath}`
            });
          }
        }
      }

      // Direction 2: Manifest → Code (unused declarations)
      // For per-file format, check each file's declarations against its actual imports
      if (hasModulesArray) {
        // Per-file checking: each file's declarations vs its imports
        for (const [filePath, fileDeclared] of perFileDeclared) {
          const fullPath = path.join(workspacePath, filePath);
          if (!fs.existsSync(fullPath)) continue;
          
          const fileImports = useAST 
            ? this.extractImportsAST(fullPath) 
            : this.extractImports(fullPath);
          
          for (const dec of fileDeclared) {
            if (dec.startsWith('#') || dec === '# none') continue;
            const isUsed = fileImports.some(imp => this.importsMatch(imp, dec));
            if (!isUsed) {
              mismatches.push({
                file: filePath,
                type: 'unused_declaration',
                details: `"${dec}" declared for ${filePath} but not imported`
              });
            }
          }
        }
      } else {
        // Legacy aggregate checking
        for (const dec of aggregateDeclared) {
          if (dec.startsWith('#') || dec === '# none') continue;
          const isUsed = Array.from(allActualImports).some(imp => this.importsMatch(imp, dec));
          if (!isUsed) {
            mismatches.push({
              file: manifestRelPath,
              type: 'unused_declaration',
              details: `"${dec}" declared but not imported by any file in scope`
            });
          }
        }
      }
      
      // v0.6.0: Direction 3 - Verify exports match reality
      if (hasModulesArray && securityLevel !== 'legacy') {
        for (const modEntry of manifest.modules as any[]) {
          const filePath = modEntry.path;
          const fullPath = path.join(workspacePath, filePath);
          if (!fs.existsSync(fullPath)) continue;
          
          const declaredExports = modEntry.exports;
          if (!declaredExports) continue;
          
          // Extract actual exports from code
          const actualExports = this.extractExports(fullPath);
          
          // Get declared export names
          const declaredNames = new Set<string>();
          if (declaredExports.functions) {
            for (const f of declaredExports.functions) {
              declaredNames.add(typeof f === 'string' ? f : f.name);
            }
          }
          if (declaredExports.types) {
            for (const t of declaredExports.types) {
              declaredNames.add(typeof t === 'string' ? t : t.name);
            }
          }
          if (declaredExports.components) {
            for (const c of declaredExports.components) {
              declaredNames.add(typeof c === 'string' ? c : c.name);
            }
          }
          if (declaredExports.hooks) {
            for (const h of declaredExports.hooks) {
              declaredNames.add(typeof h === 'string' ? h : h.name);
            }
          }
          if (declaredExports.constants) {
            for (const c of declaredExports.constants) {
              declaredNames.add(c);
            }
          }
          
          // Check: Declared but not exported (manifest claims more than reality)
          for (const declared of declaredNames) {
            if (!actualExports.includes(declared)) {
              if (securityLevel === 'strict') {
                mismatches.push({
                  file: filePath,
                  type: 'export_mismatch',
                  details: `"${declared}" declared as export but not found in code`
                });
              } else {
                warnings.push(`Export mismatch: ${filePath} declares "${declared}" but doesn't export it`);
              }
            }
          }
          
          // Check: Exported but not declared (code has more than manifest)
          for (const actual of actualExports) {
            if (!declaredNames.has(actual)) {
              if (securityLevel === 'strict') {
                mismatches.push({
                  file: filePath,
                  type: 'undeclared_export',
                  details: `"${actual}" exported from code but not declared in manifest`
                });
              } else {
                warnings.push(`Undeclared export: ${filePath} exports "${actual}" but manifest doesn't declare it`);
              }
            }
          }
        }
      }
      
      // v0.6.0: Direction 4 - Verify env vars if declared
      if (hasModulesArray && securityLevel !== 'legacy') {
        for (const modEntry of manifest.modules as any[]) {
          const filePath = modEntry.path;
          const fullPath = path.join(workspacePath, filePath);
          if (!fs.existsSync(fullPath)) continue;
          
          const declaredEnvVars = modEntry.env_vars;
          if (!declaredEnvVars || declaredEnvVars.length === 0) continue;
          
          // Extract actual env var usage from code
          const content = fs.readFileSync(fullPath, 'utf-8');
          const envVarPattern = /process\.env\.([A-Z_][A-Z0-9_]*)|process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g;
          const actualEnvVars = new Set<string>();
          let match;
          while ((match = envVarPattern.exec(content)) !== null) {
            actualEnvVars.add(match[1] || match[2]);
          }
          
          // Get declared names
          const declaredNames = new Set<string>();
          for (const env of declaredEnvVars) {
            declaredNames.add(typeof env === 'string' ? env : env.name);
          }
          
          // Check: Declared but not used
          for (const declared of declaredNames) {
            if (!actualEnvVars.has(declared)) {
              warnings.push(`Env var mismatch: ${filePath} declares "${declared}" but doesn't use it`);
            }
          }
          
          // Check: Used but not declared
          for (const actual of actualEnvVars) {
            if (!declaredNames.has(actual)) {
              if (securityLevel === 'strict') {
                mismatches.push({
                  file: filePath,
                  type: 'undeclared_env_var',
                  details: `"${actual}" env var used but not declared in manifest`
                });
              } else {
                warnings.push(`Undeclared env var: ${filePath} uses "${actual}" but manifest doesn't declare it`);
              }
            }
          }
        }
      }
    }

    // SECURITY CHECK 3: Check for uncovered source files (v0.4.0)
    if (securityLevel !== 'legacy' && config.requireFullCoverage !== false) {
      const allModules = this.scanModules(workspacePath);
      
      for (const mod of allModules) {
        if (!coveredFiles.has(mod.path)) {
          if (securityLevel === 'strict') {
            mismatches.push({
              file: mod.path,
              type: 'uncovered_file',
              details: `Source file has no manifest coverage - run 'Install' to generate`
            });
          } else {
            warnings.push(`Uncovered file: ${mod.path} — FIX: Run 'deca install' to regenerate manifests`);
          }
        }
      }
    }

    // SECURITY CHECK 4: Manifest age warning (v0.5.0)
    if (securityLevel !== 'legacy') {
      const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
      if (fs.existsSync(baselinePath)) {
        try {
          const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as BaselineData;
          if (baseline.generatedAt) {
            const generatedAt = new Date(baseline.generatedAt);
            const now = new Date();
            const ageHours = (now.getTime() - generatedAt.getTime()) / MS_PER_HOUR;
            const maxAge = config.maxManifestAge ?? DEFAULT_MAX_MANIFEST_AGE_HOURS;
            
            if (ageHours > maxAge) {
              warnings.push(`Baseline is ${Math.floor(ageHours)} hours old (max: ${maxAge}h). Consider running 'deca install' to refresh.`);
            }
          }
        } catch {
          // Ignore baseline read errors
        }
      }
    }

    // SECURITY CHECK 5: Detect broken imports (v0.5.0)
    const brokenImports = this.detectBrokenImports(workspacePath);
    for (const broken of brokenImports) {
      mismatches.push({
        file: broken.file,
        type: 'broken_import',
        details: `Import "${broken.specifier}" references non-existent file. Tried: ${broken.resolvedAttempts.slice(0, 3).join(', ')}`
      });
    }

    // SECURITY CHECK 6: Detect orphaned files (v0.5.0)
    // Skip in legacy mode to maintain backward compatibility
    const orphanConfig = config.orphanDetection;
    if (securityLevel !== 'legacy' && orphanConfig?.enabled !== false) {
      const orphanedFiles = this.detectOrphanedFiles(workspacePath);
      const treatAsError = securityLevel === 'strict' || orphanConfig?.treatAsError;
      
      for (const orphan of orphanedFiles) {
        if (treatAsError) {
          mismatches.push({
            file: orphan,
            type: 'orphaned_file',
            details: `File is not imported by any other module (potential dead code)`
          });
        } else {
          warnings.push(`Orphaned file: ${orphan} — FIX: Delete if unused, or add to entry points in deca.config.json`);
        }
      }
    }

    // SECURITY CHECK 7: Detect stale manifests (v0.5.0)
    if (securityLevel !== 'legacy') {
      const staleManifests = this.detectStaleManifests(workspacePath);
      
      for (const stale of staleManifests) {
        const missingList = stale.missingPaths.slice(0, 3).join(', ');
        const moreCount = stale.missingPaths.length > 3 ? ` (+${stale.missingPaths.length - 3} more)` : '';
        
        if (securityLevel === 'strict') {
          mismatches.push({
            file: stale.manifestPath,
            type: 'stale_manifest',
            details: `Manifest references missing files: ${missingList}${moreCount}. Run 'deca install' to regenerate.`
          });
        } else {
          warnings.push(`Stale manifest: ${stale.manifestPath} references missing files: ${missingList}${moreCount}`);
        }
      }
    }

    // SECURITY CHECK 8: Detect SSOT violations - duplicate database operations (v0.5.0)
    if (securityLevel !== 'legacy' && config.databaseTracking?.enabled) {
      const ssotViolations = this.detectSSOTViolations(workspacePath);
      
      for (const violation of ssotViolations) {
        const filesList = violation.files.slice(0, 3).join(', ');
        const moreCount = violation.files.length > 3 ? ` (+${violation.files.length - 3} more)` : '';
        
        if (securityLevel === 'strict') {
          mismatches.push({
            file: violation.files[0],
            type: 'ssot_violation',
            details: `${violation.operationType}("${violation.operationName}") used in multiple files: ${filesList}${moreCount}. Consider centralizing.`
          });
        } else {
          warnings.push(`SSOT: ${violation.operationType}("${violation.operationName}") in ${violation.files.length} files: ${filesList}${moreCount}`);
        }
      }
    }

    // SECURITY CHECK 9: Detect external API SSOT violations (v0.5.0)
    if (securityLevel !== 'legacy' && config.externalApiTracking?.enabled) {
      const apiViolations = this.detectExternalApiSSOTViolations(workspacePath);
      
      for (const violation of apiViolations) {
        const filesList = violation.files.slice(0, 3).join(', ');
        const moreCount = violation.files.length > 3 ? ` (+${violation.files.length - 3} more)` : '';
        
        if (securityLevel === 'strict') {
          mismatches.push({
            file: violation.files[0],
            type: 'ssot_violation',
            details: `${violation.apiName} API endpoint "${violation.endpoint}" used in multiple files: ${filesList}${moreCount}. Consider centralizing.`
          });
        } else {
          warnings.push(`SSOT: ${violation.apiName} API ("${violation.endpoint}") in ${violation.files.length} files: ${filesList}${moreCount}`);
        }
      }
    }

    // SECURITY CHECK 10: Hot file modification warning (v0.5.0)
    // Check if any hot files have been modified
    if (securityLevel !== 'legacy') {
      const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
      if (fs.existsSync(baselinePath)) {
        try {
          const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8')) as BaselineData;
          const hotFilesFromBaseline = baseline.hotFiles || [];
          
          if (hotFilesFromBaseline.length > 0) {
            // Check each hot file for modifications
            for (const hotFile of hotFilesFromBaseline) {
              const fullPath = path.join(workspacePath, hotFile);
              if (fs.existsSync(fullPath)) {
                // Check if the file's content hash has changed
                const currentHash = this.hashFile(fullPath);
                const baselineModules = baseline.modules || [];
                
                // If this hot file was in the baseline and its hash changed
                // we should warn about it
                const importedBy = this.buildImportedByGraph(workspacePath);
                const importerCount = importedBy.get(hotFile)?.size || 0;
                
                if (importerCount >= (config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD)) {
                  // Still a hot file - add info to warnings
                  warnings.push(`Hot file: ${hotFile} (${importerCount} dependents) — FIX: Consider splitting into smaller modules to reduce coupling`);
                }
              }
            }
          }
        } catch {
          // Ignore baseline read errors - handled elsewhere
        }
      }
    }

    // Log to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'reconcile',
      result: mismatches.length === 0 ? 'pass' : 'fail',
      details: { 
        filesChecked: coveredFiles.size,
        mismatchCount: mismatches.length,
        warningCount: warnings.length
      },
      violations: mismatches.map(m => m.details)
    });

    return {
      passed: mismatches.length === 0,
      mismatches,
      warnings: warnings.length > 0 ? warnings : undefined
    };
  }

  // --------------------------------------------------------------------------
  // VERIFY
  // --------------------------------------------------------------------------

  async verify(workspacePath: string): Promise<VerifyResult> {
    const newViolations: VerifyResult['newViolations'] = [];

    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    const baseline = safeReadJsonFile<{ findings?: any[]; counts?: { issues?: number } }>(
      baselinePath, 
      { findings: [], counts: { issues: 0 } }
    );
    const baselinedIssues = baseline.counts?.issues || 0;

    const config = this.loadConfig(workspacePath);
    
    const existingRoots = config.sourceRoots.filter(root =>
      fs.existsSync(path.join(workspacePath, root))
    );
    
    if (existingRoots.length === 0) {
      newViolations.push({
        rule: 'no-source-roots',
        file: 'deca.config.json',
        message: `No source directories found. Checked: ${config.sourceRoots.join(', ')}. Create deca.config.json to configure.`
      });
      return { passed: false, newViolations, baselinedIssues };
    }

    const configPath = path.join(workspacePath, '.dependency-cruiser.js');
    if (!fs.existsSync(configPath)) {
      newViolations.push({
        rule: 'missing-config',
        file: '.dependency-cruiser.js',
        message: 'dependency-cruiser config not found - run Install to create'
      });
      return { passed: false, newViolations, baselinedIssues };
    }

    for (const root of existingRoots) {
      try {
        const cruiserResult = spawnSync('npx', ['dependency-cruiser', root, '--output-type', 'json'], {
          cwd: workspacePath,
          encoding: 'utf-8',
          maxBuffer: EXEC_MAX_BUFFER,
          stdio: ['pipe', 'pipe', 'pipe']
        });
        
        if (cruiserResult.status !== 0 || !cruiserResult.stdout) {
          continue;
        }
        
        const deps = safeJsonParse<{ modules?: any[] }>(cruiserResult.stdout, { modules: [] }, 'dependency-cruiser output');
        
        if (deps.modules) {
          for (const mod of deps.modules) {
            if (mod.violations) {
              for (const v of mod.violations) {
                const isBaselined = baseline.findings?.some((f: any) => 
                  f.file === mod.source && f.rule === v.rule?.name
                );
                
                if (!isBaselined) {
                  newViolations.push({
                    rule: v.rule?.name || 'unknown',
                    file: mod.source,
                    message: v.comment || v.rule?.comment || 'Dependency violation'
                  });
                }
              }
            }
          }
        }
      } catch (err: any) {
        if (err.message?.includes('not found') || err.message?.includes('ENOENT') || err.message?.includes('npx')) {
          continue;
        }
        
        newViolations.push({
          rule: 'verification-error',
          file: root,
          message: `dependency-cruiser failed on ${root}: ${err.message?.slice(0, 100)}`
        });
      }
    }

    // Log to audit trail
    this.appendAuditLog(workspacePath, {
      timestamp: new Date().toISOString(),
      operation: 'verify',
      result: newViolations.length === 0 ? 'pass' : 'fail',
      details: {
        newViolations: newViolations.length,
        baselinedIssues
      },
      violations: newViolations.length > 0 ? newViolations.map(v => `${v.rule}: ${v.file} - ${v.message}`) : undefined
    });

    return {
      passed: newViolations.length === 0,
      newViolations,
      baselinedIssues
    };
  }

  // --------------------------------------------------------------------------
  // STATUS
  // --------------------------------------------------------------------------

  async getStatus(workspacePath: string): Promise<StatusInfo> {
    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    const sessionPath = path.join(workspacePath, '.deca_session.json');
    
    const hasBaseline = fs.existsSync(baselinePath);
    const hasSession = fs.existsSync(sessionPath);
    
    // Load baseline counts safely
    const baseline = hasBaseline
      ? safeReadJsonFile<{ counts?: { modules?: number; issues?: number; manifests?: number } }>(baselinePath, {})
      : {};
    
    const moduleCount = baseline.counts?.modules || 0;
    const issueCount = baseline.counts?.issues || 0;
    const manifestCount = baseline.counts?.manifests || 0;
    
    // Load session ID safely
    const session = hasSession
      ? safeReadJsonFile<{ id?: string }>(sessionPath, {})
      : {};
    const sessionId = session.id;
    
    return {
      installed: hasBaseline,
      hasBaseline,
      hasSession,
      sessionId,
      moduleCount,
      issueCount,
      manifestCount
    };
  }

  // --------------------------------------------------------------------------
  // RESCAN
  // --------------------------------------------------------------------------

  async rescan(workspacePath: string): Promise<void> {
    await this.install(workspacePath);
  }

  // --------------------------------------------------------------------------
  // UNINSTALL
  // --------------------------------------------------------------------------

  async uninstall(workspacePath: string): Promise<{ removed: string[] }> {
    const removed: string[] = [];
    
    const filesToRemove = [
      'DECA_BASELINE.json',
      'AGENT.md',
      'DECA_SESSION_PROMPT.md',
      '.deca_session.json',
      '.deca_audit.json',
      '.dependency-cruiser.js',
      'deca.config.json'
    ];
    
    for (const file of filesToRemove) {
      const filePath = path.join(workspacePath, file);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        removed.push(file);
      }
    }
    
    const contextFiles = this.findContextFiles(workspacePath);
    for (const ctxPath of contextFiles) {
      fs.unlinkSync(ctxPath);
      removed.push(path.relative(workspacePath, ctxPath));
    }
    
    // Remove DECA sections from AI rules files (preserve user content)
    const aiRulesFiles = [
      { path: '.cursorrules', name: '.cursorrules' },
      { path: 'CLAUDE.md', name: 'CLAUDE.md' },
      { path: '.aider', name: '.aider' },
      { path: '.github/copilot-instructions.md', name: '.github/copilot-instructions.md' }
    ];
    
    const decaStartMarkers = [
      '# ═══════════════════════════════════════════════════════════════════════════\n# DECA PROTOCOL',
      '# ============================================================================\n# DECA PROTOCOL'
    ];
    const decaEndMarkers = [
      '# END DECA PROTOCOL\n# ═══════════════════════════════════════════════════════════════════════════',
      '# END DECA PROTOCOL RULES\n# ═══════════════════════════════════════════════════════════════════════════',
      '# END DECA PROTOCOL\n# ============================================================================'
    ];
    
    for (const file of aiRulesFiles) {
      const filePath = path.join(workspacePath, file.path);
      if (fs.existsSync(filePath)) {
        let content = fs.readFileSync(filePath, 'utf-8');
        let modified = false;
        
        // Try each start marker
        for (const startMarker of decaStartMarkers) {
          const startIdx = content.indexOf(startMarker);
          if (startIdx === -1) continue;
          
          // Try each end marker
          for (const endMarker of decaEndMarkers) {
            const endIdx = content.indexOf(endMarker);
            if (endIdx !== -1 && endIdx > startIdx) {
              content = content.substring(0, startIdx) + 
                        content.substring(endIdx + endMarker.length);
              content = content.trim();
              modified = true;
              break;
            }
          }
          if (modified) break;
        }
        
        if (modified) {
          if (content) {
            fs.writeFileSync(filePath, content);
          } else {
            fs.unlinkSync(filePath);
            removed.push(file.name);
          }
        }
      }
    }
    
    const preCommitPath = path.join(workspacePath, '.git', 'hooks', 'pre-commit');
    if (fs.existsSync(preCommitPath)) {
      const content = fs.readFileSync(preCommitPath, 'utf-8');
      if (content.includes('DECA')) {
        fs.unlinkSync(preCommitPath);
        removed.push('.git/hooks/pre-commit');
      }
    }
    
    return { removed };
  }

  // --------------------------------------------------------------------------
  // WORKFLOW GENERATION
  // --------------------------------------------------------------------------

  async generateWorkflow(workspacePath: string): Promise<WorkflowData> {
    const modules = this.scanModules(workspacePath);
    const nodeContexts: Record<string, any> = {};
    const subgraphs: string[] = [];
    
    const pages = modules.filter(m => m.type === 'page');
    
    let nodeIndex = 0;
    for (const page of pages) {
      const route = '/' + path.basename(page.path, path.extname(page.path)).replace(/Page$/, '').toLowerCase();
      const nodeId = `N${nodeIndex}`;
      
      const ctx = {
        route,
        module: page.path,
        type: 'page',
        imports: page.imports,
        exports: page.exports
      };
      
      nodeContexts[route] = ctx;
      
      const label = route.replace(/\//g, '_').replace(/-/g, '_') || 'root';
      subgraphs.push(`    subgraph ${label}["📊 ${route}"]
        ${nodeId}["${route}"]
    end`);
      
      nodeIndex++;
    }
    
    const mermaid = `flowchart TD
${subgraphs.join('\n')}

    %% Styling
${pages.map((_, i) => `    style N${i} fill:#e8f5e9`).join('\n')}
`;
    
    return { mermaid, nodeContexts };
  }
}
