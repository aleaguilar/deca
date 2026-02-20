/**
 * DECA Engine - Manifest Module
 * Manifest generation, scope detection, coverage mapping, and CONTEXT.yaml utilities
 */

import * as fs from 'fs';
import * as path from 'path';
import YAML from 'yaml';

import {
  ParsedManifest,
  ManifestScope,
  ManifestCoverage,
  ModuleInfo,
} from '../types';

import { loadConfig, matchGlob } from './config';
import { logDebug } from '../utils/errors';

// ============================================================================
// YAML PARSING
// ============================================================================

/**
 * Parse YAML content safely, returning empty object on failure
 */
export function parseYaml(content: string): any {
  try {
    return YAML.parse(content) || {};
  } catch (err: any) {
    console.error('YAML parse error:', err.message);
    return {};
  }
}

// ============================================================================
// EXCLUSION HELPERS
// ============================================================================

/**
 * Check if a file path matches any exclusion pattern
 */
export function isExcluded(filePath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (matchGlob(filePath, pattern)) {
      return true;
    }
  }
  return false;
}

// ============================================================================
// IMPORT MATCHING
// ============================================================================

/**
 * Check if an actual import matches a declared import.
 * Normalises path aliases and extensions before comparison.
 */
export function importsMatch(actual: string, declared: string): boolean {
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

// ============================================================================
// MANIFEST SCOPE & COVERAGE
// ============================================================================

/**
 * Determine manifest scope from parsed content.
 * Supports both old format (module:) and new format (directory: + modules:)
 */
export function getManifestScope(manifest: ParsedManifest): ManifestScope {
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
 * Get all files covered by a manifest.
 * Supports both old format (module:) and new format (modules: array)
 */
export function getManifestCoveredFiles(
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

  const scope = getManifestScope(manifest);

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
  const config = loadConfig(workspacePath);

  const scanDir = (dir: string) => {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(workspacePath, fullPath).replace(/\\/g, '/');

        if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
          scanDir(fullPath);
        } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !isExcluded(relativePath, config.exclude)) {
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
export function buildManifestCoverageMap(workspacePath: string): Map<string, ManifestCoverage> {
  const coverageMap = new Map<string, ManifestCoverage>();
  const contextFiles = findContextFiles(workspacePath);

  for (const ctxPath of contextFiles) {
    const relativePath = path.relative(workspacePath, ctxPath).replace(/\\/g, '/');
    try {
      const content = fs.readFileSync(ctxPath, 'utf-8');
      const manifest = parseYaml(content) as ParsedManifest;

      const coverage: ManifestCoverage = {
        manifestPath: relativePath,
        scope: getManifestScope(manifest),
        coveredFiles: getManifestCoveredFiles(workspacePath, ctxPath, manifest)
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
export function findManifestForFile(workspacePath: string, filePath: string): string | null {
  const coverageMap = buildManifestCoverageMap(workspacePath);

  for (const [manifestPath, coverage] of coverageMap) {
    if (coverage.coveredFiles.includes(filePath)) {
      return manifestPath;
    }
  }

  return null;
}

// ============================================================================
// FEATURE & CONTEXT FILE DETECTION
// ============================================================================

/**
 * Detect if a directory should be treated as a feature
 */
export function isFeatureDirectory(dirPath: string): boolean {
  const featurePatterns = [
    /[\/\\]features[\/\\]/,
    /[\/\\]modules[\/\\]/,
    /[\/\\]domains[\/\\]/,
  ];

  return featurePatterns.some(p => p.test(dirPath));
}

/**
 * Find all CONTEXT.yaml files in the workspace
 */
export function findContextFiles(workspacePath: string): string[] {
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

// ============================================================================
// MANIFEST GENERATION
// ============================================================================

/**
 * Generate a feature-scoped (directory) manifest.
 * Does not overwrite existing CONTEXT.yaml files.
 */
export async function generateFeatureManifest(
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
 * Generate a CONTEXT.yaml for a directory with FULL module metadata (v0.5.3).
 * Each file gets dependencies, exports, endpoints, database, and env vars.
 */
export async function generateDirectoryManifest(
  workspacePath: string,
  dirPath: string,
  files: ModuleInfo[]
): Promise<void> {
  const contextPath = path.join(workspacePath, dirPath, 'CONTEXT.yaml');
  // v0.9: Generated manifests are the single source of truth.
  // Always regenerate on install/update to avoid drift.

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
    // Always include raw exports to avoid drift (e.g., "default" export).
    {
      const ed = file.exportDetails ?? { functions: [], components: [], hooks: [], types: [], constants: [], raw: [] };

      const declared = new Set<string>();
      for (const fn of ed.functions) declared.add(fn.name);
      for (const c of ed.components) declared.add(c.name);
      for (const h of ed.hooks) declared.add(h.name);
      for (const t of ed.types) declared.add(t.name);
      for (const c of ed.constants) declared.add(c);

      const extraConstants =
        (file.exports ?? [])
          .filter((e) => !declared.has(e))
          .filter((e, i, arr) => arr.indexOf(e) === i);

      const constants = [...ed.constants, ...extraConstants]
        .filter((c, i, arr) => arr.indexOf(c) === i);

      const hasExports =
        ed.functions.length > 0 ||
        ed.components.length > 0 ||
        ed.hooks.length > 0 ||
        ed.types.length > 0 ||
        constants.length > 0;

      if (hasExports) {
        entry += `\n    exports:`;

        if (ed.functions.length > 0) {
          entry += `\n      functions:`;
          for (const fn of ed.functions) {
            entry += `\n        - name: "${fn.name}"`;
            if ((fn as any).async) entry += `\n          async: true`;
          }
        }

        if (ed.components.length > 0) {
          entry += `\n      components:`;
          for (const comp of ed.components) {
            entry += `\n        - name: "${comp.name}"`;
            if ((comp as any).props && (comp as any).props.length > 0) {
              entry += `\n          props: [${(comp as any).props.map((p: string) => `"${p}"`).join(', ')}]`;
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

        if (constants.length > 0) {
          entry += `\n      constants: [${constants.map((c) => `"${c}"`).join(', ')}]`;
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
  const feature = isFeatureDirectory(files[0]?.path || '');
  const scopeType = feature ? 'feature' : 'directory';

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

/**
 * Generate a single-file CONTEXT.yaml for a module.
 * Preserves existing v0.5.3 Enhanced manifests; overwrites legacy ones.
 */
export async function generateContextYaml(workspacePath: string, module: ModuleInfo): Promise<void> {
  const moduleDir = path.dirname(path.join(workspacePath, module.path));
  const contextPath = path.join(moduleDir, 'CONTEXT.yaml');

  // v0.9: Prefer generated manifests as the single source of truth.
  // If an enhanced manifest exists, keep it; otherwise regenerate/migrate.
  if (fs.existsSync(contextPath)) {
    try {
      const existing = fs.readFileSync(contextPath, 'utf-8');
      if (existing.includes('# DECA Context Manifest (v0.5.3 Enhanced)')) {
        return;
      }
    } catch {
      // continue and overwrite
    }
  }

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
