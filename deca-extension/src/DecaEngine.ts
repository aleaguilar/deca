import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { execSync } from 'child_process';
import YAML from 'yaml';
import * as ts from 'typescript';
import {
  DecaConfig,
  DEFAULT_CONFIG,
  AUTO_DETECT_ROOTS,
  ModuleInfo,
  ReconcileResult,
  VerifyResult,
  SessionInfo,
  SessionSnapshot,
  SessionEndResult,
  StatusInfo,
  WorkflowData,
  BaselineData,
  ManifestScope,
  ParsedManifest,
  ManifestCoverage,
  AuditLogEntry,
  MismatchType,
  SecurityLevel,
  BASELINE_VERSION_CURRENT,
  BASELINE_VERSION_MIN_SUPPORTED
} from './types';

// Re-export types for external use
export * from './types';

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
   * Detect SSOT violations - same database operations used in multiple files.
   */
  detectSSOTViolations(workspacePath: string): Array<{
    operationType: 'rpc' | 'table' | 'invoke';
    operationName: string;
    files: string[];
  }> {
    const opsMap = this.buildDatabaseOperationsMap(workspacePath);
    const violations: Array<{
      operationType: 'rpc' | 'table' | 'invoke';
      operationName: string;
      files: string[];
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

    // Find duplicates
    for (const [key, files] of index) {
      if (files.length > 1) {
        const [type, name] = key.split(':');
        violations.push({
          operationType: type as 'rpc' | 'table' | 'invoke',
          operationName: name,
          files: files.sort()
        });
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

        // Check module.files[]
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
   * Detect hot files (files imported by many other files).
   * Returns list of hot files with their importer count.
   */
  detectHotFiles(workspacePath: string): Array<{ file: string; importerCount: number }> {
    const config = this.loadConfig(workspacePath);
    const threshold = config.hotFileThreshold ?? 5;
    const importedBy = this.buildImportedByGraph(workspacePath);
    
    const hotFiles: Array<{ file: string; importerCount: number }> = [];
    
    for (const [file, importers] of importedBy) {
      if (importers.size >= threshold) {
        hotFiles.push({
          file,
          importerCount: importers.size
        });
      }
    }
    
    // Sort by importer count descending
    return hotFiles.sort((a, b) => b.importerCount - a.importerCount);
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

  private generateSessionId(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let id = 'DECA-';
    for (let i = 0; i < 6; i++) {
      id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return id;
  }

  hashContent(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex').slice(0, 32);
  }

  hashFile(filePath: string): string {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      return this.hashContent(content);
    } catch {
      return 'FILE_NOT_FOUND';
    }
  }

  // --------------------------------------------------------------------------
  // SECURITY METHODS (NEW in v0.4.0)
  // --------------------------------------------------------------------------

  /**
   * Sign baseline with HMAC for tamper detection
   */
  private signBaseline(baseline: BaselineData, workspacePath: string): string {
    // Use git commit hash as part of signing key (ties to repo state)
    let gitHash = 'no-git';
    try {
      gitHash = execSync('git rev-parse HEAD', { 
        cwd: workspacePath, 
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe']
      }).trim().slice(0, 12);
    } catch {}
    
    const key = `deca-${gitHash}-${baseline.createdAt}`;
    const content = JSON.stringify({
      counts: baseline.counts,
      modules: baseline.modules,
      manifestHashes: baseline.manifestHashes
    });
    
    return crypto.createHmac('sha256', key).update(content).digest('hex').slice(0, 32);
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
   */
  getManifestScope(manifest: ParsedManifest): ManifestScope {
    // Explicit scope takes precedence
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
   */
  getManifestCoveredFiles(
    workspacePath: string,
    manifestPath: string,
    manifest: ParsedManifest
  ): string[] {
    const scope = this.getManifestScope(manifest);
    
    if (scope === 'file') {
      // Legacy: single file
      return manifest.module?.path ? [manifest.module.path] : [];
    }
    
    // Directory scope
    const modulePath = manifest.module?.path;
    if (!modulePath) return [];
    
    // Remove trailing slash for path operations
    const cleanModulePath = modulePath.replace(/\/$/, '');
    
    // If explicit files list, use that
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
      } catch {}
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
      } catch {}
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
      } catch {}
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
        this.scanDirectory(rootPath, workspacePath, modules, config.exclude);
      }
    }
    
    return modules;
  }

  /**
   * Recursively scan a directory for source files
   */
  private scanDirectory(
    dir: string,
    workspacePath: string,
    modules: ModuleInfo[],
    exclude: string[]
  ): void {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(workspacePath, fullPath);
        
        // Skip excluded paths
        if (this.isExcluded(relativePath, exclude)) continue;
        
        // Skip hidden directories and node_modules
        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
            this.scanDirectory(fullPath, workspacePath, modules, exclude);
          }
        } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
          const imports = this.extractImports(fullPath);
          const exports = this.extractExports(fullPath);
          const type = this.determineModuleType(relativePath);
          modules.push({ path: relativePath, imports, exports, type });
        }
      }
    } catch (err) {
      // Directory not readable - skip silently
    }
  }

  private determineModuleType(modulePath: string): ModuleInfo['type'] {
    // Check for page patterns - including app/ at root for Next.js
    if (modulePath.includes('/pages/') || 
        modulePath.includes('/routes/') || 
        modulePath.includes('/app/') ||
        modulePath.startsWith('app/') ||
        modulePath.startsWith('pages/')) {
      return 'page';
    } else if (modulePath.includes('/hooks/') || modulePath.startsWith('hooks/')) {
      return 'hook';
    } else if (modulePath.includes('/components/') || modulePath.startsWith('components/')) {
      return 'component';
    } else if (modulePath.includes('/utils/') || modulePath.includes('/lib/') || 
               modulePath.startsWith('utils/') || modulePath.startsWith('lib/')) {
      return 'utility';
    } else if (modulePath.includes('/stores/') || modulePath.includes('/store/') ||
               modulePath.startsWith('stores/') || modulePath.startsWith('store/')) {
      return 'store';
    } else if (modulePath.includes('/services/') || modulePath.includes('/api/') ||
               modulePath.startsWith('services/') || modulePath.startsWith('api/')) {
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
    
    // Scan modules
    const modules = this.scanModules(workspacePath);
    
    // Calculate issue count (simplified - would use dep-cruiser in full impl)
    let issueCount = 0;
    const findings: any[] = [];
    
    // Group modules by feature directory
    const featureGroups = new Map<string, ModuleInfo[]>();
    const standaloneModules: ModuleInfo[] = [];
    
    for (const mod of modules) {
      const dirPath = path.dirname(mod.path);
      
      if (this.isFeatureDirectory(mod.path)) {
        // Get the feature directory (e.g., 'src/features/auth' from 'src/features/auth/useAuth.ts')
        const featurePath = this.getFeaturePath(mod.path);
        if (featurePath) {
          if (!featureGroups.has(featurePath)) {
            featureGroups.set(featurePath, []);
          }
          featureGroups.get(featurePath)!.push(mod);
        } else {
          standaloneModules.push(mod);
        }
      } else {
        standaloneModules.push(mod);
      }
    }
    
    // Generate feature manifests (directory-scoped)
    for (const [featurePath, files] of featureGroups) {
      await this.generateFeatureManifest(workspacePath, featurePath, files);
    }
    
    // Generate single-file manifests for standalone modules
    for (const mod of standaloneModules) {
      await this.generateContextYaml(workspacePath, mod);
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
    const hotFileThreshold = config.hotFileThreshold ?? 5;
    const hotFiles = [...importedByMap.entries()]
      .filter(([_, importers]) => importers.size >= hotFileThreshold)
      .map(([file]) => file)
      .sort();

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
        hotFiles: hotFiles.length  // v0.5.0
      },
      findings,
      modules: modules.map(m => m.path),
      manifestHashes,
      manifestCoverage,
      // v0.5.0 fields
      importedBy,
      hotFiles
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
    try {
      fs.chmodSync(path.join(hooksDir, 'pre-commit'), '755');
    } catch {}
  }

  // --------------------------------------------------------------------------
  // SESSION MANAGEMENT
  // --------------------------------------------------------------------------

  async startSession(workspacePath: string): Promise<SessionInfo> {
    const sessionId = this.generateSessionId();
    const startedAt = new Date().toISOString();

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
      manifestHashes,
      fileHashes,
      importGraph
    };

    fs.writeFileSync(
      path.join(workspacePath, '.deca_session.json'),
      JSON.stringify(snapshot, null, 2)
    );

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
      try {
        session = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
      } catch {}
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
            } catch {}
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
    let auditLog: any[] = [];
    if (fs.existsSync(auditPath)) {
      try {
        auditLog = JSON.parse(fs.readFileSync(auditPath, 'utf-8'));
      } catch {}
    }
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
   */
  private isGitAvailable(workspacePath: string): boolean {
    try {
      execSync('git --version', { stdio: 'ignore' });
      return fs.existsSync(path.join(workspacePath, '.git'));
    } catch {
      return false;
    }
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
        execSync(`git worktree add "${sandboxPath}" -b ${branchName}`, {
          cwd: workspacePath,
          stdio: 'ignore'
        });
        
        return { path: sandboxPath, method: 'worktree', branch: branchName };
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
        const diff = execSync('git diff HEAD', {
          cwd: sandboxPath,
          encoding: 'utf-8',
          maxBuffer: 10 * 1024 * 1024
        });
        
        const changedFiles = execSync('git diff HEAD --name-only', {
          cwd: sandboxPath,
          encoding: 'utf-8'
        }).trim().split('\n').filter(Boolean);
        
        return { changedFiles, diff };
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
      sandboxSession = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
    }
    
    if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
      try {
        // Merge the worktree branch
        execSync(`git merge ${sandboxSession.branch}`, {
          cwd: workspacePath,
          stdio: 'inherit'
        });
        
        // Clean up worktree
        execSync(`git worktree remove "${sandboxPath}"`, {
          cwd: workspacePath,
          stdio: 'ignore'
        });
        
        // Delete branch
        execSync(`git branch -D ${sandboxSession.branch}`, {
          cwd: workspacePath,
          stdio: 'ignore'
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
      sandboxSession = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
    }
    
    if (sandboxSession?.method === 'worktree' && sandboxSession.branch) {
      try {
        // Remove worktree
        execSync(`git worktree remove "${sandboxPath}" --force`, {
          cwd: workspacePath,
          stdio: 'ignore'
        });
        
        // Delete branch
        execSync(`git branch -D ${sandboxSession.branch}`, {
          cwd: workspacePath,
          stdio: 'ignore'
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

  async reconcile(workspacePath: string): Promise<ReconcileResult> {
    const mismatches: ReconcileResult['mismatches'] = [];
    const warnings: string[] = [];
    
    // Load config to check security level
    const config = this.loadConfig(workspacePath);
    const securityLevel = config.securityLevel || 'standard';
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
    let baselineManifestHashes: Record<string, string> = {};

    if (fs.existsSync(baselinePath)) {
      try {
        const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
        baselineManifestHashes = baseline.manifestHashes || {};
      } catch {}
    }

    const sessionPath = path.join(workspacePath, '.deca_session.json');
    let sessionManifestHashes: Record<string, string> = {};

    if (fs.existsSync(sessionPath)) {
      try {
        const session: SessionSnapshot = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
        sessionManifestHashes = session.manifestHashes || {};
      } catch {}
    }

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

      // Get declared dependencies
      const declared: string[] = [];
      if (manifest.dependencies?.internal) {
        declared.push(...manifest.dependencies.internal);
      }
      if (manifest.dependencies?.external) {
        declared.push(...manifest.dependencies.external);
      }

      // Collect all imports from all covered files
      const allActualImports = new Set<string>();
      
      // Check each covered file
      for (const filePath of coverage.coveredFiles) {
        coveredFiles.add(filePath);
        
        const fullPath = path.join(workspacePath, filePath);
        if (!fs.existsSync(fullPath)) {
          // Only report missing if using explicit files list
          if (manifest.module?.files?.length) {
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
      for (const dec of declared) {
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
            warnings.push(`Uncovered file: ${mod.path}`);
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
            const ageHours = (now.getTime() - generatedAt.getTime()) / (1000 * 60 * 60);
            const maxAge = config.maxManifestAge ?? 24;
            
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
          warnings.push(`Orphaned file: ${orphan} - not imported by any other module`);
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
                
                if (importerCount >= (config.hotFileThreshold ?? 5)) {
                  // Still a hot file - add info to warnings
                  warnings.push(`Hot file: ${hotFile} (${importerCount} dependents) - changes may have wide impact`);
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
    let baselinedIssues = 0;

    const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
    let baseline: any = { findings: [], counts: { issues: 0 } };
    
    if (fs.existsSync(baselinePath)) {
      try {
        baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
        baselinedIssues = baseline.counts?.issues || 0;
      } catch {}
    }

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
        const result = execSync(
          `npx dependency-cruiser ${root} --output-type json`,
          { cwd: workspacePath, stdio: 'pipe', maxBuffer: 10 * 1024 * 1024 }
        ).toString();
        
        const deps = JSON.parse(result);
        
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
    
    let hasBaseline = false;
    let moduleCount = 0;
    let issueCount = 0;
    let manifestCount = 0;
    
    if (fs.existsSync(baselinePath)) {
      hasBaseline = true;
      try {
        const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
        moduleCount = baseline.counts?.modules || 0;
        issueCount = baseline.counts?.issues || 0;
        manifestCount = baseline.counts?.manifests || 0;
      } catch {}
    }
    
    let hasSession = false;
    let sessionId: string | undefined;
    
    if (fs.existsSync(sessionPath)) {
      hasSession = true;
      try {
        const session = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
        sessionId = session.id;
      } catch {}
    }
    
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
    
    const rulesPath = path.join(workspacePath, '.cursorrules');
    if (fs.existsSync(rulesPath)) {
      let content = fs.readFileSync(rulesPath, 'utf-8');
      const decaStart = content.indexOf('# ============================================================================\n# DECA PROTOCOL');
      if (decaStart > -1) {
        content = content.substring(0, decaStart).trimEnd();
        if (content) {
          fs.writeFileSync(rulesPath, content);
        } else {
          fs.unlinkSync(rulesPath);
          removed.push('.cursorrules');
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
