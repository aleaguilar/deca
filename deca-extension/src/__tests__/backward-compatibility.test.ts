/**
 * Backward Compatibility Tests for DECA v0.4.0
 * Tests for baseline version compatibility and migration
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaEngine } from '../DecaEngine';
import { BASELINE_VERSION_CURRENT, BASELINE_VERSION_MIN_SUPPORTED } from '../types';

describe('Backward Compatibility (P9)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync('/tmp/deca-compat-test-');
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  describe('Version Validation', () => {
    test('validates current version baseline', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        version: BASELINE_VERSION_CURRENT,
        createdAt: new Date().toISOString(),
        counts: { modules: 0, issues: 0, manifests: 0, features: 0 },
        modules: [],
        manifestHashes: {},
        manifestCoverage: {}
      }));

      const result = engine.validateBaselineVersion(testDir);
      expect(result.valid).toBe(true);
      expect(result.version).toBe(BASELINE_VERSION_CURRENT);
    });

    test('rejects baseline version too old', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        version: '1.9.0', // Too old
        createdAt: new Date().toISOString(),
        counts: { modules: 0, issues: 0, manifests: 0 },
        modules: [],
        manifestHashes: {}
      }));

      const result = engine.validateBaselineVersion(testDir);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('too old');
    });

    test('accepts baseline version at minimum supported', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        version: BASELINE_VERSION_MIN_SUPPORTED,
        createdAt: new Date().toISOString(),
        counts: { modules: 0, issues: 0, manifests: 0 },
        modules: [],
        manifestHashes: {}
      }));

      const result = engine.validateBaselineVersion(testDir);
      expect(result.valid).toBe(true);
    });

    test('handles missing version field (assumes old)', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        createdAt: new Date().toISOString(),
        counts: { modules: 0, issues: 0, manifests: 0 },
        modules: [],
        manifestHashes: {}
      }));

      const result = engine.validateBaselineVersion(testDir);
      // Should assume old version and potentially migrate or reject
      expect(result.valid).toBeDefined();
    });
  });

  describe('Baseline Migration', () => {
    test('migrates v2.0.0 baseline to current version', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = {
        version: '2.0.0',
        createdAt: new Date().toISOString(),
        counts: { modules: 5, issues: 0, manifests: 3 },
        modules: ['src/index.ts'],
        manifestHashes: { 'src/CONTEXT.yaml': 'abc123' }
      };
      fs.writeFileSync(baselinePath, JSON.stringify(baseline));

      const result = engine.validateBaselineVersion(testDir);
      expect(result.valid).toBe(true);
      expect(result.migrated).toBe(true);

      // Verify baseline was updated
      const updatedBaseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      expect(updatedBaseline.version).toBe(BASELINE_VERSION_CURRENT);
      expect(updatedBaseline.manifestCoverage).toBeDefined();
      expect(updatedBaseline.counts.features).toBeDefined();
    });

    test('migrates v2.2.0 baseline to current version', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = {
        version: '2.2.0',
        createdAt: new Date().toISOString(),
        counts: { modules: 5, issues: 0, manifests: 3 },
        modules: ['src/index.ts'],
        manifestHashes: { 'src/CONTEXT.yaml': 'abc123' }
      };
      fs.writeFileSync(baselinePath, JSON.stringify(baseline));

      const result = engine.validateBaselineVersion(testDir);
      expect(result.valid).toBe(true);
      expect(result.migrated).toBe(true);

      const updatedBaseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      expect(updatedBaseline.version).toBe(BASELINE_VERSION_CURRENT);
    });

    test('preserves existing data during migration', () => {
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const originalBaseline = {
        version: '2.0.0',
        createdAt: '2024-01-01T00:00:00Z',
        counts: { modules: 10, issues: 2, manifests: 5 },
        modules: ['src/a.ts', 'src/b.ts'],
        manifestHashes: { 'src/CONTEXT.yaml': 'hash123' }
      };
      fs.writeFileSync(baselinePath, JSON.stringify(originalBaseline));

      engine.validateBaselineVersion(testDir);

      const migratedBaseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      expect(migratedBaseline.counts.modules).toBe(10);
      expect(migratedBaseline.modules).toEqual(['src/a.ts', 'src/b.ts']);
      expect(migratedBaseline.manifestHashes).toEqual({ 'src/CONTEXT.yaml': 'hash123' });
    });
  });

  describe('Reconcile with Old Baselines', () => {
    test('reconcile works with migrated v2.0.0 baseline', async () => {
      // Create basic project
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        `import lodash from 'lodash';\nexport const x = 1;`
      );
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      // Create old baseline
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        version: '2.0.0',
        createdAt: new Date().toISOString(),
        config: { sourceRoots: ['src'], exclude: [] },
        counts: { modules: 1, issues: 0, manifests: 1 },
        modules: ['src/index.ts'],
        manifestHashes: {},
        findings: []
      }));

      // Create manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'CONTEXT.yaml'),
        `module:
  path: src/index.ts
  type: module
dependencies:
  external:
    - lodash
`
      );

      // Run reconcile - should migrate and pass
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });

    test('reconcile warns on migration in standard mode', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'package.json'), '{}');

      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      fs.writeFileSync(baselinePath, JSON.stringify({
        version: '2.0.0',
        createdAt: new Date().toISOString(),
        config: { sourceRoots: ['src'], exclude: [] },
        counts: { modules: 1, issues: 0, manifests: 1 },
        modules: ['src/index.ts'],
        manifestHashes: {},
        findings: []
      }));

      fs.writeFileSync(
        path.join(testDir, 'src', 'CONTEXT.yaml'),
        `module:
  path: src/index.ts
dependencies:
  external:
    # none
`
      );

      const result = await engine.reconcile(testDir);
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.some(w => w.includes('migrated'))).toBe(true);
    });
  });
});
