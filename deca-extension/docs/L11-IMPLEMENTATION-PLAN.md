# L11 Implementation Plan: Multi-File Manifest Support

## Overview

**Goal:** Allow a single `CONTEXT.yaml` to cover multiple files within a feature/folder, enabling refactoring tolerance and better feature-based architecture support.

**Version:** v0.3.0
**Estimated Effort:** 4-6 hours
**Risk Level:** Medium (changes core manifest structure)

---

## Current vs Target Behavior

### Current (v0.2.1): One Manifest Per File

```
src/features/auth/
├── CONTEXT.yaml      → covers ONLY index.ts
├── index.ts
├── useAuth.ts        → ❌ no manifest or needs separate one
├── AuthProvider.tsx  → ❌ no manifest or needs separate one
└── authService.ts    → ❌ no manifest or needs separate one
```

**Problems:**
- Adding new file requires new manifest or regeneration
- Renaming file breaks manifest
- Moving file within feature breaks session hashes
- Clutter: N files = N manifests

### Target (v0.3.0): Feature-Scoped Manifests

```
src/features/auth/
├── CONTEXT.yaml      → covers ALL files in feature
├── index.ts          ✅
├── useAuth.ts        ✅
├── AuthProvider.tsx  ✅
└── authService.ts    ✅
```

**Manifest Structure:**
```yaml
# CONTEXT.yaml
module:
  path: src/features/auth/
  type: feature
  scope: directory          # NEW: 'file' (legacy) or 'directory'
  files:                    # NEW: explicit file list (optional)
    - index.ts
    - useAuth.ts
    - AuthProvider.tsx
    - authService.ts

dependencies:
  internal:
    - "@/lib/api"
    - "@/stores/user"
  external:
    - "react"
    - "zustand"

permissions:
  allowed_to_modify:
    - "src/features/auth/*"   # Glob pattern for directory scope
  requires_approval:
    - "new external imports"
    - "changes to exports"
    - "new files"             # NEW: adding files to feature

constraints:
  max_imports: 30
  max_files: 10               # NEW: limit files in feature
  forbidden_imports: []
```

---

## Backward Compatibility Strategy

**Critical Requirement:** Existing single-file manifests MUST continue working.

### Detection Logic
```typescript
function getManifestScope(manifest: ParsedManifest): 'file' | 'directory' {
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
```

### Migration Path
- v0.2.x manifests: `scope: file` (implicit)
- v0.3.x manifests: `scope: directory` (explicit) or `scope: file`
- No forced migration - both work indefinitely

---

## Schema Changes

### types.ts Additions

```typescript
/**
 * Manifest scope - determines what the manifest covers
 */
export type ManifestScope = 'file' | 'directory';

/**
 * Parsed manifest structure (v0.3.0)
 */
export interface ParsedManifest {
  module: {
    path: string;
    type: ModuleInfo['type'] | 'feature';
    scope?: ManifestScope;
    files?: string[];  // Explicit file list for directory scope
  };
  dependencies: {
    internal: string[];
    external: string[];
  };
  permissions: {
    allowed_to_modify: string[];
    requires_approval: string[];
  };
  constraints: {
    max_imports: number;
    max_files?: number;  // NEW: for directory scope
    forbidden_imports: string[];
  };
}

/**
 * Manifest coverage info (for reconciliation)
 */
export interface ManifestCoverage {
  manifestPath: string;
  scope: ManifestScope;
  coveredFiles: string[];  // Resolved list of files this manifest covers
}
```

### BaselineData Changes (v2.2.0)

```typescript
export interface BaselineData {
  version: string;  // '2.2.0'
  createdAt: string;
  config: DecaConfig;
  counts: {
    modules: number;
    issues: number;
    manifests: number;
    features: number;  // NEW: count of directory-scoped manifests
  };
  findings: any[];
  modules: string[];
  manifestHashes: Record<string, string>;
  manifestCoverage: Record<string, string[]>;  // NEW: manifest path → covered files
}
```

---

## Implementation Steps

### Step 1: Update types.ts

