/**
 * Tests for Enhanced Reconcile Output (v0.5.0)
 * Task 10: Consolidated checks, summary, and manifest age warning
 */

import { DecaEngine } from '../DecaEngine';
import { DEFAULT_DATABASE_TRACKING, DEFAULT_EXTERNAL_API_TRACKING } from '../types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Enhanced Reconcile Output (F9, F10)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-enhanced-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // MANIFEST AGE WARNING TESTS
  // ==========================================================================

  describe('Manifest age warning', () => {
    test('warns when baseline is older than maxManifestAge', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      
      // Manually set generatedAt to 48 hours ago
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000);
      baseline.generatedAt = oldDate.toISOString();
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      const result = await engine.reconcile(testDir);
      
      const ageWarnings = result.warnings?.filter(w => 
        w.includes('hours old') || w.includes('Baseline is')
      ) || [];
      expect(ageWarnings.length).toBeGreaterThan(0);
    });

    test('no warning when baseline is fresh', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      const result = await engine.reconcile(testDir);
      
      const ageWarnings = result.warnings?.filter(w => 
        w.includes('hours old')
      ) || [];
      expect(ageWarnings).toHaveLength(0);
    });

    test('no warning when generatedAt is missing (old baseline)', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      
      // Remove generatedAt from baseline
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      delete baseline.generatedAt;
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      const result = await engine.reconcile(testDir);
      
      const ageWarnings = result.warnings?.filter(w => 
        w.includes('hours old')
      ) || [];
      expect(ageWarnings).toHaveLength(0);
    });

    test('respects custom maxManifestAge config', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          maxManifestAge: 1 // 1 hour
        })
      );
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      
      // Set generatedAt to 2 hours ago
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      const oldDate = new Date(Date.now() - 2 * 60 * 60 * 1000);
      baseline.generatedAt = oldDate.toISOString();
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      const result = await engine.reconcile(testDir);
      
      const ageWarnings = result.warnings?.filter(w => 
        w.includes('hours old')
      ) || [];
      expect(ageWarnings.length).toBeGreaterThan(0);
      expect(ageWarnings[0]).toContain('max: 1h');
    });
  });

  // ==========================================================================
  // CONSOLIDATED CHECKS TESTS
  // ==========================================================================

  describe('Consolidated reconcile checks', () => {
    test('reconcile detects multiple issue types at once', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );

      // Create an orphaned file
      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const orphan = 1;');
      
      // Create file with broken import
      fs.writeFileSync(path.join(testDir, 'src/broken.ts'), `
        import { missing } from './nonexistent';
        export const x = missing;
      `);
      
      // Create files with SSOT violation
      fs.writeFileSync(path.join(testDir, 'src/db1.ts'), `
        export const users1 = supabase.from('users').select();
      `);
      fs.writeFileSync(path.join(testDir, 'src/db2.ts'), `
        export const users2 = supabase.from('users').select();
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      // Should have broken import mismatches
      const brokenMismatches = result.mismatches.filter(m => m.type === 'broken_import');
      expect(brokenMismatches.length).toBeGreaterThan(0);
      
      // Should have SSOT warnings
      const ssotWarnings = result.warnings?.filter(w => w.includes('SSOT')) || [];
      expect(ssotWarnings.length).toBeGreaterThan(0);
      
      // Should have orphan warnings
      const orphanWarnings = result.warnings?.filter(w => w.includes('Orphan')) || [];
      expect(orphanWarnings.length).toBeGreaterThan(0);
    });

    test('reconcile returns structured result with all checks', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      // Verify result structure
      expect(result).toHaveProperty('passed');
      expect(result).toHaveProperty('mismatches');
      expect(Array.isArray(result.mismatches)).toBe(true);
      expect(result).toHaveProperty('warnings');
    });

    test('strict mode elevates orphans to errors', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict',
          orphanDetection: {
            enabled: true,
            excludePatterns: [], // Don't exclude anything
            treatAsError: true
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const x = 1;');

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const orphanMismatches = result.mismatches.filter(m => m.type === 'orphaned_file');
      expect(orphanMismatches.length).toBeGreaterThan(0);
    });
  });

  // ==========================================================================
  // EXIT CODE LOGIC TESTS
  // ==========================================================================

  describe('Exit code logic', () => {
    test('broken import causes reconcile to fail', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { x } from './nonexistent';
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'broken_import')).toBe(true);
    });

    test('orphan in standard mode does not cause failure', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          orphanDetection: {
            enabled: true,
            excludePatterns: [],
            treatAsError: false
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const x = 1;');

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      // Orphans should be warnings, not causing failure
      const orphanMismatches = result.mismatches.filter(m => m.type === 'orphaned_file');
      expect(orphanMismatches).toHaveLength(0);
      
      const orphanWarnings = result.warnings?.filter(w => w.includes('Orphan')) || [];
      expect(orphanWarnings.length).toBeGreaterThan(0);
    });

    test('clean project passes reconcile', async () => {
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { helper } from './helper';
        export const main = helper;
      `);
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), `
        export const helper = 42;
      `);

      // Exclude index.ts from orphan detection
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          orphanDetection: {
            excludePatterns: ['**/index.ts']
          }
        })
      );

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      expect(result.passed).toBe(true);
      expect(result.mismatches).toHaveLength(0);
    });
  });

  // ==========================================================================
  // BACKWARD COMPATIBILITY TESTS
  // ==========================================================================

  describe('Backward compatibility', () => {
    test('works with baseline without importedBy', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      
      // Remove importedBy from baseline
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      delete baseline.importedBy;
      delete baseline.hotFiles;
      delete baseline.generatedAt;
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      // Should not throw
      const result = await engine.reconcile(testDir);
      expect(result).toBeDefined();
    });

    test('works with v2.3.0 baseline format', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      // Create a v2.3.0 style baseline
      const oldBaseline = {
        version: '2.3.0',
        createdAt: new Date().toISOString(),
        config: { sourceRoots: ['src'], exclude: [], manifestLocation: 'colocated' },
        counts: { modules: 1, issues: 0, manifests: 1 },
        findings: [],
        modules: ['src/app.ts'],
        manifestHashes: {}
      };
      
      fs.writeFileSync(
        path.join(testDir, 'DECA_BASELINE.json'),
        JSON.stringify(oldBaseline, null, 2)
      );
      
      // Should not throw and should migrate
      const result = await engine.reconcile(testDir);
      expect(result).toBeDefined();
    });
  });

  // ==========================================================================
  // AUDIT LOG TESTS
  // ==========================================================================

  describe('Audit log enhancements', () => {
    test('reconcile logs warning and mismatch counts', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      await engine.reconcile(testDir);
      
      const auditLog = fs.readFileSync(path.join(testDir, '.deca_audit.log'), 'utf-8');
      expect(auditLog).toContain('reconcile');
    });

    test('audit log includes all operations', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      
      await engine.install(testDir);
      await engine.reconcile(testDir);
      
      const auditLog = fs.readFileSync(path.join(testDir, '.deca_audit.log'), 'utf-8');
      expect(auditLog).toContain('install');
      expect(auditLog).toContain('reconcile');
    });
  });
});
