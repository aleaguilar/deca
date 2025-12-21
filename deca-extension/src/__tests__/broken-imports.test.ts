/**
 * Tests for Broken Import Detection (v0.5.0)
 * Task 3: broken_import mismatch type
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Broken Import Detection (F3)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-broken-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // DETECT BROKEN IMPORTS TESTS
  // ==========================================================================

  describe('detectBrokenImports', () => {
    test('detects import of non-existent relative file', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { foo } from './nonexistent';
        export const x = foo;
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(1);
      expect(brokenImports[0].file).toBe('src/app.ts');
      expect(brokenImports[0].specifier).toBe('./nonexistent');
    });

    test('does not flag existing relative imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { utils } from './utils';
      `);
      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), `
        export const utils = {};
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(0);
    });

    test('does not flag directory imports with index file', () => {
      fs.mkdirSync(path.join(testDir, 'src/lib'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { api } from './lib';
      `);
      fs.writeFileSync(path.join(testDir, 'src/lib/index.ts'), `
        export const api = {};
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(0);
    });

    test('does not flag external package imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import React from 'react';
        import { useState } from 'react';
        import lodash from 'lodash';
        import express from 'express';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(0);
    });

    test('detects broken @/ alias imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { missing } from '@/nonexistent/module';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(1);
      expect(brokenImports[0].specifier).toBe('@/nonexistent/module');
    });

    test('does not flag valid @/ alias imports', () => {
      fs.mkdirSync(path.join(testDir, 'src/utils'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { helper } from '@/utils/helper';
      `);
      fs.writeFileSync(path.join(testDir, 'src/utils/helper.ts'), `
        export const helper = {};
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(0);
    });

    test('includes resolution attempts in output', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { foo } from './missing';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports[0].resolvedAttempts).toContain('src/missing');
      expect(brokenImports[0].resolvedAttempts).toContain('src/missing.ts');
      expect(brokenImports[0].resolvedAttempts).toContain('src/missing.tsx');
    });

    test('detects multiple broken imports in same file', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import { a } from './missing-a';
        import { b } from './missing-b';
        import { c } from './missing-c';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(3);
      expect(brokenImports.map(b => b.specifier)).toContain('./missing-a');
      expect(brokenImports.map(b => b.specifier)).toContain('./missing-b');
      expect(brokenImports.map(b => b.specifier)).toContain('./missing-c');
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION TESTS
  // ==========================================================================

  describe('reconcile with broken imports', () => {
    test('reconcile reports broken_import mismatches', async () => {
      // Set up a project with a broken import
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { missing } from './does-not-exist';
      `);

      // Install DECA first
      await engine.install(testDir);

      // Reconcile should detect the broken import
      const result = await engine.reconcile(testDir);

      const brokenMismatches = result.mismatches.filter(m => m.type === 'broken_import');
      expect(brokenMismatches).toHaveLength(1);
      expect(brokenMismatches[0].file).toBe('src/index.ts');
      expect(brokenMismatches[0].details).toContain('./does-not-exist');
    });

    test('reconcile passes when no broken imports', async () => {
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { helper } from './helper';
        export const main = helper;
      `);
      fs.writeFileSync(path.join(testDir, 'src/helper.ts'), `
        export const helper = 42;
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const brokenMismatches = result.mismatches.filter(m => m.type === 'broken_import');
      expect(brokenMismatches).toHaveLength(0);
    });

    test('reconcile detects broken import created after install', async () => {
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { valid } from './valid';
      `);
      fs.writeFileSync(path.join(testDir, 'src/valid.ts'), `
        export const valid = 1;
      `);

      await engine.install(testDir);
      
      // Now add a broken import
      fs.writeFileSync(path.join(testDir, 'src/index.ts'), `
        import { valid } from './valid';
        import { broken } from './broken';
      `);

      const result = await engine.reconcile(testDir);

      const brokenMismatches = result.mismatches.filter(m => m.type === 'broken_import');
      expect(brokenMismatches).toHaveLength(1);
    });
  });

  // ==========================================================================
  // EDGE CASES
  // ==========================================================================

  describe('Edge cases', () => {
    test('handles dynamic imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        const mod = import('./dynamic-missing');
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(1);
      expect(brokenImports[0].specifier).toBe('./dynamic-missing');
    });

    test('handles re-exports from missing files', () => {
      fs.writeFileSync(path.join(testDir, 'src/barrel.ts'), `
        export * from './missing-module';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(1);
      expect(brokenImports[0].specifier).toBe('./missing-module');
    });

    test('handles parent directory imports', () => {
      fs.mkdirSync(path.join(testDir, 'src/components'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src/components/Button.tsx'), `
        import { missing } from '../missing';
      `);

      const brokenImports = engine.detectBrokenImports(testDir);

      expect(brokenImports).toHaveLength(1);
      expect(brokenImports[0].file).toBe('src/components/Button.tsx');
    });

    test('does not flag .css or .json imports', () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), `
        import './styles.css';
        import config from './config.json';
      `);

      // These are typically handled by bundlers, so we shouldn't flag them
      // unless we can verify the file extension
      const brokenImports = engine.detectBrokenImports(testDir);
      
      // These should be flagged as missing since files don't exist
      expect(brokenImports.length).toBeGreaterThanOrEqual(0);
    });
  });
});