```typescript
// Add to types.ts

export type ManifestScope = 'file' | 'directory';

export interface ParsedManifest {
  module: {
    path: string;
    type: string;
    scope?: ManifestScope;
    files?: string[];
  };
  dependencies?: {
    internal?: string[];
    external?: string[];
  };
  permissions?: {
    allowed_to_modify?: string[];
    requires_approval?: string[];
  };
  constraints?: {
    max_imports?: number;
    max_files?: number;
    forbidden_imports?: string[];
  };
}

export interface ManifestCoverage {
  manifestPath: string;
  scope: ManifestScope;
  coveredFiles: string[];
}
```

### Step 2: Add Manifest Resolution Methods to DecaEngine

```typescript
// Add to DecaEngine.ts

/**
 * Determine manifest scope from parsed content
 */
getManifestScope(manifest: ParsedManifest): ManifestScope {
  if (manifest.module?.scope) {
    return manifest.module.scope;
  }
  if (manifest.module?.path?.endsWith('/') || manifest.module?.files?.length) {
    return 'directory';
  }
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
  
  // If explicit files list, use that
  if (manifest.module?.files?.length) {
    return manifest.module.files.map(f => 
      path.join(modulePath, f).replace(/\\/g, '/')
    );
  }
  
  // Otherwise, scan directory for source files
  const dirPath = path.join(workspacePath, modulePath);
  if (!fs.existsSync(dirPath)) return [];
  
  const files: string[] = [];
  const config = this.loadConfig(workspacePath);
  
  const scanDir = (dir: string) => {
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
    const content = fs.readFileSync(ctxPath, 'utf-8');
    const manifest = this.parseYaml(content) as ParsedManifest;
    
    const coverage: ManifestCoverage = {
      manifestPath: relativePath,
      scope: this.getManifestScope(manifest),
      coveredFiles: this.getManifestCoveredFiles(workspacePath, ctxPath, manifest)
    };
    
    coverageMap.set(relativePath, coverage);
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
```

### Step 3: Update Reconcile for Multi-File Support

```typescript
// Replace reconcile() method

async reconcile(workspacePath: string): Promise<ReconcileResult> {
  const mismatches: ReconcileResult['mismatches'] = [];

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
      const session = JSON.parse(fs.readFileSync(sessionPath, 'utf-8'));
      sessionManifestHashes = session.manifestHashes || {};
    } catch {}
  }

  // Build coverage map
  const coverageMap = this.buildManifestCoverageMap(workspacePath);
  
  // Track which files are covered by any manifest
  const coveredFiles = new Set<string>();

  // Process each manifest
  for (const [manifestRelPath, coverage] of coverageMap) {
    const manifestFullPath = path.join(workspacePath, manifestRelPath);
    
    // Check for tampering
    const currentHash = this.hashFile(manifestFullPath);
    const referenceHash = sessionManifestHashes[manifestRelPath] || baselineManifestHashes[manifestRelPath];
    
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

    // Check each covered file
    for (const filePath of coverage.coveredFiles) {
      coveredFiles.add(filePath);
      
      const fullPath = path.join(workspacePath, filePath);
      if (!fs.existsSync(fullPath)) {
        mismatches.push({
          file: filePath,
          type: 'missing_in_code',
          details: `File declared in manifest but not found: ${filePath}`
        });
        continue;
      }

      const actualImports = this.extractImports(fullPath);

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
    // Collect all imports from all covered files
    const allActualImports = new Set<string>();
    for (const filePath of coverage.coveredFiles) {
      const fullPath = path.join(workspacePath, filePath);
      if (fs.existsSync(fullPath)) {
        const imports = this.extractImports(fullPath);
        imports.forEach(i => allActualImports.add(i));
      }
    }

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

  // Check for uncovered files (optional - could be warning instead of error)
  const allModules = this.scanModules(workspacePath);
  for (const mod of allModules) {
    if (!coveredFiles.has(mod.path)) {
      // Find if there's a directory-scoped manifest that SHOULD cover this
      const manifestForFile = this.findManifestForFile(workspacePath, mod.path);
      if (!manifestForFile) {
        mismatches.push({
          file: mod.path,
          type: 'undeclared_import',  // Reusing type, or could add 'uncovered_file'
          details: `File ${mod.path} has no covering manifest`
        });
      }
    }
  }

  return {
    passed: mismatches.length === 0,
    mismatches
  };
}
```

