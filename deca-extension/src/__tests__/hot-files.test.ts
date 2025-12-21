/**
 * Tests for Hot File Detection (v0.5.0)
 * Task 5: High coupling file detection
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Hot File Detection (F4)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-hot-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // DETECT HOT FILES TESTS
  // ==========================================================================

  describe('detectHotFiles', () => {
    test('detects file imported by 5+ files (default threshold)', () => {
      // Create a core file imported by many others
      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      
      // Create 5 files that import core
      for (let i = 1; i <= 5; i++) {
        fs.writeFileSync(
          path.join(testDir, `src/file${i}.ts`),
          `import { core } from './core'; export const x${i} = core;`
        );
      }

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(1);
      expect(hotFiles[0].file).toBe('src/core.ts');
      expect(hotFiles[0].importerCount).toBe(5);
    });

    test('does not flag files below threshold', () => {
      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const utils = 1;');
      
      // Create only 3 files that import utils (below threshold of 5)
      for (let i = 1; i <= 3; i++) {
        fs.writeFileSync(
          path.join(testDir, `src/file${i}.ts`),
          `import { utils } from './utils'; export const x${i} = utils;`
        );
      }

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(0);
    });

    test('respects custom threshold from config', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          hotFileThreshold: 2  // Lower threshold
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/shared.ts'), 'export const shared = 1;');
      
      // Create 2 files that import shared
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'import { shared } from "./shared";');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'import { shared } from "./shared";');

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(1);
      expect(hotFiles[0].file).toBe('src/shared.ts');
      expect(hotFiles[0].importerCount).toBe(2);
    });

    test('sorts by importer count descending', () => {
      // Create two hot files with different importer counts
      fs.writeFileSync(path.join(testDir, 'src/less-hot.ts'), 'export const a = 1;');
      fs.writeFileSync(path.join(testDir, 'src/more-hot.ts'), 'export const b = 2;');

      // Configure low threshold
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['src'], hotFileThreshold: 2 })
      );

      // 2 files import less-hot
      fs.writeFileSync(path.join(testDir, 'src/i1.ts'), 'import { a } from "./less-hot";');
      fs.writeFileSync(path.join(testDir, 'src/i2.ts'), 'import { a } from "./less-hot";');
      
      // 4 files import more-hot
      fs.writeFileSync(path.join(testDir, 'src/i3.ts'), 'import { b } from "./more-hot";');
      fs.writeFileSync(path.join(testDir, 'src/i4.ts'), 'import { b } from "./more-hot";');
      fs.writeFileSync(path.join(testDir, 'src/i5.ts'), 'import { b } from "./more-hot";');
      fs.writeFileSync(path.join(testDir, 'src/i6.ts'), 'import { b } from "./more-hot";');

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(2);
      expect(hotFiles[0].file).toBe('src/more-hot.ts');
      expect(hotFiles[0].importerCount).toBe(4);
      expect(hotFiles[1].file).toBe('src/less-hot.ts');
      expect(hotFiles[1].importerCount).toBe(2);
    });

    test('returns empty array when no hot files exist', () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'export const a = 1;');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'export const b = 2;');

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(0);
    });
  });

  // ==========================================================================
  // BASELINE INTEGRATION
  // ==========================================================================

  describe('Baseline includes hot files', () => {
    test('install saves hot files in baseline', async () => {
      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      
      // Create 6 files that import core
      for (let i = 1; i <= 6; i++) {
        fs.writeFileSync(
          path.join(testDir, `src/file${i}.ts`),
          `import { core } from './core'; export const x${i} = core;`
        );
      }

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      expect(baseline.hotFiles).toContain('src/core.ts');
      expect(baseline.counts.hotFiles).toBeGreaterThanOrEqual(1);
    });

    test('baseline importedBy contains hot file data', async () => {
      fs.writeFileSync(path.join(testDir, 'src/shared.ts'), 'export const shared = 1;');
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'import { shared } from "./shared";');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'import { shared } from "./shared";');

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      expect(baseline.importedBy['src/shared.ts']).toContain('src/a.ts');
      expect(baseline.importedBy['src/shared.ts']).toContain('src/b.ts');
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION
  // ==========================================================================

  describe('Reconcile warns about hot files', () => {
    test('reconcile includes hot file warnings', async () => {
      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      
      // Create 5 files that import core
      for (let i = 1; i <= 5; i++) {
        fs.writeFileSync(
          path.join(testDir, `src/file${i}.ts`),
          `import { core } from './core'; export const x${i} = core;`
        );
      }

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      // Should have a warning about hot files
      expect(result.warnings).toBeDefined();
      const hotWarnings = result.warnings?.filter(w => w.includes('Hot file')) || [];
      expect(hotWarnings.length).toBeGreaterThan(0);
      expect(hotWarnings[0]).toContain('core.ts');
      expect(hotWarnings[0]).toContain('5 dependents');
    });

    test('no hot file warnings when none exist', async () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'export const a = 1;');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'import { a } from "./a";');

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const hotWarnings = result.warnings?.filter(w => w.includes('Hot file')) || [];
      expect(hotWarnings).toHaveLength(0);
    });
  });

  // ==========================================================================
  // EDGE CASES
  // ==========================================================================

  describe('Edge cases', () => {
    test('handles threshold of 1', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['src'], hotFileThreshold: 1 })
      );

      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'import { x } from "./utils";');

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(1);
      expect(hotFiles[0].file).toBe('src/utils.ts');
    });

    test('handles very high threshold (no hot files)', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['src'], hotFileThreshold: 100 })
      );

      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      
      for (let i = 1; i <= 10; i++) {
        fs.writeFileSync(
          path.join(testDir, `src/file${i}.ts`),
          `import { core } from './core';`
        );
      }

      const hotFiles = engine.detectHotFiles(testDir);

      expect(hotFiles).toHaveLength(0);
    });
  });
});
