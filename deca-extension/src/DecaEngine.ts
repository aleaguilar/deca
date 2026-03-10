import * as fs from 'fs';
import * as path from 'path';

// DECA utilities
import * as cryptoUtils from './utils/crypto';
import { safeReadJsonFile } from './utils/errors';

// Domain modules (v0.9.1 full decomposition)
import * as ConfigUtils from './engine/config';
import * as ImportUtils from './engine/imports';
import * as LedgerUtils from './engine/ledger';
import * as BaselineUtils from './engine/baseline';
import * as ScannerUtils from './engine/scanner';
import * as ManifestUtils from './engine/manifest';
import * as DetectionUtils from './engine/detection';
import * as SessionUtils from './engine/session';
import * as GeneratorUtils from './engine/generator';
import * as InstallerUtils from './engine/installer';
import * as ReconcilerUtils from './engine/reconciler';

import {
  DecaConfig,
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
  StatusInfo,
  WorkflowData,
  BaselineData,
  ManifestScope,
  ParsedManifest,
  ManifestCoverage,
  AuditLogEntry,
  EvidenceLedger,
  LedgerWorkItemType,
  LedgerRepoRef,
} from './types';
import type { CreateWorkItemOptions, LedgerValidationResult, LedgerValidationMode } from './engine/ledger';
import { ToolIntegration, checkToolsInstalled } from './ToolIntegration';

// Re-export types for external use
export * from './types';
export { ToolIntegration, checkToolsInstalled } from './ToolIntegration';

// ============================================================================
// DECA ENGINE - v0.9.1 Thin Facade
//
// All logic has been extracted into focused engine/* modules.
// This class preserves the public API as thin delegations.
// ============================================================================

export class DecaEngine {

  // --------------------------------------------------------------------------
  // CONFIGURATION (delegates to ConfigUtils)
  // --------------------------------------------------------------------------

  loadConfig(workspacePath: string): DecaConfig {
    return ConfigUtils.loadConfig(workspacePath);
  }

  mergeConfig(defaults: DecaConfig, user: Partial<DecaConfig>): DecaConfig {
    return ConfigUtils.mergeConfig(defaults, user);
  }

  matchGlob(filePath: string, pattern: string): boolean {
    return ConfigUtils.matchGlob(filePath, pattern);
  }

  // --------------------------------------------------------------------------
  // IMPORTS (delegates to ImportUtils)
  // --------------------------------------------------------------------------

  resolveImport(importerPath: string, specifier: string, workspacePath: string): string | null {
    return ImportUtils.resolveImport(importerPath, specifier, workspacePath);
  }

  private resolveFilePath(targetPath: string, workspacePath: string): string | null {
    return ImportUtils.resolveFilePath(targetPath, workspacePath);
  }

  buildImportedByGraph(workspacePath: string): Map<string, Set<string>> {
    const modules = this.scanModules(workspacePath);
    return ImportUtils.buildImportedByGraph(workspacePath, modules, (fullPath) => ScannerUtils.extractImports(fullPath));
  }

  whatImports(filePath: string, workspacePath: string): string[] {
    const importedBy = this.buildImportedByGraph(workspacePath);
    return ImportUtils.whatImports(filePath, importedBy);
  }

  importedByToObject(importedBy: Map<string, Set<string>>): Record<string, string[]> {
    return ImportUtils.importedByToObject(importedBy);
  }

  // --------------------------------------------------------------------------
  // DETECTION (delegates to DetectionUtils)
  // --------------------------------------------------------------------------

  detectBrokenImports(workspacePath: string): Array<{
    file: string;
    specifier: string;
    resolvedAttempts: string[];
  }> {
    return DetectionUtils.detectBrokenImports(workspacePath);
  }

  detectOrphanedFiles(workspacePath: string): string[] {
    return DetectionUtils.detectOrphanedFiles(workspacePath);
  }

  extractDatabaseOperations(
    content: string,
    patterns: { rpc: string; table: string; invoke: string }
  ): { rpc: string[]; table: string[]; invoke: string[] } {
    return DetectionUtils.extractDatabaseOperations(content, patterns);
  }

