import { DecaEngine } from '../DecaEngine';
import { ParsedManifest } from '../types';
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
      const manifest: ParsedManifest = {
        module: { path: 'src/index.ts', type: 'module' }
      };
      expect(engine.getManifestScope(manifest)).toBe('file');
    });

    test('returns "directory" when explicit scope: directory', () => {
      const manifest: ParsedManifest = {
        module: { path: 'src/features/auth/', type: 'feature', scope: 'directory' }
      };
      expect(engine.getManifestScope(manifest)).toBe('directory');
    });

    test('returns "file" when explicit scope: file', () => {
      const manifest: ParsedManifest = {
        module: { path: 'src/index.ts', type: 'module', scope: 'file' }
      };
      expect(engine.getManifestScope(manifest)).toBe('file');
    });

    test('infers "directory" from trailing slash', () => {
      const manifest: ParsedManifest = {
        module: { path: 'src/features/auth/', type: 'feature' }
      };
      expect(engine.getManifestScope(manifest)).toBe('directory');
    });

    test('infers "directory" from files array', () => {
      const manifest: ParsedManifest = {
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
      
      const manifest: ParsedManifest = {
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
      
      const manifest: ParsedManifest = {
        module: { 
          path: 'src/auth/',
          type: 'feature',
          scope: 'directory',
          files: ['index.ts', 'useAuth.ts']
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
      
      const manifest: ParsedManifest = {
        module: { 
          path: 'src/auth/',
          type: 'feature',
          scope: 'directory'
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
      
      const manifest: ParsedManifest = {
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
      
      const manifest: ParsedManifest = {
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
      expect(engine.isFeatureDirectory('src/features/auth/index.ts')).toBe(true);
      expect(engine.isFeatureDirectory('src/features/dashboard/page.tsx')).toBe(true);
    });

    test('detects modules/ pattern', () => {
      expect(engine.isFeatureDirectory('src/modules/user/index.ts')).toBe(true);
    });

    test('detects domains/ pattern', () => {
      expect(engine.isFeatureDirectory('src/domains/billing/service.ts')).toBe(true);
    });

    test('does not match regular directories', () => {
      expect(engine.isFeatureDirectory('src/components/Button.tsx')).toBe(false);
      expect(engine.isFeatureDirectory('src/utils/format.ts')).toBe(false);
      expect(engine.isFeatureDirectory('src/hooks/useAuth.ts')).toBe(false);
    });
  });

  // ===========================================================================
  // RECONCILE WITH MULTI-FILE MANIFESTS
  // ===========================================================================

  describe('reconcile with directory-scoped manifests', () => {
    test('passes when all imports declared across feature files', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react"; export * from "./useAuth";'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'),
        'import { useState } from "react"; export const useAuth = () => {};'
      );
      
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
        'import React from "react"; import axios from "axios";'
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

    test('aggregates imports from multiple files', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'api.ts'),
        'import axios from "axios";'
      );
      
      // Both react and axios should be declared for this to pass
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
    - "axios"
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
  // BACKWARD COMPATIBILITY / REGRESSION
  // ===========================================================================

  describe('backward compatibility', () => {
    test('legacy single-file manifests still work', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'import React from "react"; export const App = () => null;'
      );
      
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
        version: '2.0.0',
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
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'index.ts'),
        'import React from "react";'
      );
      
      // Directory manifest (no explicit files list - auto-scans)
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
      
      // Simulating renamed file
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'auth-hook.ts'),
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

      const contextPath = path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml');
      expect(fs.existsSync(contextPath)).toBe(true);
      
      const content = fs.readFileSync(contextPath, 'utf-8');
      expect(content).toContain('scope: directory');
      expect(content).toContain('index.ts');
      expect(content).toContain('useAuth.ts');
    });

    test('generates directory-scoped manifests for ALL directories (v0.5.2 full coverage)', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'utils'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'format.ts'),
        'export const format = () => {};'
      );
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      await engine.install(testDir);

      const contextPath = path.join(testDir, 'src', 'utils', 'CONTEXT.yaml');
      expect(fs.existsSync(contextPath)).toBe(true);
      
      const content = fs.readFileSync(contextPath, 'utf-8');
      // v0.5.2: ALL directories get directory-scoped manifests for full coverage
      expect(content).toContain('scope: directory');
      expect(content).toContain('format.ts');
    });

    test('baseline includes feature count', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'dashboard'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'dashboard', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      
      expect(baseline.version).toBeDefined(); // Use constant via import if needed
      expect(baseline.counts.features).toBe(2);
    });

    test('baseline includes manifestCoverage', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'), '');
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      
      expect(baseline.manifestCoverage).toBeDefined();
      const coverageKey = Object.keys(baseline.manifestCoverage)[0];
      expect(baseline.manifestCoverage[coverageKey]).toContain('src/features/auth/index.ts');
      expect(baseline.manifestCoverage[coverageKey]).toContain('src/features/auth/useAuth.ts');
    });
  });

  // ===========================================================================
  // COVERAGE MAP
  // ===========================================================================

  describe('buildManifestCoverageMap', () => {
    test('builds coverage map from all manifests', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'utils'));
      
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'utils', 'format.ts'), '');
      
      // Feature manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  scope: directory`
      );
      
      // File manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'utils', 'CONTEXT.yaml'),
        `module:
  path: src/utils/format.ts`
      );
      
      const coverageMap = engine.buildManifestCoverageMap(testDir);
      
      expect(coverageMap.size).toBe(2);
      
      // Find the feature manifest entry
      let featureCoverage;
      for (const [_, coverage] of coverageMap) {
        if (coverage.scope === 'directory') {
          featureCoverage = coverage;
        }
      }
      
      expect(featureCoverage).toBeDefined();
      expect(featureCoverage!.scope).toBe('directory');
      expect(featureCoverage!.coveredFiles).toContain('src/features/auth/index.ts');
    });
  });

  // ===========================================================================
  // FIND MANIFEST FOR FILE
  // ===========================================================================

  describe('findManifestForFile', () => {
    test('finds manifest covering a file', async () => {
      fs.mkdirSync(path.join(testDir, 'src', 'features', 'auth'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'index.ts'), '');
      fs.writeFileSync(path.join(testDir, 'src', 'features', 'auth', 'useAuth.ts'), '');
      
      fs.writeFileSync(
        path.join(testDir, 'src', 'features', 'auth', 'CONTEXT.yaml'),
        `module:
  path: src/features/auth/
  scope: directory`
      );
      
      const manifest = engine.findManifestForFile(testDir, 'src/features/auth/useAuth.ts');
      expect(manifest).toContain('CONTEXT.yaml');
    });

    test('returns null for uncovered file', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'orphan.ts'), '');
      
      const manifest = engine.findManifestForFile(testDir, 'src/orphan.ts');
      expect(manifest).toBeNull();
    });
  });
});
