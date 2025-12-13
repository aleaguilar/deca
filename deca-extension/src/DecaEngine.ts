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
   * Merge user config with defaults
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
      requireFullCoverage: user.requireFullCoverage !== undefined ? user.requireFullCoverage : defaults.requireFullCoverage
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
    const baseline: BaselineData = {
      version: '2.3.0',
      createdAt: new Date().toISOString(),
      config: { ...config, sourceRoots: existingRoots },
      counts: {
        modules: modules.length,
        issues: issueCount,
        manifests: Object.keys(manifestHashes).length,
        features: featureCount
      },
      findings,
      modules: modules.map(m => m.path),
      manifestHashes,
      manifestCoverage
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
