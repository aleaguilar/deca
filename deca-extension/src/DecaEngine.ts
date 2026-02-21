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
import * as LibrarianUtils from './engine/librarian';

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
  LibrarianRegistry,
  LibrarianQuery,
  LibrarianResponse,
  LibrarianConfig,
  LibrarianStatus,
} from './types';
import type { CreateWorkItemOptions, LedgerValidationResult, LedgerValidationMode } from './engine/ledger';
import type { ReserveBuildOptions } from './engine/librarian';
import type { LibrarianReservation } from './types';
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
    return InstallerUtils.install(workspacePath, this.scanModulesWithTools.bind(this));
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

  private async createAgentMd(workspacePath: string): Promise<void> {
    return GeneratorUtils.createAgentMd(workspacePath);
  }

  private async appendCursorRules(workspacePath: string): Promise<void> {
    return GeneratorUtils.appendCursorRules(workspacePath);
  }

  private getDepCruiserConfig(sourceRoots: string[]): string {
    return GeneratorUtils.getDepCruiserConfig(sourceRoots);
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
    return InstallerUtils.uninstall(workspacePath);
  }

  // --------------------------------------------------------------------------
  // WORKFLOW (delegates to GeneratorUtils)
  // --------------------------------------------------------------------------

  async generateWorkflow(workspacePath: string): Promise<WorkflowData> {
    return GeneratorUtils.generateWorkflow(workspacePath);
  }

  // --------------------------------------------------------------------------
  // LIBRARIAN (delegates to LibrarianUtils) — v0.9.2
  // --------------------------------------------------------------------------

  buildLibrarianRegistry(workspacePath: string): LibrarianRegistry {
    return LibrarianUtils.buildRegistry(workspacePath);
  }

  queryLibrarian(workspacePath: string, query: LibrarianQuery): LibrarianResponse {
    return LibrarianUtils.queryRegistry(workspacePath, query);
  }

  reserveLibrarianBuild(workspacePath: string, opts: ReserveBuildOptions): LibrarianReservation {
    return LibrarianUtils.reserveBuild(workspacePath, opts);
  }

  releaseLibrarianBuild(workspacePath: string, reservationId: string): LibrarianReservation | null {
    return LibrarianUtils.releaseBuild(workspacePath, reservationId);
  }

  getLibrarianStatus(workspacePath: string, config?: Partial<LibrarianConfig>): LibrarianStatus {
    return LibrarianUtils.getLibrarianStatus(workspacePath, config);
  }
}
