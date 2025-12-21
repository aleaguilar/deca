import { DecaEngine } from '../DecaEngine';
import { DEFAULT_CONFIG, AUTO_DETECT_ROOTS, BASELINE_VERSION_CURRENT } from '../types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('DecaEngine', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-test-'));
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ===========================================================================
  // CONFIGURATION LOADING TESTS
  // ===========================================================================

  describe('loadConfig', () => {
    test('returns default config when no deca.config.json exists', () => {
      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toEqual(['src']);
      expect(config.exclude).toContain('**/*.test.ts');
      expect(config.manifestLocation).toBe('colocated');
    });

    test('loads custom config from deca.config.json', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['app', 'lib'] })
      );

      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toEqual(['app', 'lib']);
      // Should still have default exclude patterns
      expect(config.exclude).toContain('**/*.test.ts');
    });

    test('auto-detects source roots when no config exists', () => {
      fs.mkdirSync(path.join(testDir, 'app'));
      fs.mkdirSync(path.join(testDir, 'lib'));

      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toContain('app');
      expect(config.sourceRoots).toContain('lib');
    });

    test('handles invalid JSON gracefully', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        '{ invalid json }'
      );

      // Should not throw, should fall back to auto-detect or default
      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toBeDefined();
    });

    test('merges user config with defaults', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['custom'] })
      );

      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toEqual(['custom']);
      // Default exclude patterns should be preserved
      expect(config.exclude).toContain('**/*.test.ts');
      expect(config.manifestLocation).toBe('colocated');
    });

    test('respects custom exclude patterns', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          exclude: ['**/custom-exclude/**']
        })
      );

      const config = engine.loadConfig(testDir);
      expect(config.exclude).toContain('**/custom-exclude/**');
      // Should NOT have default patterns when user specifies exclude
      expect(config.exclude).not.toContain('**/*.test.ts');
    });

    // =========================================================================
    // v0.5.0 Configuration Tests
    // =========================================================================

    test('includes v0.5.0 default config values', () => {
      const config = engine.loadConfig(testDir);
      
      // Orphan detection defaults
      expect(config.orphanDetection).toBeDefined();
      expect(config.orphanDetection?.enabled).toBe(true);
      expect(config.orphanDetection?.treatAsError).toBe(false);
      expect(config.orphanDetection?.excludePatterns).toContain('**/pages/**');
      
      // Hot file threshold
      expect(config.hotFileThreshold).toBe(5);
      
      // Manifest age
      expect(config.maxManifestAge).toBe(24);
      
      // Database tracking (disabled by default)
      expect(config.databaseTracking).toBeDefined();
      expect(config.databaseTracking?.enabled).toBe(false);
      expect(config.databaseTracking?.patterns.rpc).toBeDefined();
      
      // External API tracking (disabled by default)
      expect(config.externalApiTracking).toBeDefined();
      expect(config.externalApiTracking?.enabled).toBe(false);
      
      // Sandbox (disabled by default)
      expect(config.sandbox).toBeDefined();
      expect(config.sandbox?.enabled).toBe(false);
      expect(config.sandbox?.method).toBe('worktree');
      expect(config.sandbox?.autoCleanup).toBe(true);
    });

    test('merges custom orphan detection config with defaults', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          orphanDetection: {
            enabled: true,
            treatAsError: true
          }
        })
      );

      const config = engine.loadConfig(testDir);
      expect(config.orphanDetection?.enabled).toBe(true);
      expect(config.orphanDetection?.treatAsError).toBe(true);
      // Should preserve default excludePatterns
      expect(config.orphanDetection?.excludePatterns).toContain('**/pages/**');
    });

    test('allows custom hot file threshold', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          hotFileThreshold: 10
        })
      );

      const config = engine.loadConfig(testDir);
      expect(config.hotFileThreshold).toBe(10);
    });

    test('merges custom database tracking patterns', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: {
            enabled: true,
            patterns: {
              rpc: '\\.customRpc\\('
            }
          }
        })
      );

      const config = engine.loadConfig(testDir);
      expect(config.databaseTracking?.enabled).toBe(true);
      expect(config.databaseTracking?.patterns.rpc).toBe('\\.customRpc\\(');
      // Should preserve default table and invoke patterns
      expect(config.databaseTracking?.patterns.table).toBeDefined();
      expect(config.databaseTracking?.patterns.invoke).toBeDefined();
    });

    test('allows custom sandbox configuration', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: {
            enabled: true,
            method: 'copy'
          }
        })
      );

      const config = engine.loadConfig(testDir);
      expect(config.sandbox?.enabled).toBe(true);
      expect(config.sandbox?.method).toBe('copy');
      // Should preserve default autoCleanup
      expect(config.sandbox?.autoCleanup).toBe(true);
    });

    test('v0.4.0 config without v0.5.0 fields loads with defaults', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict',
          importExtraction: 'ast'
        })
      );

      const config = engine.loadConfig(testDir);
      // v0.4.0 fields preserved
      expect(config.securityLevel).toBe('strict');
      expect(config.importExtraction).toBe('ast');
      // v0.5.0 fields have defaults
      expect(config.orphanDetection?.enabled).toBe(true);
      expect(config.hotFileThreshold).toBe(5);
      expect(config.databaseTracking?.enabled).toBe(false);
    });
  });

  // ===========================================================================
  // GLOB MATCHING TESTS
  // ===========================================================================

  describe('matchGlob', () => {
    test('matches exact file extensions', () => {
      expect(engine.matchGlob('src/file.test.ts', '**/*.test.ts')).toBe(true);
      expect(engine.matchGlob('file.test.ts', '**/*.test.ts')).toBe(true);
      expect(engine.matchGlob('src/file.ts', '**/*.test.ts')).toBe(false);
    });

    test('matches directory patterns', () => {
      expect(engine.matchGlob('src/__tests__/file.ts', '**/__tests__/**')).toBe(true);
      expect(engine.matchGlob('__tests__/file.ts', '**/__tests__/**')).toBe(true);
      expect(engine.matchGlob('src/file.ts', '**/__tests__/**')).toBe(false);
    });

    test('matches nested paths', () => {
      expect(engine.matchGlob('src/components/__tests__/Button.test.ts', '**/__tests__/**')).toBe(true);
      expect(engine.matchGlob('src/deep/nested/__tests__/file.ts', '**/__tests__/**')).toBe(true);
    });

    test('matches .d.ts files', () => {
      expect(engine.matchGlob('src/types.d.ts', '**/*.d.ts')).toBe(true);
      expect(engine.matchGlob('types.d.ts', '**/*.d.ts')).toBe(true);
      expect(engine.matchGlob('src/types.ts', '**/*.d.ts')).toBe(false);
    });

    test('handles Windows-style paths', () => {
      expect(engine.matchGlob('src\\file.test.ts', '**/*.test.ts')).toBe(true);
      expect(engine.matchGlob('src\\__tests__\\file.ts', '**/__tests__/**')).toBe(true);
    });
  });

  describe('isExcluded', () => {
    test('excludes files matching any pattern', () => {
      const patterns = ['**/*.test.ts', '**/__tests__/**'];
      expect(engine.isExcluded('src/file.test.ts', patterns)).toBe(true);
      expect(engine.isExcluded('src/__tests__/file.ts', patterns)).toBe(true);
      expect(engine.isExcluded('src/file.ts', patterns)).toBe(false);
    });

    test('returns false for empty patterns array', () => {
      expect(engine.isExcluded('src/file.test.ts', [])).toBe(false);
    });
  });

  // ===========================================================================
  // MODULE SCANNING TESTS
  // ===========================================================================

  describe('scanModules', () => {
    test('scans src/ directory by default', () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'export const x = 1;'
      );

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('src/index.ts');
    });

    test('scans multiple source roots', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['app', 'lib'] })
      );
      fs.mkdirSync(path.join(testDir, 'app'));
      fs.mkdirSync(path.join(testDir, 'lib'));
      fs.writeFileSync(path.join(testDir, 'app', 'page.tsx'), 'export default function() {}');
      fs.writeFileSync(path.join(testDir, 'lib', 'utils.ts'), 'export const util = 1;');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(2);
      expect(modules.map(m => m.path)).toContain('app/page.tsx');
      expect(modules.map(m => m.path)).toContain('lib/utils.ts');
    });

    test('excludes test files by default', () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src', 'index.test.ts'), 'test("x", () => {});');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('src/index.ts');
    });

    test('excludes __tests__ directories by default', () => {
      fs.mkdirSync(path.join(testDir, 'src', '__tests__'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src', '__tests__', 'index.test.ts'), 'test("x", () => {});');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('src/index.ts');
    });

    test('excludes .d.ts files by default', () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src', 'types.d.ts'), 'declare const y: number;');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('src/index.ts');
    });

    test('returns empty array when no source roots exist', () => {
      // No src/, app/, lib/, etc.
      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(0);
    });

    test('handles nested directories', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'components', 'ui'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'components', 'ui', 'Button.tsx'),
        'export const Button = () => null;'
      );

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('src/components/ui/Button.tsx');
    });

    test('determines module types correctly', () => {
      fs.mkdirSync(path.join(testDir, 'src', 'pages'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'hooks'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'components'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'utils'), { recursive: true });

      fs.writeFileSync(path.join(testDir, 'src', 'pages', 'Home.tsx'), 'export default function() {}');
      fs.writeFileSync(path.join(testDir, 'src', 'hooks', 'useAuth.ts'), 'export const useAuth = () => {}');
      fs.writeFileSync(path.join(testDir, 'src', 'components', 'Button.tsx'), 'export const Button = () => null');
      fs.writeFileSync(path.join(testDir, 'src', 'utils', 'format.ts'), 'export const format = () => {}');

      const modules = engine.scanModules(testDir);
      
      const pageModule = modules.find(m => m.path.includes('pages'));
      const hookModule = modules.find(m => m.path.includes('hooks'));
      const componentModule = modules.find(m => m.path.includes('components'));
      const utilModule = modules.find(m => m.path.includes('utils'));

      expect(pageModule?.type).toBe('page');
      expect(hookModule?.type).toBe('hook');
      expect(componentModule?.type).toBe('component');
      expect(utilModule?.type).toBe('utility');
    });
  });

  // ===========================================================================
  // IMPORT EXTRACTION TESTS
  // ===========================================================================

  describe('extractImports', () => {
    test('extracts standard imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        import React from 'react';
        import { useState } from 'react';
        import * as lodash from 'lodash';
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('react');
      expect(imports).toContain('lodash');
    });

    test('extracts relative imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        import { Button } from './components/Button';
        import { utils } from '../lib/utils';
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('./components/Button');
      expect(imports).toContain('../lib/utils');
    });

    test('extracts alias imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        import { Button } from '@/components/Button';
        import { utils } from '~/lib/utils';
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('@/components/Button');
      expect(imports).toContain('~/lib/utils');
    });

    test('extracts side-effect imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        import './styles.css';
        import 'normalize.css';
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('./styles.css');
      expect(imports).toContain('normalize.css');
    });

    test('extracts dynamic imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        const module = await import('./dynamic');
        import('./another').then(m => m.default);
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('./dynamic');
      expect(imports).toContain('./another');
    });

    test('extracts re-exports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        export { Button } from './Button';
        export * from './utils';
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('./Button');
      expect(imports).toContain('./utils');
    });

    test('extracts require statements', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `
        const fs = require('fs');
        const path = require('path');
      `);

      const imports = engine.extractImports(filePath);
      expect(imports).toContain('fs');
      expect(imports).toContain('path');
    });

    test('returns empty array for non-existent file', () => {
      const imports = engine.extractImports(path.join(testDir, 'nonexistent.ts'));
      expect(imports).toEqual([]);
    });
  });

  // ===========================================================================
  // REGRESSION TESTS - Existing Behavior Must Not Break
  // ===========================================================================

  describe('regression: existing src/ projects', () => {
    test('standard src/ project works without config', async () => {
      // Setup standard project
      fs.mkdirSync(path.join(testDir, 'src', 'pages'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'src', 'components'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'src', 'pages', 'Dashboard.tsx'),
        `import React from 'react';
import { Button } from '../components/Button';
export default function Dashboard() { return <Button />; }`
      );
      fs.writeFileSync(
        path.join(testDir, 'src', 'components', 'Button.tsx'),
        `import React from 'react';
export const Button = () => <button>Click</button>;`
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'test-project' })
      );

      // Run install
      await engine.install(testDir);

      // Verify baseline created
      expect(fs.existsSync(path.join(testDir, 'DECA_BASELINE.json'))).toBe(true);

      // Verify manifests created
      expect(fs.existsSync(path.join(testDir, 'src', 'pages', 'CONTEXT.yaml'))).toBe(true);
      expect(fs.existsSync(path.join(testDir, 'src', 'components', 'CONTEXT.yaml'))).toBe(true);

      // Verify baseline has correct module count
      const baseline = JSON.parse(fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8'));
      expect(baseline.counts.modules).toBe(2);
      expect(baseline.version).toBe(BASELINE_VERSION_CURRENT);
    });

    test('imports are correctly extracted (regression)', () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        `import React from 'react';
import { useState, useEffect } from 'react';
import * as lodash from 'lodash';
import './styles.css';
import type { User } from './types';
export { something } from './other';`
      );

      const modules = engine.scanModules(testDir);
      expect(modules[0].imports).toContain('react');
      expect(modules[0].imports).toContain('lodash');
      expect(modules[0].imports).toContain('./styles.css');
      expect(modules[0].imports).toContain('./types');
      expect(modules[0].imports).toContain('./other');
    });
  });

  // ===========================================================================
  // NEXT.JS PROJECT TESTS (New Capability)
  // ===========================================================================

  describe('Next.js app/ directory support', () => {
    test('auto-detects app/ directory', () => {
      fs.mkdirSync(path.join(testDir, 'app'));
      fs.writeFileSync(
        path.join(testDir, 'app', 'page.tsx'),
        'export default function Home() { return <div>Home</div>; }'
      );

      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toContain('app');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(1);
      expect(modules[0].path).toBe('app/page.tsx');
      expect(modules[0].type).toBe('page');
    });

    test('scans both app/ and lib/ for Next.js projects', () => {
      fs.mkdirSync(path.join(testDir, 'app'));
      fs.mkdirSync(path.join(testDir, 'lib'));
      fs.writeFileSync(path.join(testDir, 'app', 'page.tsx'), 'export default function() {}');
      fs.writeFileSync(path.join(testDir, 'lib', 'utils.ts'), 'export const util = 1;');

      const config = engine.loadConfig(testDir);
      expect(config.sourceRoots).toContain('app');
      expect(config.sourceRoots).toContain('lib');

      const modules = engine.scanModules(testDir);
      expect(modules).toHaveLength(2);
    });

    test('full Next.js install workflow', async () => {
      // Setup Next.js-like structure
      fs.mkdirSync(path.join(testDir, 'app', 'dashboard'), { recursive: true });
      fs.mkdirSync(path.join(testDir, 'lib'));
      fs.writeFileSync(
        path.join(testDir, 'app', 'page.tsx'),
        `import { utils } from '@/lib/utils';
export default function Home() { return <div>{utils()}</div>; }`
      );
      fs.writeFileSync(
        path.join(testDir, 'app', 'dashboard', 'page.tsx'),
        `import { utils } from '@/lib/utils';
export default function Dashboard() { return <div>{utils()}</div>; }`
      );
      fs.writeFileSync(
        path.join(testDir, 'lib', 'utils.ts'),
        'export const utils = () => "util";'
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'next-app' })
      );

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      expect(baseline.counts.modules).toBe(3);
      expect(baseline.config.sourceRoots).toContain('app');
      expect(baseline.config.sourceRoots).toContain('lib');
    });
  });

  // ===========================================================================
  // HASH FUNCTION TESTS
  // ===========================================================================

  describe('hashContent', () => {
    test('returns consistent hash for same content', () => {
      const hash1 = engine.hashContent('test content');
      const hash2 = engine.hashContent('test content');
      expect(hash1).toBe(hash2);
    });

    test('returns different hash for different content', () => {
      const hash1 = engine.hashContent('content 1');
      const hash2 = engine.hashContent('content 2');
      expect(hash1).not.toBe(hash2);
    });

    test('returns 32 character hash', () => {
      const hash = engine.hashContent('test');
      expect(hash).toHaveLength(32);
    });
  });

  describe('hashFile', () => {
    test('returns FILE_NOT_FOUND for missing file', () => {
      const hash = engine.hashFile(path.join(testDir, 'nonexistent.ts'));
      expect(hash).toBe('FILE_NOT_FOUND');
    });

    test('returns consistent hash for same file', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, 'content');
      
      const hash1 = engine.hashFile(filePath);
      const hash2 = engine.hashFile(filePath);
      expect(hash1).toBe(hash2);
    });
  });

  // ===========================================================================
  // ERROR HANDLING TESTS
  // ===========================================================================

  describe('error handling', () => {
    test('install throws when no source roots found', async () => {
      // Empty directory with no recognized source folders
      await expect(engine.install(testDir)).rejects.toThrow(/No source directories found/);
    });

    test('install with explicit config for nonexistent directory throws', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['nonexistent'] })
      );

      await expect(engine.install(testDir)).rejects.toThrow(/No source directories found/);
    });
  });
});
