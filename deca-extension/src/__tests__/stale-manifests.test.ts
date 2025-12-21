/**
 * Tests for Stale Manifest Detection (v0.5.0)
 * Task 6: stale_manifest mismatch type
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Stale Manifest Detection (F5)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-stale-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // DETECT STALE MANIFESTS TESTS
  // ==========================================================================

  describe('detectStaleManifests', () => {
    test('detects manifest with missing module.path', () => {
      // Create a manifest pointing to a non-existent file
      fs.writeFileSync(
        path.join(testDir, 'src/CONTEXT.yaml'),
        `module:
  path: src/deleted-file.ts
  type: utility
dependencies:
  internal: []
  external: []`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(1);
      expect(staleManifests[0].manifestPath).toBe('src/CONTEXT.yaml');
      expect(staleManifests[0].missingPaths).toContain('src/deleted-file.ts');
    });

    test('detects manifest with missing files in module.files array', () => {
      fs.mkdirSync(path.join(testDir, 'src/feature'), { recursive: true });
      
      // Create one file but reference two in manifest
      fs.writeFileSync(path.join(testDir, 'src/feature/existing.ts'), 'export const x = 1;');
      
      fs.writeFileSync(
        path.join(testDir, 'src/feature/CONTEXT.yaml'),
        `module:
  path: src/feature/
  scope: directory
  files:
    - existing.ts
    - deleted.ts
    - also-deleted.ts`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(1);
      expect(staleManifests[0].missingPaths).toContain('src/feature/deleted.ts');
      expect(staleManifests[0].missingPaths).toContain('src/feature/also-deleted.ts');
      expect(staleManifests[0].missingPaths).not.toContain('src/feature/existing.ts');
    });

    test('does not flag manifest with all files present', () => {
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      
      fs.writeFileSync(
        path.join(testDir, 'src/CONTEXT.yaml'),
        `module:
  path: src/helper.ts
  type: utility`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(0);
    });

    test('handles directory-scoped manifest with missing directory', () => {
      // Create manifest for directory that doesn't exist
      fs.writeFileSync(
        path.join(testDir, 'src/CONTEXT.yaml'),
        `module:
  path: src/deleted-feature/
  scope: directory`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(1);
      expect(staleManifests[0].missingPaths).toContain('src/deleted-feature');
    });

    test('handles valid directory-scoped manifest', () => {
      fs.mkdirSync(path.join(testDir, 'src/feature'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/feature/index.ts'), 'export const x = 1;');
      
      fs.writeFileSync(
        path.join(testDir, 'src/feature/CONTEXT.yaml'),
        `module:
  path: src/feature/
  scope: directory`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(0);
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION TESTS
  // ==========================================================================

  describe('Reconcile with stale manifests', () => {
    test('standard mode: stale manifests appear in warnings', async () => {
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      
      await engine.install(testDir);
      
      // Now delete the file but keep the manifest
      fs.unlinkSync(path.join(testDir, 'src/helper.ts'));
      
      const result = await engine.reconcile(testDir);

      const staleWarnings = result.warnings?.filter(w => 
        w.includes('Stale') || w.includes('stale')
      ) || [];
      expect(staleWarnings.length).toBeGreaterThan(0);
    });

    test('strict mode: stale manifests become errors', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict'
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      
      await engine.install(testDir);
      
      // Delete the file
      fs.unlinkSync(path.join(testDir, 'src/helper.ts'));
      
      const result = await engine.reconcile(testDir);

      const staleMismatches = result.mismatches.filter(m => m.type === 'stale_manifest');
      expect(staleMismatches.length).toBeGreaterThan(0);
      expect(staleMismatches[0].details).toContain('Run');
    });

    test('no stale warnings when all files exist', async () => {
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      
      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const staleWarnings = result.warnings?.filter(w => 
        w.includes('Stale') || w.includes('stale')
      ) || [];
      expect(staleWarnings).toHaveLength(0);
    });

    test('suggestion to run install is included', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict'
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      
      await engine.install(testDir);
      fs.unlinkSync(path.join(testDir, 'src/helper.ts'));
      
      const result = await engine.reconcile(testDir);

      const staleMismatch = result.mismatches.find(m => m.type === 'stale_manifest');
      expect(staleMismatch?.details).toContain('install');
    });
  });

  // ==========================================================================
  // EDGE CASES
  // ==========================================================================

  describe('Edge cases', () => {
    test('handles multiple stale manifests', () => {
      fs.mkdirSync(path.join(testDir, 'src/a'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src/b'), { recursive: true });
      
      fs.writeFileSync(
        path.join(testDir, 'src/a/CONTEXT.yaml'),
        `module:
  path: src/a/missing.ts`
      );
      
      fs.writeFileSync(
        path.join(testDir, 'src/b/CONTEXT.yaml'),
        `module:
  path: src/b/also-missing.ts`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(2);
    });

    test('handles manifest with multiple missing files', () => {
      fs.mkdirSync(path.join(testDir, 'src/feature'), { recursive: true });
      
      fs.writeFileSync(
        path.join(testDir, 'src/feature/CONTEXT.yaml'),
        `module:
  path: src/feature/
  scope: directory
  files:
    - missing1.ts
    - missing2.ts
    - missing3.ts
    - missing4.ts`
      );

      const staleManifests = engine.detectStaleManifests(testDir);

      expect(staleManifests).toHaveLength(1);
      expect(staleManifests[0].missingPaths).toHaveLength(4);
    });

    test('handles malformed manifest gracefully', () => {
      fs.writeFileSync(
        path.join(testDir, 'src/CONTEXT.yaml'),
        'this is not valid yaml: [{'
      );

      // Should not throw
      const staleManifests = engine.detectStaleManifests(testDir);
      expect(staleManifests).toHaveLength(0);
    });
  });
});