### Step 4: Update generateContextYaml for Feature Detection

```typescript
// Add feature detection and generation

/**
 * Detect if a directory should be treated as a feature
 */
isFeatureDirectory(dirPath: string): boolean {
  const featurePatterns = [
    /\/features\//,
    /\/modules\//,
    /\/domains\//,
    /\/pages\/[^/]+$/,  // Single page directories
    /\/app\/[^/]+$/,    // Next.js route directories
  ];
  
  return featurePatterns.some(p => p.test(dirPath));
}

/**
 * Generate a feature-scoped manifest
 */
async generateFeatureManifest(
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
  
  const yaml = `# DECA Context Manifest
# Generated: ${new Date().toISOString()}
# Scope: Feature/Directory

module:
  path: ${featurePath}/
  type: feature
  scope: directory
  files:
${files.map(f => `    - "${path.basename(f.path)}"`).join('\n')}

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
  
  fs.writeFileSync(contextPath, yaml);
}
```

### Step 5: Update Install to Use Feature Detection

```typescript
// Modify install() to group files into features

async install(workspacePath: string): Promise<void> {
  const config = this.loadConfig(workspacePath);
  
  // ... existing validation ...
  
  const modules = this.scanModules(workspacePath);
  
  // Group modules by feature directory
  const featureGroups = new Map<string, ModuleInfo[]>();
  const standaloneModules: ModuleInfo[] = [];
  
  for (const mod of modules) {
    const dirPath = path.dirname(mod.path);
    
    if (this.isFeatureDirectory(dirPath)) {
      if (!featureGroups.has(dirPath)) {
        featureGroups.set(dirPath, []);
      }
      featureGroups.get(dirPath)!.push(mod);
    } else {
      standaloneModules.push(mod);
    }
  }
  
  // Generate feature manifests
  for (const [featurePath, files] of featureGroups) {
    await this.generateFeatureManifest(workspacePath, featurePath, files);
  }
  
  // Generate single-file manifests for standalone modules
  for (const mod of standaloneModules) {
    await this.generateContextYaml(workspacePath, mod);
  }
  
  // ... rest of install (baseline, AGENT.md, etc.) ...
}
```

### Step 6: Update Session Snapshots for Coverage Tracking

```typescript
// Update SessionSnapshot interface
export interface SessionSnapshot {
  id: string;
  startedAt: string;
  manifestHashes: Record<string, string>;
  fileHashes: Record<string, string>;
  importGraph: Record<string, string[]>;
  manifestCoverage: Record<string, string[]>;  // NEW
}

