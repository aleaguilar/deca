/**
 * Tests for Reverse Dependency Graph (v0.5.0)
 * Task 2: imported_by tracking
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Reverse Dependency Graph (F2)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-revdep-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // IMPORT RESOLUTION TESTS
  // ==========================================================================
  
  describe('resolveImport', () => {
    test('resolves relative imports with extension', () => {
      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const x = 1;');
      
      const resolved = engine.resolveImport('src/index.ts', './utils', testDir);
      expect(resolved).toBe('src/utils.ts');
    });

    test('resolves relative imports without extension', () => {
      fs.writeFileSync(path.join(testDir, 'src/helpers.tsx'), 'export const y = 2;');
      
      const resolved = engine.resolveImport('src/app.tsx', './helpers', testDir);
      expect(resolved).toBe('src/helpers.tsx');
    });

    test('resolves directory imports to index file', () => {
      fs.mkdirSync(path.join(testDir, 'src/utils'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/utils/index.ts'), 'export * from "./helpers";');
      
      const resolved = engine.resolveImport('src/app.ts', './utils', testDir);
      expect(resolved).toBe('src/utils/index.ts');
    });

    test('resolves @/ alias to src/', () => {
      fs.mkdirSync(path.join(testDir, 'src/lib'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/lib/api.ts'), 'export const api = {};');
      
      const resolved = engine.resolveImport('src/components/Button.tsx', '@/lib/api', testDir);
      expect(resolved).toBe('src/lib/api.ts');
    });

    test('resolves ~/ alias to src/', () => {
      fs.writeFileSync(path.join(testDir, 'src/config.ts'), 'export const config = {};');
      
      const resolved = engine.resolveImport('src/pages/home.tsx', '~/config', testDir);
      expect(resolved).toBe('src/config.ts');
    });

    test('returns null for external packages', () => {
      const resolved = engine.resolveImport('src/app.ts', 'react', testDir);
      expect(resolved).toBeNull();
    });

    test('returns null for node built-ins', () => {
      const resolved = engine.resolveImport('src/app.ts', 'fs', testDir);
      expect(resolved).toBeNull();
    });

    test('returns null for non-existent files', () => {
      const resolved = engine.resolveImport('src/app.ts', './nonexistent', testDir);
      expect(resolved).toBeNull();
    });

    test('resolves parent directory imports', () => {
      fs.mkdirSync(path.join(testDir, 'src/components'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const util = 1;');
      
      const resolved = engine.resolveImport('src/components/Button.tsx', '../utils', testDir);
      expect(resolved).toBe('src/utils.ts');
    });
  });

  // ==========================================================================
  // BUILD IMPORTED_BY GRAPH TESTS
  // ==========================================================================

  describe('buildImportedByGraph', () => {
    test('builds correct reverse dependency map', () => {
      // Create a simple dependency graph:
      // A -> B, C -> B, D -> A
      fs.writeFileSync(path.join(testDir, 'src/A.ts'), `
        import { b } from './B';
        export const a = b + 1;
      `);
      fs.writeFileSync(path.join(testDir, 'src/B.ts'), `
        export const b = 42;
      `);
      fs.writeFileSync(path.join(testDir, 'src/C.ts'), `
        import { b } from './B';
        export const c = b * 2;
      `);
      fs.writeFileSync(path.join(testDir, 'src/D.ts'), `
        import { a } from './A';
        export const d = a;
      `);

      const importedBy = engine.buildImportedByGraph(testDir);
      
      // B is imported by A and C
      expect(importedBy.get('src/B.ts')).toEqual(new Set(['src/A.ts', 'src/C.ts']));
      
      // A is imported by D
      expect(importedBy.get('src/A.ts')).toEqual(new Set(['src/D.ts']));
      
      // C and D are not imported by anyone
      expect(importedBy.has('src/C.ts')).toBe(false);
      expect(importedBy.has('src/D.ts')).toBe(false);
    });

    test('handles circular dependencies', () => {
      // A -> B -> C -> A
      fs.writeFileSync(path.join(testDir, 'src/A.ts'), `
        import { c } from './C';
        export const a = c;
      `);
      fs.writeFileSync(path.join(testDir, 'src/B.ts'), `
        import { a } from './A';
        export const b = a;
      `);
      fs.writeFileSync(path.join(testDir, 'src/C.ts'), `
        import { b } from './B';
        export const c = b;
      `);

      const importedBy = engine.buildImportedByGraph(testDir);
      
      expect(importedBy.get('src/A.ts')).toEqual(new Set(['src/B.ts']));
      expect(importedBy.get('src/B.ts')).toEqual(new Set(['src/C.ts']));
      expect(importedBy.get('src/C.ts')).toEqual(new Set(['src/A.ts']));
    });

    test('excludes external package imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import React from 'react';
        import { utils } from './utils';
        export const App = () => React.createElement('div');
      `);
      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const utils = {};');

      const importedBy = engine.buildImportedByGraph(testDir);
      
      // Only internal file should be tracked
      expect(importedBy.has('src/utils.ts')).toBe(true);
      expect(importedBy.get('src/utils.ts')).toEqual(new Set(['src/app.ts']));
      
      // React should not appear
      expect(importedBy.has('react')).toBe(false);
    });

    test('handles re-exports', () => {
      fs.writeFileSync(path.join(testDir, 'src/barrel.ts'), `
        export * from './a';
        export { b } from './b';
      `);
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'export const a = 1;');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'export const b = 2;');

      const importedBy = engine.buildImportedByGraph(testDir);
      
      expect(importedBy.get('src/a.ts')).toEqual(new Set(['src/barrel.ts']));
      expect(importedBy.get('src/b.ts')).toEqual(new Set(['src/barrel.ts']));
    });
  });

  // ==========================================================================
  // WHAT IMPORTS QUERY TESTS
  // ==========================================================================

  describe('whatImports', () => {
    test('returns sorted list of importers', () => {
      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'import { core } from "./core";');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'import { core } from "./core";');
      fs.writeFileSync(path.join(testDir, 'src/c.ts'), 'import { core } from "./core";');

      const importers = engine.whatImports('src/core.ts', testDir);
      
      expect(importers).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
    });

    test('returns empty array for file with no importers', () => {
      fs.writeFileSync(path.join(testDir, 'src/orphan.ts'), 'export const orphan = 1;');

      const importers = engine.whatImports('src/orphan.ts', testDir);
      
      expect(importers).toEqual([]);
    });

    test('returns empty array for non-existent file', () => {
      const importers = engine.whatImports('src/nonexistent.ts', testDir);
      
      expect(importers).toEqual([]);
    });
  });

  // ==========================================================================
  // BASELINE INTEGRATION TESTS
  // ==========================================================================

  describe('Baseline includes importedBy', () => {
    test('install creates baseline with importedBy map', async () => {
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { helper } from './helper';
        export const main = helper();
      `);
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), `
        export const helper = () => 42;
      `);

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      expect(baseline.importedBy).toBeDefined();
      expect(baseline.importedBy['src/helper.ts']).toEqual(['src/index.ts']);
    });

    test('install detects hot files based on threshold', async () => {
      // Create a file imported by many others
      fs.writeFileSync(path.join(testDir, 'src/core.ts'), 'export const core = 1;');
      
      // Create 6 files that import core (above default threshold of 5)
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

    test('baseline importedBy survives re-install', async () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), 'import { b } from "./b";');
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), 'export const b = 1;');

      await engine.install(testDir);
      
      // Add a new importer
      fs.writeFileSync(path.join(testDir, 'src/c.ts'), 'import { b } from "./b";');
      
      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      expect(baseline.importedBy['src/b.ts']).toContain('src/a.ts');
      expect(baseline.importedBy['src/b.ts']).toContain('src/c.ts');
    });
  });

  // ==========================================================================
  // SERIALIZATION TESTS
  // ==========================================================================

  describe('importedByToObject', () => {
    test('converts Map to sorted object', () => {
      const map = new Map<string, Set<string>>();
      map.set('file1.ts', new Set(['z.ts', 'a.ts', 'm.ts']));
      map.set('file2.ts', new Set(['b.ts']));

      const obj = engine.importedByToObject(map);

      expect(obj['file1.ts']).toEqual(['a.ts', 'm.ts', 'z.ts']); // sorted
      expect(obj['file2.ts']).toEqual(['b.ts']);
    });
  });
});