  buildDatabaseOperationsMap(workspacePath: string): Map<string, { rpc: string[]; table: string[]; invoke: string[] }> {
    return DetectionUtils.buildDatabaseOperationsMap(workspacePath);
  }

  private fileMatchesOwnership(filePath: string, ownerPattern: string): boolean {
    return DetectionUtils.fileMatchesOwnership(filePath, ownerPattern);
  }

  private getResourceOwner(
    config: DecaConfig,
    resourceType: 'tables' | 'rpc' | 'apis',
    resourceName: string
  ): string | undefined {
    return DetectionUtils.getResourceOwner(config, resourceType, resourceName);
  }

  detectSSOTViolations(workspacePath: string): Array<{
    operationType: 'rpc' | 'table' | 'invoke';
    operationName: string;
    files: string[];
    owner?: string;
    violators?: string[];
  }> {
    return DetectionUtils.detectSSOTViolations(workspacePath);
  }

  detectStaleManifests(workspacePath: string): Array<{
    manifestPath: string;
    missingPaths: string[];
  }> {
    return DetectionUtils.detectStaleManifests(workspacePath);
  }

  extractExternalApiCalls(
    content: string,
    patterns: Array<{ name: string; pattern: string }>
  ): Array<{ name: string; matches: string[] }> {
    return DetectionUtils.extractExternalApiCalls(content, patterns);
  }

  buildExternalApiCallsMap(workspacePath: string): Map<string, Array<{ name: string; matches: string[] }>> {
    return DetectionUtils.buildExternalApiCallsMap(workspacePath);
  }

  detectExternalApiSSOTViolations(workspacePath: string): Array<{
    apiName: string;
    endpoint: string;
    files: string[];
  }> {
    return DetectionUtils.detectExternalApiSSOTViolations(workspacePath);
  }

  detectHotFiles(workspacePath: string): Array<{
    file: string;
    importerCount: number;
    changeCount?: number;
    riskScore: number;
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
  }> {
    return DetectionUtils.detectHotFiles(workspacePath);
  }

  detectDIPViolations(workspacePath: string): Array<{
    file: string;
    directImport: string;
    suggestion: string;
  }> {
    return DetectionUtils.detectDIPViolations(workspacePath);
  }

  // --------------------------------------------------------------------------
  // RESOLUTION HELPERS (delegates to ImportUtils)
  // --------------------------------------------------------------------------

  private getResolutionAttempts(importerPath: string, specifier: string): string[] {
    return ImportUtils.getResolutionAttempts(importerPath, specifier);
  }

  // --------------------------------------------------------------------------
  // EXCLUSION (delegates to ScannerUtils)
  // --------------------------------------------------------------------------

  isExcluded(filePath: string, patterns: string[]): boolean {
    return ScannerUtils.isExcluded(filePath, patterns);
  }

  // --------------------------------------------------------------------------
  // UTILITY METHODS (delegates to cryptoUtils / gitUtils)
  // --------------------------------------------------------------------------

  private generateSessionId(): string {
    return cryptoUtils.generateSessionId();
  }

  private getGitBranch(workspacePath: string): string | undefined {
    const { getGitBranch } = require('./utils/git');
    return getGitBranch(workspacePath);
  }

  private getGitCommit(workspacePath: string): string | undefined {
    const { getGitCommit } = require('./utils/git');
    return getGitCommit(workspacePath);
  }

  private getFileChangeCount(workspacePath: string, filePath: string, days: number = 30): number {
    const { getFileChangeCount } = require('./utils/git');
    return getFileChangeCount(workspacePath, filePath, days);
  }

  hashContent(content: string): string {
    return cryptoUtils.hashContent(content);
  }

  hashFile(filePath: string): string {
    return cryptoUtils.hashFile(filePath);
  }

  // --------------------------------------------------------------------------
  // BASELINE (delegates to BaselineUtils)
  // --------------------------------------------------------------------------

  private signBaseline(baseline: BaselineData, workspacePath: string): string {
    return BaselineUtils.signBaseline(baseline, workspacePath);
  }

  validateBaselineIntegrity(workspacePath: string): { valid: boolean; reason?: string } {
    return BaselineUtils.validateBaselineIntegrity(workspacePath);
  }