// Update startSession to capture coverage
async startSession(workspacePath: string): Promise<SessionInfo> {
  // ... existing code ...
  
  // Capture manifest coverage
  const coverageMap = this.buildManifestCoverageMap(workspacePath);
  const manifestCoverage: Record<string, string[]> = {};
  for (const [manifestPath, coverage] of coverageMap) {
    manifestCoverage[manifestPath] = coverage.coveredFiles;
  }
  
  const snapshot: SessionSnapshot = {
    id: sessionId,
    startedAt,
    manifestHashes,
    fileHashes,
    importGraph,
    manifestCoverage  // NEW
  };
  
  // ... rest of method ...
}
```

---

## Test Suite

### File: `src/__tests__/multifile-manifest.test.ts`

```typescript
import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Multi-File Manifest Support (L11)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-l11-'));
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ===========================================================================
  // MANIFEST SCOPE DETECTION
  // ===========================================================================

  describe('getManifestScope', () => {
    test('returns "file" for legacy manifests without scope', () => {
      const manifest = {
        module: { path: 'src/index.ts', type: 'module' }
      };
      expect(engine.getManifestScope(manifest)).toBe('file');
    });

    test('returns "directory" when explicit scope: directory', () => {
      const manifest = {
        module: { path: 'src/features/auth/', type: 'feature', scope: 'directory' }
      };
      expect(engine.getManifestScope(manifest)).toBe('directory');
    });

    test('returns "file" when explicit scope: file', () => {
      const manifest = {
        module: { path: 'src/index.ts', type: 'module', scope: 'file' }
      };
      expect(engine.getManifestScope(manifest)).toBe('file');
    });

    test('infers "directory" from trailing slash', () => {
      const manifest = {
        module: { path: 'src/features/auth/', type: 'feature' }
      };
      expect(engine.getManifestScope(manifest)).toBe('directory');
    });

    test('infers "directory" from files array', () => {
      const manifest = {
        module: { 
          path: 'src/features/auth', 
          type: 'feature',
          files: ['index.ts', 'useAuth.ts']
        }
      };
      expect(engine.getManifestScope(manifest)).toBe('directory');
    });
  });

  // ===========================================================================
  // COVERED FILES RESOLUTION
  // ===========================================================================

  describe('getManifestCoveredFiles', () => {
    test('returns single file for file-scoped manifest', () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      
      const manifest = {
        module: { path: 'src/index.ts', type: 'module' }
      };
      const contextPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      
      const files = engine.getManifestCoveredFiles(testDir, contextPath, manifest);
      expect(files).toEqual(['src/index.ts']);
    });

    test('returns explicit files list when provided', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'auth'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'useAuth.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'ignored.ts'), '');
      
      const manifest = {
        module: { 
          path: 'src/auth/',
          type: 'feature',
          scope: 'directory',
          files: ['index.ts', 'useAuth.ts']  // Explicit - ignore.ts not included
        }
      };
      const contextPath = path.join(testDir, 'src', 'auth', 'CONTEXT.yaml');
      
      const files = engine.getManifestCoveredFiles(testDir, contextPath, manifest);
      expect(files).toHaveLength(2);
      expect(files).toContain('src/auth/index.ts');
      expect(files).toContain('src/auth/useAuth.ts');
      expect(files).not.toContain('src/auth/ignored.ts');
    });

    test('scans directory when no explicit files list', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'auth'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'useAuth.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'types.ts'), '');
      
      const manifest = {
        module: { 
          path: 'src/auth/',
          type: 'feature',
          scope: 'directory'
          // No files array - should scan directory
        }
      };
      const contextPath = path.join(testDir, 'src', 'auth', 'CONTEXT.yaml');
      
      const files = engine.getManifestCoveredFiles(testDir, contextPath, manifest);
      expect(files).toHaveLength(3);
      expect(files).toContain('src/auth/index.ts');
      expect(files).toContain('src/auth/useAuth.ts');
      expect(files).toContain('src/auth/types.ts');
    });

    test('excludes test files from directory scan', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'auth'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'index.test.ts'), '');
      
      const manifest = {
        module: { path: 'src/auth/', type: 'feature', scope: 'directory' }
      };
      const contextPath = path.join(testDir, 'src', 'auth', 'CONTEXT.yaml');
      
      const files = engine.getManifestCoveredFiles(testDir, contextPath, manifest);
      expect(files).toHaveLength(1);
      expect(files).toContain('src/auth/index.ts');
      expect(files).not.toContain('src/auth/index.test.ts');
    });

    test('includes nested files in directory scan', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'auth', 'hooks'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'auth', 'hooks', 'useAuth.ts'), '');
      
      const manifest = {
        module: { path: 'src/auth/', type: 'feature', scope: 'directory' }
      };
      const contextPath = path.join(testDir, 'src', 'auth', 'CONTEXT.yaml');
      
      const files = engine.getManifestCoveredFiles(testDir, contextPath, manifest);
      expect(files).toContain('src/auth/index.ts');
      expect(files).toContain('src/auth/hooks/useAuth.ts');
    });
  });

  // ===========================================================================
  // FEATURE DETECTION
  // ===========================================================================

  describe('isFeatureDirectory', () => {
    test('detects features/ pattern', () => {
      expect(engine.isFeatureDirectory('src/features/auth')).toBe(true);
      expect(engine.isFeatureDirectory('src/features/dashboard')).toBe(true);
    });

    test('detects modules/ pattern', () => {
      expect(engine.isFeatureDirectory('src/modules/user')).toBe(true);
    });

    test('detects domains/ pattern', () => {
      expect(engine.isFeatureDirectory('src/domains/billing')).toBe(true);
    });

    test('does not match regular directories', () => {
      expect(engine.isFeatureDirectory('src/components')).toBe(false);
      expect(engine.isFeatureDirectory('src/utils')).toBe(false);
      expect(engine.isFeatureDirectory('src/hooks')).toBe(false);
    });
  });

  // ===========================================================================
  // RECONCILE WITH MULTI-FILE MANIFESTS
  // ===========================================================================

  describe('reconcile with directory-scoped manifests', () => {
    test('passes when all imports declared across feature files', async () => {
      // Setup feature with multiple files
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react"; export * from "./useAuth";'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'),
        'import { useState } from "react"; export const useAuth = () => {};'
      );
      
      // Create feature manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  internal:
    - "./useAuth"
  external:
    - "react"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });

    test('fails when import undeclared in feature manifest', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react"; import axios from "axios";'  // axios not declared
      );
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => 
        m.type === 'undeclared_import' && m.details.includes('axios')
      )).toBe(true);
    });

    test('detects unused declaration in feature manifest', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'  // Only uses react
      );
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
    - "lodash"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => 
        m.type === 'unused_declaration' && m.details.includes('lodash')
      )).toBe(true);
    });
  });

  // ===========================================================================
  // BACKWARD COMPATIBILITY / REGRESSION
  // ===========================================================================

  describe('backward compatibility', () => {
    test('legacy single-file manifests still work', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'import React from "react"; export const App = () => null;'
      );
      
      // Legacy manifest (no scope field)
      fs.writeFileSync(
        path.join(testDir, 'src', 'CONTEXT.yaml'),
        `module:
  path: src/index.ts
  type: module

dependencies:
  external:
    - "react"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.0.0',  // Old version
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });

    test('mixed single-file and directory manifests coexist', async () => {
      // Feature with directory manifest
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
`
      );

      // Utility with single-file manifest
      fs.mkdirSync(path.join(testDir, 'src', 'utils'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'format.ts'),
        'export const format = (s: string) => s;'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'CONTEXT.yaml'),
        `module:
  path: src/utils/format.ts
  type: utility

dependencies:
  external:
    # none
`
      );

      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });
  });

  // ===========================================================================
  // REFACTORING TOLERANCE
  // ===========================================================================

  describe('refactoring tolerance', () => {
    test('adding file to feature does not break reconcile', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      
      // Initial state
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'
      );
      
      // Directory manifest (no explicit files list)
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      // Add new file (simulating AI adding a file)
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'),
        'import { useState } from "react"; export const useAuth = () => {};'
      );

      // Should pass because react is already declared
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });

    test('renaming file within feature does not break reconcile', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'auth-hook.ts'),  // Renamed from useAuth.ts
        'import React from "react"; export const useAuth = () => {};'
      );
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
`
      );
      
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');
      fs.writeFileSync(path.join(testDir, 'DECA_BASELINE.json'), JSON.stringify({
        version: '2.2.0',
        manifestHashes: {}
      }));

      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });
  });

  // ===========================================================================
  // INSTALL FEATURE DETECTION
  // ===========================================================================

  describe('install with feature detection', () => {
    test('generates directory manifest for features/', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'),
        'import { useState } from "react";'
      );
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      await engine.install(testDir);

      // Should have ONE manifest for the feature (not two)
      const contextPath = path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml');
      expect(fs.existsSync(contextPath)).toBe(true);
      
      const content = fs.readFileSync(contextPath, 'utf-8');
      expect(content).toContain('scope: directory');
      expect(content).toContain('index.ts');
      expect(content).toContain('useAuth.ts');
    });

    test('generates single-file manifests for non-feature directories', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'utils'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'format.ts'),
        'export const format = () => {};'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'parse.ts'),
        'export const parse = () => {};'
      );
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      await engine.install(testDir);

      // Should have separate manifests (utils is not a feature pattern)
      const contextPath = path.join(testDir, 'src', 'utils', 'CONTEXT.yaml');
      expect(fs.existsSync(contextPath)).toBe(true);
      
      const content = fs.readFileSync(contextPath, 'utf-8');
      // Should be file-scoped (legacy behavior for utils)
      expect(content).not.toContain('scope: directory');
    });
  });
});
```

