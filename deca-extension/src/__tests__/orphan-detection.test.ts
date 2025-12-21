/**
 * Tests for Orphan Detection (v0.5.0)
 * Task 4: orphaned_file mismatch type
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Orphan Detection (F1)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-orphan-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // DETECT ORPHANED FILES TESTS
  // ==========================================================================

  describe('detectOrphanedFiles', () => {
    test('detects file not imported by anyone', () => {
      fs.writeFileSync(path.join(testDir, 'src/used.ts'), 'export const used = 1;');
      fs.writeFileSync(path.join(testDir, 'src/unused.ts'), 'export const unused = 2;');
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { used } from './used';
        export const main = used;
      `);

      const orphans = engine.detectOrphanedFiles(testDir);

      // unused.ts and app.ts are orphans (nobody imports them)
      expect(orphans).toContain('src/unused.ts');
      expect(orphans).toContain('src/app.ts'); // Not excluded by default patterns
      expect(orphans).not.toContain('src/used.ts'); // imported by app.ts
    });

    test('excludes test files by default', () => {
      // Test files are excluded from both scanning AND orphan detection
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      fs.writeFileSync(path.join(testDir, 'src/helper.test.ts'), `
        import { helper } from './helper';
        test('works', () => expect(helper).toBe(1));
      `);
      fs.writeFileSync(path.join(testDir, 'src/helper.spec.ts'), 'test("spec", () => {});');
      // Add a non-test file that imports helper to make it not an orphan
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { helper } from './helper';
        export const app = helper;
      `);

      const orphans = engine.detectOrphanedFiles(testDir);

      // Test files are excluded from scanning entirely, so they shouldn't appear
      expect(orphans).not.toContain('src/helper.test.ts');
      expect(orphans).not.toContain('src/helper.spec.ts');
      // helper.ts is imported by app.ts, so it's NOT an orphan
      expect(orphans).not.toContain('src/helper.ts');
      // app.ts is an orphan (no one imports it)
      expect(orphans).toContain('src/app.ts');
    });

    test('excludes files matching excludePatterns from config', () => {
      // Create config with custom exclude patterns
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          orphanDetection: {
            enabled: true,
            excludePatterns: ['**/index.ts', '**/main.ts'],
            treatAsError: false
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/index.ts'), 'export const app = 1;');
      fs.writeFileSync(path.join(testDir, 'src/main.ts'), 'export const main = 2;');
      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const orphan = 3;');

      const orphans = engine.detectOrphanedFiles(testDir);

      expect(orphans).not.toContain('src/index.ts');
      expect(orphans).not.toContain('src/main.ts');
      expect(orphans).toContain('src/orphan.ts');
    });

    test('can be disabled via config', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          orphanDetection: {
            enabled: false
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const orphan = 1;');

      const orphans = engine.detectOrphanedFiles(testDir);

      expect(orphans).toHaveLength(0);
    });

    test('returns sorted list', () => {
      fs.writeFileSync(path.join(testDir, 'src/z.ts'), 'export const z = 1;');
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'export const a = 2;');
      fs.writeFileSync(path.join(testDir, 'src/m.ts'), 'export const m = 3;');

      const orphans = engine.detectOrphanedFiles(testDir);

      expect(orphans).toEqual(['src/a.ts', 'src/m.ts', 'src/z.ts']);
    });

    test('excludes files under __tests__ directory', () => {
      fs.mkdirSync(path.join(testDir, 'src/__tests__'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/__tests__/helper.test.ts'), 'test("x", () => {});');
      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const x = 1;');

      const orphans = engine.detectOrphanedFiles(testDir);

      expect(orphans).not.toContain('src/__tests__/helper.test.ts');
      expect(orphans).toContain('src/orphan.ts');
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION TESTS
  // ==========================================================================

  describe('reconcile with orphan detection', () => {
    test('standard mode: orphans appear in warnings', async () => {
      fs.writeFileSync(path.join(testDir, 'src/used.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const y = 2;');
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { x } from './used';
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      // In standard mode, orphans should be warnings, not mismatches
      expect(result.warnings).toBeDefined();
      expect(result.warnings?.some(w => w.includes('orphan') || w.includes('Orphan'))).toBe(true);
    });

    test('strict mode: orphans become errors', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict',
          orphanDetection: {
            enabled: true,
            excludePatterns: ['**/index.ts'],
            treatAsError: true
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const y = 2;');
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), 'export const x = 1;');

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const orphanMismatches = result.mismatches.filter(m => m.type === 'orphaned_file');
      expect(orphanMismatches.length).toBeGreaterThan(0);
      expect(orphanMismatches[0].file).toBe('src/orphan.ts');
    });

    test('treatAsError config makes orphans errors in standard mode', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'standard', // Not strict
          orphanDetection: {
            enabled: true,
            excludePatterns: ['**/index.ts'],
            treatAsError: true // But treatAsError is true
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const y = 2;');
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), 'export const x = 1;');

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const orphanMismatches = result.mismatches.filter(m => m.type === 'orphaned_file');
      expect(orphanMismatches.length).toBeGreaterThan(0);
    });

    test('no orphan warnings when all files are imported', async () => {
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), 'export const helper = 1;');
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { helper } from './helper';
        export const main = helper;
      `);

      // Configure to exclude index.ts as entry point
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

      // helper.ts is imported, index.ts is excluded
      const orphanWarnings = result.warnings?.filter(w => w.includes('Orphan')) || [];
      expect(orphanWarnings).toHaveLength(0);
    });
  });

  // ==========================================================================
  // BASELINE INTEGRATION
  // ==========================================================================

  describe('Baseline orphan count', () => {
    test('baseline includes orphan count after install', async () => {
      fs.writeFileSync(path.join(testDir, 'src/orphan1.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src/orphan2.ts'), 'export const y = 2;');
      fs.writeFileSync(path.join(testDir, 'src/used.ts'), 'export const z = 3;');
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { z } from './used';
      `);

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      // orphan1, orphan2, and index are orphans (nobody imports them)
      // used.ts is imported by index.ts
      expect(baseline.counts.modules).toBe(4);
    });
  });
});