  private saveBaselineWithIntegrity(workspacePath: string, baseline: BaselineData): void {
    BaselineUtils.saveBaselineWithIntegrity(workspacePath, baseline);
  }

  appendAuditLog(workspacePath: string, entry: AuditLogEntry): void {
    BaselineUtils.appendAuditLog(workspacePath, entry);
  }

  validateBaselineVersion(workspacePath: string): {
    valid: boolean;
    version?: string;
    reason?: string;
    migrated?: boolean;
  } {
    return BaselineUtils.validateBaselineVersion(workspacePath);
  }

  private compareVersions(v1: string, v2: string): number {
    return BaselineUtils.compareVersions(v1, v2);
  }

  private migrateBaseline(workspacePath: string, baseline: any, fromVersion: string): boolean {
    return BaselineUtils.migrateBaseline(workspacePath, baseline, fromVersion);
  }

  // --------------------------------------------------------------------------
  // SCANNER (delegates to ScannerUtils)
  // --------------------------------------------------------------------------

  extractImportsAST(filePath: string): string[] {
    return ScannerUtils.extractImportsAST(filePath);
  }

  detectDangerousPatterns(filePath: string): string[] {
    return ScannerUtils.detectDangerousPatterns(filePath);
  }

  matchesAnyPattern(filePath: string, patterns: string[]): boolean {
    return ScannerUtils.matchesAnyPattern(filePath, patterns);
  }

  // --------------------------------------------------------------------------
  // MANIFEST (delegates to ManifestUtils)
  // --------------------------------------------------------------------------

  private parseYaml(content: string): any {
    return ManifestUtils.parseYaml(content);
  }

  private importsMatch(actual: string, declared: string): boolean {
    return ManifestUtils.importsMatch(actual, declared);
  }

  getManifestScope(manifest: ParsedManifest): ManifestScope {
    return ManifestUtils.getManifestScope(manifest);
  }

  getManifestCoveredFiles(workspacePath: string, manifestPath: string, manifest: ParsedManifest): string[] {
    return ManifestUtils.getManifestCoveredFiles(workspacePath, manifestPath, manifest);
  }

  buildManifestCoverageMap(workspacePath: string): Map<string, ManifestCoverage> {
    return ManifestUtils.buildManifestCoverageMap(workspacePath);
  }

  findManifestForFile(workspacePath: string, filePath: string): string | null {
    return ManifestUtils.findManifestForFile(workspacePath, filePath);
  }

  isFeatureDirectory(dirPath: string): boolean {
    return ManifestUtils.isFeatureDirectory(dirPath);
  }

  private findContextFiles(workspacePath: string): string[] {
    return ManifestUtils.findContextFiles(workspacePath);
  }

  scanModules(workspacePath: string): ModuleInfo[] {
    return ScannerUtils.scanModules(workspacePath);
  }

  // --------------------------------------------------------------------------
  // SCAN WITH TOOLS (orchestration - stays in facade)
  // --------------------------------------------------------------------------