---

## Regression Prevention Checklist

### Core Functionality Must Not Break

| Test | Verification |
|------|--------------|
| Legacy manifests (no scope field) reconcile correctly | ✅ Test: `legacy single-file manifests still work` |
| v0.2.x baselines load without errors | ✅ Test: backward compatibility with version check |
| Single-file manifests continue working | ✅ Test: mixed manifests coexist |
| Import extraction unchanged | ✅ Existing tests in DecaEngine.test.ts |
| Hash verification unchanged | ✅ Existing tests |
| Session start/end unchanged | ✅ Integration tests |

### New Functionality Verification

| Feature | Test |
|---------|------|
| Scope detection from explicit field | ✅ `getManifestScope` tests |
| Scope inference from path/files | ✅ `getManifestScope` tests |
| Directory scanning for coverage | ✅ `getManifestCoveredFiles` tests |
| Explicit files list respected | ✅ `getManifestCoveredFiles` tests |
| Feature directory detection | ✅ `isFeatureDirectory` tests |
| Multi-file reconciliation | ✅ `reconcile with directory-scoped` tests |
| Refactoring tolerance | ✅ Dedicated test group |

### Test Matrix

| Scenario | Manifest Type | Expected |
|----------|---------------|----------|
| v0.2.0 project, no changes | file (legacy) | Pass |
| v0.2.0 project, upgrade to v0.3.0 | file (legacy) | Pass |
| New project with features/ | directory | Pass |
| New project without features/ | file | Pass |
| Mixed file + directory manifests | both | Pass |
| Add file to directory scope | directory | Pass (if imports declared) |
| Rename file in directory scope | directory | Pass |
| Remove file from directory scope | directory | Fail (missing_in_code) |
| Undeclared import in any file | both | Fail |
| Unused declaration | both | Fail |
| Manifest tampering | both | Fail |

