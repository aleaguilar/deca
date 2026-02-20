/**
 * Installer Module - DECA Engine
 *
 * Extracted from DecaEngine.ts (v0.9.1)
 * Contains install/update/uninstall functions
 */

import * as fs from 'fs';
import * as path from 'path';

import * as ConfigUtils from './config';
import * as ImportUtils from './imports';
import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';
import * as BaselineUtils from './baseline';
import * as GeneratorUtils from './generator';
import * as cryptoUtils from '../utils/crypto';
import { safeReadJsonFile } from '../utils/errors';
import { checkToolsInstalled } from '../ToolIntegration';

import {
  DecaConfig,
  ModuleInfo,
  BaselineData,
  BaselineModuleDetail,
  SessionSnapshot,
  BASELINE_VERSION_CURRENT,
} from '../types';
import {
  DEFAULT_HOT_FILE_THRESHOLD,
} from '../constants';

// ============================================================================
// INSTALL
// ============================================================================

export async function install(
  workspacePath: string,
  scanModulesWithToolsFn: (workspacePath: string) => Promise<{
    modules: ModuleInfo[];
    toolResults: {
      orphans: string[];
      circular: string[][];
      unusedExports: Map<string, string[]>;
      violations: Array<{ from: string; to: string; rule: string }>;
    } | null;
  }>
): Promise<void> {
  const config = ConfigUtils.loadConfig(workspacePath);

  const existingRoots = config.sourceRoots.filter(root =>
    fs.existsSync(path.join(workspacePath, root))
  );

  if (existingRoots.length === 0) {
    throw new Error(
      `No source directories found. Checked: ${config.sourceRoots.join(', ')}. ` +
      `Create a deca.config.json to specify custom source roots.`
    );
  }

  const { installed: toolsInstalled } = checkToolsInstalled(workspacePath);
  let modules: ModuleInfo[];
  let toolAnalysis: {
    orphans: string[];
    circular: string[][];
    unusedExports: Map<string, string[]>;
    violations: Array<{ from: string; to: string; rule: string }>;
  } | null = null;

  if (toolsInstalled.length > 0) {
    console.log(`Using analysis tools: ${toolsInstalled.join(', ')}`);
    const result = await scanModulesWithToolsFn(workspacePath);
    modules = result.modules;
    toolAnalysis = result.toolResults;
  } else {
    modules = ScannerUtils.scanModules(workspacePath);
  }

  let issueCount = 0;
  const findings: any[] = [];

  if (toolAnalysis) {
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

  const directoryGroups = new Map<string, ModuleInfo[]>();

  for (const mod of modules) {
    const dirPath = path.dirname(mod.path);

    if (!directoryGroups.has(dirPath)) {
      directoryGroups.set(dirPath, []);
    }
    directoryGroups.get(dirPath)!.push(mod);
  }

  for (const [dirPath, files] of directoryGroups) {
    await GeneratorUtils.generateDirectoryManifest(workspacePath, dirPath, files);
  }

  const manifestHashes: Record<string, string> = {};
  const contextFiles = ManifestUtils.findContextFiles(workspacePath);
  for (const ctxPath of contextFiles) {
    const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
    manifestHashes[relativePath] = cryptoUtils.hashFile(ctxPath);
  }

  const coverageMap = ManifestUtils.buildManifestCoverageMap(workspacePath);
  const manifestCoverage: Record<string, string[]> = {};
  let featureCount = 0;
  for (const [manifestPath, coverage] of coverageMap) {
    manifestCoverage[manifestPath] = coverage.coveredFiles;
    if (coverage.scope === 'directory') {
      featureCount++;
    }
  }

  const installModules = ScannerUtils.scanModules(workspacePath);
  const importedByMap = ImportUtils.buildImportedByGraph(workspacePath, installModules, (fullPath) => ScannerUtils.extractImports(fullPath));
  const importedBy = ImportUtils.importedByToObject(importedByMap);

  const hotFileThreshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
  const hotFiles = [...importedByMap.entries()]
    .filter(([_, importers]) => importers.size >= hotFileThreshold)
    .map(([file]) => file)
    .sort();

  const moduleDetails: Record<string, BaselineModuleDetail> = {};
  let totalExports = 0;
  let totalEnvVars = 0;
  let totalEndpoints = 0;

  for (const mod of modules) {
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
    } else if (mod.exports && mod.exports.length > 0) {
      detail.exports = { functions: mod.exports };
      totalExports += mod.exports.length;
    }

    const internalDeps = mod.imports.filter(i => i.startsWith('.') || i.startsWith('@/'));
    const externalDeps = mod.imports.filter(i => !i.startsWith('.') && !i.startsWith('@/'));
    detail.dependencies = {
      internal: internalDeps,
      external: externalDeps,
    };

    if (mod.envVars && mod.envVars.length > 0) {
      detail.envVars = mod.envVars.map(e => e.name);
      totalEnvVars += mod.envVars.length;
    }

    if (mod.endpoints && mod.endpoints.length > 0) {
      detail.endpoints = mod.endpoints.map(e => ({ method: e.method, path: e.path }));
      totalEndpoints += mod.endpoints.length;
    }

    if (mod.database) {
      detail.database = {
        tables: mod.database.tables || [],
        rpc: mod.database.rpc || [],
      };
    }

    if (mod.externalApis && mod.externalApis.length > 0) {
      detail.externalApis = mod.externalApis.map(a => a.api);
    }

    moduleDetails[mod.path] = detail;
  }

  const baseline: BaselineData = {
    version: BASELINE_VERSION_CURRENT,
    createdAt: new Date().toISOString(),
    generatedAt: new Date().toISOString(),
    config: { ...config, sourceRoots: existingRoots },
    counts: {
      modules: modules.length,
      issues: issueCount,
      manifests: Object.keys(manifestHashes).length,
      features: featureCount,
      hotFiles: hotFiles.length,
      exports: totalExports,
      envVars: totalEnvVars,
      endpoints: totalEndpoints,
    },
    findings,
    modules: modules.map(m => m.path),
    moduleDetails,
    manifestHashes,
    manifestCoverage,
    importedBy,
    hotFiles,
    toolsUsed: toolsInstalled.length > 0 ? toolsInstalled : undefined
  };

  BaselineUtils.saveBaselineWithIntegrity(workspacePath, baseline);

  BaselineUtils.appendAuditLog(workspacePath, {
    timestamp: new Date().toISOString(),
    operation: 'install',
    result: 'pass',
    details: {
      modules: modules.length,
      manifests: Object.keys(manifestHashes).length,
      features: featureCount
    }
  });

  await GeneratorUtils.createAgentMd(workspacePath);
  await GeneratorUtils.appendCursorRules(workspacePath);

  const depCruiserConfig = path.join(workspacePath, '.dependency-cruiser.js');
  if (!fs.existsSync(depCruiserConfig)) {
    fs.writeFileSync(depCruiserConfig, GeneratorUtils.getDepCruiserConfig(existingRoots));
  }

  await GeneratorUtils.installGitHooks(workspacePath);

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

// ============================================================================
// UPDATE
// ============================================================================

export async function update(
  workspacePath: string,
  scanModulesWithToolsFn: (workspacePath: string) => Promise<{
    modules: ModuleInfo[];
    toolResults: any;
  }>
): Promise<{
  added: string[];
  removed: string[];
  modified: string[];
  unchanged: number;
}> {
  const config = ConfigUtils.loadConfig(workspacePath);
  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');

  if (!fs.existsSync(baselinePath)) {
    throw new Error('No baseline found. Run "deca init" first.');
  }

  const baseline = safeReadJsonFile<BaselineData>(baselinePath, {} as BaselineData);
  if (!baseline.version) {
    throw new Error('Invalid baseline file. Run "deca init" to regenerate.');
  }
  const oldModules = new Set(baseline.modules || []);

  const { installed: toolsInstalled } = checkToolsInstalled(workspacePath);
  let currentModules: ModuleInfo[];

  if (toolsInstalled.length > 0) {
    const result = await scanModulesWithToolsFn(workspacePath);
    currentModules = result.modules;
  } else {
    currentModules = ScannerUtils.scanModules(workspacePath);
  }

  const currentPaths = new Set(currentModules.map(m => m.path));

  const added: string[] = [];
  const removed: string[] = [];
  const modified: string[] = [];

  for (const mod of currentModules) {
    if (!oldModules.has(mod.path)) {
      added.push(mod.path);
    }
  }

  for (const oldPath of oldModules) {
    if (!currentPaths.has(oldPath)) {
      removed.push(oldPath);
    }
  }

  const oldManifestHashes = baseline.manifestHashes || {};

  for (const mod of currentModules) {
    if (oldModules.has(mod.path)) {
      const dirPath = path.dirname(mod.path);
      const manifestPath = path.join(dirPath, 'CONTEXT.yaml');
      const fullManifestPath = path.join(workspacePath, manifestPath);

      if (fs.existsSync(fullManifestPath)) {
        const currentHash = cryptoUtils.hashFile(fullManifestPath);
        const oldHash = oldManifestHashes[manifestPath];

        if (!oldHash) {
          modified.push(mod.path);
        }
      }
    }
  }

  if (added.length === 0 && removed.length === 0 && modified.length === 0) {
    return {
      added: [],
      removed: [],
      modified: [],
      unchanged: currentModules.length
    };
  }

  const affectedDirs = new Set<string>();

  for (const file of [...added, ...modified]) {
    affectedDirs.add(path.dirname(file));
  }
  for (const file of removed) {
    affectedDirs.add(path.dirname(file));
  }

  const directoryGroups = new Map<string, ModuleInfo[]>();
  for (const mod of currentModules) {
    const dirPath = path.dirname(mod.path);
    if (!directoryGroups.has(dirPath)) {
      directoryGroups.set(dirPath, []);
    }
    directoryGroups.get(dirPath)!.push(mod);
  }

  for (const dirPath of affectedDirs) {
    const files = directoryGroups.get(dirPath);
    if (files && files.length > 0) {
      await GeneratorUtils.generateDirectoryManifest(workspacePath, dirPath, files);
    } else {
      const manifestPath = path.join(workspacePath, dirPath, 'CONTEXT.yaml');
      if (fs.existsSync(manifestPath)) {
        fs.unlinkSync(manifestPath);
      }
    }
  }

  const manifestHashes: Record<string, string> = {};
  const contextFiles = ManifestUtils.findContextFiles(workspacePath);
  for (const ctxPath of contextFiles) {
    const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
    manifestHashes[relativePath] = cryptoUtils.hashFile(ctxPath);
  }

  const coverageMap = ManifestUtils.buildManifestCoverageMap(workspacePath);
  const manifestCoverage: Record<string, string[]> = {};
  let featureCount = 0;
  for (const [manifestPath, coverage] of coverageMap) {
    manifestCoverage[manifestPath] = coverage.coveredFiles;
    if (coverage.scope === 'directory') {
      featureCount++;
    }
  }

  const installModules = ScannerUtils.scanModules(workspacePath);
  const importedByMap = ImportUtils.buildImportedByGraph(workspacePath, installModules, (fullPath) => ScannerUtils.extractImports(fullPath));
  const importedBy = ImportUtils.importedByToObject(importedByMap);

  const hotFileThreshold = config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD;
  const hotFiles = [...importedByMap.entries()]
    .filter(([_, importers]) => importers.size >= hotFileThreshold)
    .map(([file]) => file)
    .sort();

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

  const updatedBaseline: BaselineData = {
    version: BASELINE_VERSION_CURRENT,
    createdAt: baseline.createdAt,
    generatedAt: new Date().toISOString(),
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

  BaselineUtils.saveBaselineWithIntegrity(workspacePath, updatedBaseline);

  BaselineUtils.appendAuditLog(workspacePath, {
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

// ============================================================================
// UNINSTALL
// ============================================================================

export async function uninstall(workspacePath: string): Promise<{ removed: string[] }> {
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

  const contextFiles = ManifestUtils.findContextFiles(workspacePath);
  for (const ctxPath of contextFiles) {
    fs.unlinkSync(ctxPath);
    removed.push(path.relative(workspacePath, ctxPath));
  }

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

      for (const startMarker of decaStartMarkers) {
        const startIdx = content.indexOf(startMarker);
        if (startIdx === -1) continue;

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