  async scanModulesWithTools(workspacePath: string): Promise<{
    modules: ModuleInfo[];
    toolsUsed: string[];
    toolResults: {
      orphans: string[];
      circular: string[][];
      unusedExports: Map<string, string[]>;
      violations: Array<{ from: string; to: string; rule: string }>;
    } | null;
  }> {
    const config = this.loadConfig(workspacePath);
    const modules = this.scanModules(workspacePath);
    const toolStatus = checkToolsInstalled(workspacePath);
    const toolsUsed: string[] = [];

    if (toolStatus.installed.length === 0) {
      return { modules, toolsUsed, toolResults: null };
    }

    const integration = new ToolIntegration(workspacePath);
    const toolResults = {
      orphans: [] as string[],
      circular: [] as string[][],
      unusedExports: new Map<string, string[]>(),
      violations: [] as Array<{ from: string; to: string; rule: string }>
    };

    // Run dependency-cruiser if available
    if (toolStatus.installed.includes('dependency-cruiser')) {
      try {
        const cruiserOutput = integration.runDependencyCruiser(config.sourceRoots);
        if (cruiserOutput) {
          // Extract structured results from raw dep-cruiser output
          const { extractOrphans, extractViolations } = require('./tools/depcruiser');
          toolResults.orphans = extractOrphans(cruiserOutput);
          toolResults.violations = extractViolations(cruiserOutput);
          toolsUsed.push('dependency-cruiser');
        }
      } catch {
        // Tool failure is non-fatal
      }
    }

    // Run madge for circular dependency detection if available
    if (toolStatus.installed.includes('madge')) {
      try {
        for (const root of config.sourceRoots) {
          const circular = integration.runMadgeCircular(path.join(workspacePath, root));
          if (circular) {
            toolResults.circular.push(...circular);
          }
        }
        toolsUsed.push('madge');
      } catch {
        // Tool failure is non-fatal
      }
    }

    // Run knip for unused exports if available
    if (toolStatus.installed.includes('knip')) {
      try {
        const knipOutput = integration.runKnip();
        if (knipOutput) {
          toolResults.unusedExports = integration.getUnusedExports(knipOutput);
          toolsUsed.push('knip');
        }
      } catch {
        // Tool failure is non-fatal
      }
    }

    return { modules, toolsUsed, toolResults };
  }

  getToolStatus(workspacePath: string): { installed: string[]; missing: string[]; recommendation: string } {
    const { installed, missing } = checkToolsInstalled(workspacePath);
    const recommendation = missing.length > 0
      ? `Install missing tools for enhanced verification: npm install -D ${missing.join(' ')}`
      : 'All recommended tools installed';
    return { installed, missing, recommendation };
  }

  // --------------------------------------------------------------------------
  // SCANNER INTERNALS (delegates to ScannerUtils)
  // --------------------------------------------------------------------------

  extractImports(filePath: string): string[] {
    return ScannerUtils.extractImports(filePath);
  }

  private extractExports(filePath: string): string[] {
    return ScannerUtils.extractExports(filePath);
  }

  private extractExportDetails(filePath: string): ModuleExports {
    return ScannerUtils.extractExportDetails(filePath);
  }

  private extractFunctionBody(content: string, startIndex: number): string | null {
    return ScannerUtils.extractFunctionBody(content, startIndex);
  }

  private extractEndpoints(filePath: string, content: string): EndpointInfo[] {
    return ScannerUtils.extractEndpoints(filePath, content);
  }

  private filePathToApiRoute(filePath: string): string {
    return ScannerUtils.filePathToApiRoute(filePath);
  }

  private extractEnvVars(content: string): EnvVarUsage[] {
    return ScannerUtils.extractEnvVars(content);
  }

  private extractModuleDatabaseUsage(content: string, config: DecaConfig): ModuleDatabaseUsage | undefined {
    return ScannerUtils.extractModuleDatabaseUsage(content, config);
  }

  private extractModuleExternalApis(content: string, config: DecaConfig): Array<{ api: string; endpoints: string[] }> | undefined {
    return ScannerUtils.extractModuleExternalApis(content, config);
  }

  private determineModuleType(modulePath: string): ModuleInfo['type'] {
    return ScannerUtils.determineModuleType(modulePath);
  }

  // --------------------------------------------------------------------------
  // INSTALL / UPDATE (delegates to InstallerUtils)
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
    
    // Create AGENTS.md / AGENT.md compatibility instructions
    this.createAgentInstructions(workspacePath);
    
    // Append to .cursorrules
    await this.appendCursorRules(workspacePath);
    
    // Create default dependency-cruiser config
    const depCruiserConfig = path.join(workspacePath, '.dependency-cruiser.js');
    if (!fs.existsSync(depCruiserConfig)) {
      fs.writeFileSync(depCruiserConfig, this.getDepCruiserConfig(existingRoots));
    }
    
    // Install git hooks
    await this.installGitHooks(workspacePath);