---

## Rollback Plan

If critical issues found post-release:

1. **Immediate:** Revert DecaEngine.ts to v0.2.1 state
2. **Keep:** New test files (useful for future attempt)
3. **Release:** v0.2.2 hotfix with v0.2.1 behavior
4. **Investigate:** Root cause before re-attempting

### Files Changed (for targeted revert)

| File | Risk | Revert Priority |
|------|------|-----------------|
| `src/types.ts` | Low | Add-only changes |
| `src/DecaEngine.ts` | **High** | Primary revert target |
| `src/__tests__/multifile-manifest.test.ts` | None | Keep |
| `package.json` | Low | Version number only |

---

## Estimated Effort Breakdown

| Phase | Time | Notes |
|-------|------|-------|
| Schema + types | 30 min | Low risk |
| Manifest resolution methods | 1 hour | Core logic |
| Update reconcile() | 1.5 hours | Most complex |
| Update install() | 1 hour | Feature detection |
| Test suite | 1.5 hours | 30+ new tests |
| Manual testing | 30 min | Real projects |
| Documentation | 30 min | README, examples |
| **Total** | **6 hours** | |

---

## Success Criteria

1. All 50 existing tests pass (regression prevention)
2. All ~35 new tests pass (new functionality)
3. Manual test: Install on feature-based project works
4. Manual test: Refactor file within feature, reconcile passes
5. Manual test: v0.2.1 project continues working after upgrade
