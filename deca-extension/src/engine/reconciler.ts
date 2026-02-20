/**
 * Reconciler Module - DECA Engine
 *
 * Extracted from DecaEngine.ts (v0.9.1)
 * Contains reconcile, verify, and status functions
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';

import * as ConfigUtils from './config';
import * as ImportUtils from './imports';
import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';
import * as BaselineUtils from './baseline';
import * as DetectionUtils from './detection';
import * as cryptoUtils from '../utils/crypto';
import { safeReadJsonFile, safeJsonParse } from '../utils/errors';

import {
  DecaConfig,
  ReconcileResult,
  ReconcileOptions,
  VerifyResult,
  StatusInfo,
  BaselineData,
  SessionSnapshot,
  ParsedManifest,
  BASELINE_VERSION_CURRENT,
} from '../types';
import {
  EXEC_MAX_BUFFER,
  DEFAULT_HOT_FILE_THRESHOLD,
  DEFAULT_MAX_MANIFEST_AGE_HOURS,
  MS_PER_HOUR,
} from '../constants';

// ============================================================================
// RECONCILE
// ============================================================================

export async function reconcile(
  workspacePath: string,
  options: ReconcileOptions | undefined,
  extractImportsASTFn: (filePath: string) => string[],
  extractImportsFn: (filePath: string) => string[],
  detectDangerousPatternsFn: (filePath: string) => string[],
  parseYamlFn: (content: string) => any,
  importsMatchFn: (actual: string, declared: string) => boolean,
  matchesAnyPatternFn: (filePath: string, patterns: string[]) => boolean,
  extractExportsFn: (filePath: string) => string[],
): Promise<ReconcileResult> {
  const mismatches: ReconcileResult['mismatches'] = [];
  const warnings: string[] = [];

  const config = ConfigUtils.loadConfig(workspacePath);
  const securityLevel = options?.securityLevel ?? config.securityLevel ?? 'standard';
  const useAST = config.importExtraction === 'ast';

  // SECURITY CHECK 1: Validate baseline integrity
  if (securityLevel !== 'legacy') {
    const integrityCheck = BaselineUtils.validateBaselineIntegrity(workspacePath);
    if (!integrityCheck.valid) {
      mismatches.push({
        file: 'DECA_BASELINE.json',
        type: 'baseline_tampered',
        details: integrityCheck.reason || 'Baseline integrity check failed'
      });
      if (securityLevel === 'strict') {
        BaselineUtils.appendAuditLog(workspacePath, {
          timestamp: new Date().toISOString(),
          operation: 'reconcile',
          result: 'fail',
          details: { reason: 'baseline_tampered' },
          violations: [integrityCheck.reason || 'Baseline tampered']
        });
        return { passed: false, mismatches, warnings };
      }
    }

    // SECURITY CHECK 1.5: Validate baseline version
    const versionCheck = BaselineUtils.validateBaselineVersion(workspacePath);
    if (!versionCheck.valid) {
      mismatches.push({
        file: 'DECA_BASELINE.json',
        type: 'baseline_tampered',
        details: versionCheck.reason || 'Baseline version incompatible'
      });
      if (securityLevel === 'strict') {
        BaselineUtils.appendAuditLog(workspacePath, {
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

  // Build coverage map
  const coverageMap = ManifestUtils.buildManifestCoverageMap(workspacePath);

  const coveredFiles = new Set<string>();

  // Process each manifest
  for (const [manifestRelPath, coverage] of coverageMap) {
    const manifestFullPath = path.join(workspacePath, manifestRelPath);

    const normalizedPath = manifestRelPath.replace(/\\/g, '/');
    const altPath = manifestRelPath.replace(/\//g, '\\');

    const currentHash = cryptoUtils.hashFile(manifestFullPath);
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

    const manifestContent = fs.readFileSync(manifestFullPath, 'utf-8');
    const manifest = parseYamlFn(manifestContent) as ParsedManifest;

    const hasModulesArray = manifest.modules && Array.isArray(manifest.modules);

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

    const aggregateDeclared: string[] = [];
    if (manifest.dependencies?.internal) {
      aggregateDeclared.push(...manifest.dependencies.internal);
    }
    if (manifest.dependencies?.external) {
      aggregateDeclared.push(...manifest.dependencies.external);
    }

    const allActualImports = new Set<string>();

    for (const filePath of coverage.coveredFiles) {
      coveredFiles.add(filePath);

      const fullPath = path.join(workspacePath, filePath);
      if (!fs.existsSync(fullPath)) {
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
        ? extractImportsASTFn(fullPath)
        : extractImportsFn(fullPath);
      actualImports.forEach(i => allActualImports.add(i));

      // SECURITY CHECK 2: Detect dangerous patterns
      if (securityLevel !== 'legacy') {
        const dangerous = detectDangerousPatternsFn(fullPath);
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

      const declared = perFileDeclared.get(filePath) || aggregateDeclared;

      // Direction 1: Code -> Manifest (undeclared imports)
      for (const imp of actualImports) {
        const isDeclared = declared.some(d => importsMatchFn(imp, d));
        if (!isDeclared) {
          mismatches.push({
            file: filePath,
            type: 'undeclared_import',
            details: `"${imp}" used in ${filePath} but not declared in ${manifestRelPath}`
          });
        }
      }
    }

    // Direction 2: Manifest -> Code (unused declarations)
    if (hasModulesArray) {
      for (const [filePath, fileDeclared] of perFileDeclared) {
        const fullPath = path.join(workspacePath, filePath);
        if (!fs.existsSync(fullPath)) continue;

        const fileImports = useAST
          ? extractImportsASTFn(fullPath)
          : extractImportsFn(fullPath);

        for (const dec of fileDeclared) {
          if (dec.startsWith('#') || dec === '# none') continue;
          const isUsed = fileImports.some(imp => importsMatchFn(imp, dec));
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
      for (const dec of aggregateDeclared) {
        if (dec.startsWith('#') || dec === '# none') continue;
        const isUsed = Array.from(allActualImports).some(imp => importsMatchFn(imp, dec));
        if (!isUsed) {
          mismatches.push({
            file: manifestRelPath,
            type: 'unused_declaration',
            details: `"${dec}" declared but not imported by any file in scope`
          });
        }
      }
    }

    // Direction 3: Verify exports match reality
    if (hasModulesArray && securityLevel !== 'legacy') {
      for (const modEntry of manifest.modules as any[]) {
        const filePath = modEntry.path;
        const fullPath = path.join(workspacePath, filePath);
        if (!fs.existsSync(fullPath)) continue;

        const declaredExports = modEntry.exports;
        if (!declaredExports) continue;

        const actualExports = extractExportsFn(fullPath);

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

    // Direction 4: Verify env vars if declared
    if (hasModulesArray && securityLevel !== 'legacy') {
      for (const modEntry of manifest.modules as any[]) {
        const filePath = modEntry.path;
        const fullPath = path.join(workspacePath, filePath);
        if (!fs.existsSync(fullPath)) continue;

        const declaredEnvVars = modEntry.env_vars;
        if (!declaredEnvVars || declaredEnvVars.length === 0) continue;

        const content = fs.readFileSync(fullPath, 'utf-8');
        const envVarPattern = /process\.env\.([A-Z_][A-Z0-9_]*)|process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g;
        const actualEnvVars = new Set<string>();
        let match;
        while ((match = envVarPattern.exec(content)) !== null) {
          actualEnvVars.add(match[1] || match[2]);
        }

        const declaredNames = new Set<string>();
        for (const env of declaredEnvVars) {
          declaredNames.add(typeof env === 'string' ? env : env.name);
        }

        for (const declared of declaredNames) {
          if (!actualEnvVars.has(declared)) {
            warnings.push(`Env var mismatch: ${filePath} declares "${declared}" but doesn't use it`);
          }
        }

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

  // SECURITY CHECK 3: Check for uncovered source files
  if (securityLevel !== 'legacy' && config.requireFullCoverage !== false) {
    const allModules = ScannerUtils.scanModules(workspacePath);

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

  // SECURITY CHECK 4: Manifest age warning
  if (securityLevel !== 'legacy') {
    const baselinePath2 = path.join(workspacePath, 'DECA_BASELINE.json');
    if (fs.existsSync(baselinePath2)) {
      try {
        const baseline2 = JSON.parse(fs.readFileSync(baselinePath2, 'utf-8')) as BaselineData;
        if (baseline2.generatedAt) {
          const generatedAt = new Date(baseline2.generatedAt);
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

  // SECURITY CHECK 5: Detect broken imports
  const brokenImports = DetectionUtils.detectBrokenImports(workspacePath);
  for (const broken of brokenImports) {
    mismatches.push({
      file: broken.file,
      type: 'broken_import',
      details: `Import "${broken.specifier}" references non-existent file. Tried: ${broken.resolvedAttempts.slice(0, 3).join(', ')}`
    });
  }

  // SECURITY CHECK 6: Detect orphaned files
  const orphanConfig = config.orphanDetection;
  if (securityLevel !== 'legacy' && orphanConfig?.enabled !== false) {
    const orphanedFiles = DetectionUtils.detectOrphanedFiles(workspacePath);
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

  // SECURITY CHECK 7: Detect stale manifests
  if (securityLevel !== 'legacy') {
    const staleManifests = DetectionUtils.detectStaleManifests(workspacePath);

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

  // SECURITY CHECK 8: Detect SSOT violations
  if (securityLevel !== 'legacy' && config.databaseTracking?.enabled) {
    const ssotViolations = DetectionUtils.detectSSOTViolations(workspacePath);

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

  // SECURITY CHECK 9: Detect external API SSOT violations
  if (securityLevel !== 'legacy' && config.externalApiTracking?.enabled) {
    const apiViolations = DetectionUtils.detectExternalApiSSOTViolations(workspacePath);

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

  // SECURITY CHECK 10: Hot file modification warning
  if (securityLevel !== 'legacy') {
    const baselinePath3 = path.join(workspacePath, 'DECA_BASELINE.json');
    if (fs.existsSync(baselinePath3)) {
      try {
        const baseline3 = JSON.parse(fs.readFileSync(baselinePath3, 'utf-8')) as BaselineData;
        const hotFilesFromBaseline = baseline3.hotFiles || [];

        if (hotFilesFromBaseline.length > 0) {
          for (const hotFile of hotFilesFromBaseline) {
            const fullPath = path.join(workspacePath, hotFile);
            if (fs.existsSync(fullPath)) {
              const hotFileModules = ScannerUtils.scanModules(workspacePath);
              const importedBy = ImportUtils.buildImportedByGraph(workspacePath, hotFileModules, (fp) => ScannerUtils.extractImports(fp));
              const importerCount = importedBy.get(hotFile)?.size || 0;

              if (importerCount >= (config.hotFileThreshold ?? DEFAULT_HOT_FILE_THRESHOLD)) {
                warnings.push(`Hot file: ${hotFile} (${importerCount} dependents) — FIX: Consider splitting into smaller modules to reduce coupling`);
              }
            }
          }
        }
      } catch {
        // Ignore baseline read errors
      }
    }
  }

  // SECURITY CHECK 11: DIP violations (facade bypass detection)
  if (securityLevel !== 'legacy') {
    const dipViolations = DetectionUtils.detectDIPViolations(workspacePath);

    for (const violation of dipViolations) {
      if (securityLevel === 'strict') {
        mismatches.push({
          file: violation.file,
          type: 'dip_violation',
          details: `Direct import "${violation.directImport}" bypasses DecaEngine facade. ${violation.suggestion}`
        });
      } else {
        warnings.push(`DIP violation: ${violation.file} imports "${violation.directImport}" directly. ${violation.suggestion}`);
      }
    }
  }

  // Log to audit trail
  BaselineUtils.appendAuditLog(workspacePath, {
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

// ============================================================================
// VERIFY
// ============================================================================

export async function verify(workspacePath: string): Promise<VerifyResult> {
  const newViolations: VerifyResult['newViolations'] = [];

  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
  const baseline = safeReadJsonFile<{ findings?: any[]; counts?: { issues?: number } }>(
    baselinePath,
    { findings: [], counts: { issues: 0 } }
  );
  const baselinedIssues = baseline.counts?.issues || 0;

  const config = ConfigUtils.loadConfig(workspacePath);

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
  BaselineUtils.appendAuditLog(workspacePath, {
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

// ============================================================================
// STATUS
// ============================================================================

export async function getStatus(workspacePath: string): Promise<StatusInfo> {
  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
  const sessionPath = path.join(workspacePath, '.deca_session.json');

  const hasBaseline = fs.existsSync(baselinePath);
  const hasSession = fs.existsSync(sessionPath);

  const baseline = hasBaseline
    ? safeReadJsonFile<{ counts?: { modules?: number; issues?: number; manifests?: number } }>(baselinePath, {})
    : {};

  const moduleCount = baseline.counts?.modules || 0;
  const issueCount = baseline.counts?.issues || 0;
  const manifestCount = baseline.counts?.manifests || 0;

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