    // If a session snapshot exists, refresh its manifest hashes to avoid
    // flagging install-generated manifest regeneration as "tampering".
    // (Install is an intentional, DECA-managed regeneration operation.)
    const sessionSnapshotPath = path.join(workspacePath, '.deca_session.json');
    if (fs.existsSync(sessionSnapshotPath)) {
      try {
        const snap = safeReadJsonFile<SessionSnapshot>(sessionSnapshotPath, {} as SessionSnapshot);
        const updated: SessionSnapshot = {
          ...snap,
          manifestHashes,
        };
        fs.writeFileSync(sessionSnapshotPath, JSON.stringify(updated, null, 2));
      } catch {
        // ignore
      }
    }
  }

  async update(workspacePath: string): Promise<{
    added: string[];
    removed: string[];
    modified: string[];
    unchanged: number;
  }> {
    return InstallerUtils.update(workspacePath, this.scanModulesWithTools.bind(this));
  }

  // --------------------------------------------------------------------------
  // GENERATOR (delegates to GeneratorUtils)
  // --------------------------------------------------------------------------

  private getFeaturePath(filePath: string): string | null {
    return GeneratorUtils.getFeaturePath(filePath);
  }

  private async generateFeatureManifest(
    workspacePath: string,
    featurePath: string,
    files: ModuleInfo[]
  ): Promise<void> {
    return GeneratorUtils.generateFeatureManifest(workspacePath, featurePath, files);
  }

  private async generateDirectoryManifest(
    workspacePath: string,
    dirPath: string,
    files: ModuleInfo[]
  ): Promise<void> {
    return GeneratorUtils.generateDirectoryManifest(workspacePath, dirPath, files);
  }

  private async generateContextYaml(workspacePath: string, module: ModuleInfo): Promise<void> {
    return GeneratorUtils.generateContextYaml(workspacePath, module);
  }

  private createAgentInstructions(workspacePath: string): void {
    const canonicalInstructions = `# DECA Agent Instructions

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

    const legacyCompatShim = `# DECA Agent Instructions (Legacy Compatibility)

The canonical DECA instructions file is now \`AGENTS.md\`.

For compatibility with older local workflows, this file is retained as a shim.
Please read and follow the instructions in \`AGENTS.md\`.
`;

    // AGENTS.md is the standard filename used by cloud coding agents.
    // AGENT.md is kept as a compatibility shim for existing local workflows.
    fs.writeFileSync(path.join(workspacePath, 'AGENTS.md'), canonicalInstructions);
    fs.writeFileSync(path.join(workspacePath, 'AGENT.md'), legacyCompatShim);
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
  private async createAgentMd(workspacePath: string): Promise<void> {
    return GeneratorUtils.createAgentMd(workspacePath);
  }

  private async appendCursorRules(workspacePath: string): Promise<void> {
    return GeneratorUtils.appendCursorRules(workspacePath);
  }

  private getDepCruiserConfig(sourceRoots: string[]): string {
    return GeneratorUtils.getDepCruiserConfig(sourceRoots);
  }

  private async installGitHooks(workspacePath: string): Promise<void> {
    return GeneratorUtils.installGitHooks(workspacePath);
  }

  // --------------------------------------------------------------------------
  // SESSION (delegates to SessionUtils)
  // --------------------------------------------------------------------------

  async startSession(workspacePath: string, description?: string): Promise<SessionInfo> {
    return SessionUtils.startSession(
      workspacePath,
      description,
      this.getStatus.bind(this)
    );
  }

  private generateSessionPrompt(sessionId: string, status: StatusInfo): string {
    return SessionUtils.generateSessionPrompt(sessionId, status);
  }

  async endSession(workspacePath: string): Promise<{ session: SessionInfo; changes: { files: number; manifests: number }; violations?: string[] }> {
    return SessionUtils.endSession(
      workspacePath,
      this.parseYaml.bind(this),
      this.matchesAnyPattern.bind(this)
    );
  }

  // --------------------------------------------------------------------------
  // SANDBOX (delegates to SessionUtils)
  // --------------------------------------------------------------------------

  private isGitAvailable(workspacePath: string): boolean {
    const gitUtils = require('./utils/git');
    return gitUtils.isGitAvailable(workspacePath);
  }

  async createSandbox(workspacePath: string): Promise<{ path: string; method: 'worktree' | 'copy'; branch?: string }> {
    return SessionUtils.createSandbox(workspacePath);
  }

  private copyDirectory(src: string, dest: string, exclude: string[]): void {
    SessionUtils.copyDirectory(src, dest, exclude);
  }

  async reviewSandbox(workspacePath: string): Promise<{ changedFiles: string[]; diff: string }> {
    return SessionUtils.reviewSandbox(workspacePath);
  }

  async mergeSandbox(workspacePath: string): Promise<{ mergedFiles: string[] }> {
    return SessionUtils.mergeSandbox(workspacePath);
  }

  async discardSandbox(workspacePath: string): Promise<void> {
    return SessionUtils.discardSandbox(workspacePath);
  }

  /**
   * Start a session with optional sandbox mode.
   * This orchestrator stays in the facade since it coordinates session + sandbox.
   */
  async startSessionWithSandbox(workspacePath: string, useSandbox: boolean = false): Promise<SessionInfo & { sandbox?: { path: string; method: string } }> {
    const session = await this.startSession(workspacePath);

    if (useSandbox) {
      const config = this.loadConfig(workspacePath);
      if (!config.sandbox?.enabled) {
        throw new Error('Sandbox mode is not enabled in configuration');
      }

      const sandbox = await this.createSandbox(workspacePath);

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
  // LEDGER (delegates to LedgerUtils)
  // --------------------------------------------------------------------------

  createWorkItemLedger(workspacePath: string, opts: CreateWorkItemOptions): EvidenceLedger {
    return LedgerUtils.createWorkItemLedger(workspacePath, opts);
  }

  writeLedger(workspacePath: string, ledger: EvidenceLedger): void {
    LedgerUtils.writeLedger(workspacePath, ledger);
  }

  readLedger(workspacePath: string, workItemId: string): EvidenceLedger | null {
    return LedgerUtils.readLedger(workspacePath, workItemId);
  }

  updateLedger(
    workspacePath: string,
    workItemId: string,
    mutate: (ledger: EvidenceLedger) => void
  ): EvidenceLedger | null {
    return LedgerUtils.updateLedger(workspacePath, workItemId, mutate);
  }

  validateLedger(
    workspacePath: string,
    ledger: EvidenceLedger,
    mode?: LedgerValidationMode
  ): LedgerValidationResult {
    return LedgerUtils.validateLedger(workspacePath, ledger, mode);
  }

  deferWorkItem(
    workspacePath: string,
    workItemId: string,
    reason: string
  ): EvidenceLedger | null {
    return LedgerUtils.deferWorkItem(workspacePath, workItemId, reason);
  }

  // --------------------------------------------------------------------------
  // RECONCILE / VERIFY / STATUS (delegates to ReconcilerUtils)
  // --------------------------------------------------------------------------

  async reconcile(workspacePath: string, options?: ReconcileOptions): Promise<ReconcileResult> {
    return ReconcilerUtils.reconcile(
      workspacePath,
      options,
      this.extractImportsAST.bind(this),
      this.extractImports.bind(this),
      this.detectDangerousPatterns.bind(this),
      this.parseYaml.bind(this),
      this.importsMatch.bind(this),
      this.matchesAnyPattern.bind(this),
      this.extractExports.bind(this),
    );
  }

  async verify(workspacePath: string): Promise<VerifyResult> {
    return ReconcilerUtils.verify(workspacePath);
  }

  async getStatus(workspacePath: string): Promise<StatusInfo> {
    return ReconcilerUtils.getStatus(workspacePath);
  }

  // --------------------------------------------------------------------------
  // RESCAN / UNINSTALL (simple delegations)
  // --------------------------------------------------------------------------

  async rescan(workspacePath: string): Promise<void> {
    await this.install(workspacePath);
  }

  async uninstall(workspacePath: string): Promise<{ removed: string[] }> {
    const removed: string[] = [];
    
    const filesToRemove = [
      'DECA_BASELINE.json',
      'AGENTS.md',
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
  // WORKFLOW (delegates to GeneratorUtils)
  // --------------------------------------------------------------------------

  async generateWorkflow(workspacePath: string): Promise<WorkflowData> {
    return GeneratorUtils.generateWorkflow(workspacePath);
  }
}
