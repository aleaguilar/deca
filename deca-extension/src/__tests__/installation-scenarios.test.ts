/**
 * DECA Installation Scenario Tests
 * 
 * Tests three installation scenarios:
 * 1. New Project (DECA before first commit)
 * 2. Existing Project (no previous DECA)
 * 3. Existing Project with previous DECA version (upgrade)
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import { execSync, spawnSync } from 'child_process';
import { BASELINE_VERSION_CURRENT, BASELINE_VERSION_MIN_SUPPORTED } from '../types';

describe('Installation Scenarios', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'deca-scenario-'));
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // Helper to create a basic TypeScript project structure
  function createBasicProject() {
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(testDir, 'src', 'index.ts'),
      `import { helper } from './utils';\n\nexport function main() {\n  return helper();\n}\n`
    );
    fs.writeFileSync(
      path.join(testDir, 'src', 'utils.ts'),
      `export function helper() {\n  return 'hello';\n}\n`
    );
    fs.writeFileSync(
      path.join(testDir, 'package.json'),
      JSON.stringify({ name: 'test-project', version: '1.0.0' }, null, 2)
    );
  }

  // Helper to initialize git
  function initGit() {
    execSync('git init', { cwd: testDir, stdio: 'pipe' });
    execSync('git config user.email "test@test.com"', { cwd: testDir, stdio: 'pipe' });
    execSync('git config user.name "Test"', { cwd: testDir, stdio: 'pipe' });
    // Disable commit signing so tests work in environments with global gpgsign=true
    execSync('git config commit.gpgsign false', { cwd: testDir, stdio: 'pipe' });
  }

  // Helper to make a git commit (secure: uses spawnSync to prevent command injection)
  function gitCommit(message: string) {
    execSync('git add .', { cwd: testDir, stdio: 'pipe' });
    // Use spawnSync with array arguments to prevent command injection
    const result = spawnSync('git', ['commit', '-m', message], { 
      cwd: testDir, 
      stdio: 'pipe',
      shell: false 
    });
    if (result.status !== 0) {
      throw new Error(`git commit failed: ${result.stderr?.toString()}`);
    }
  }

  // Helper to create old-format baseline
  function createLegacyBaseline(version: string) {
    const baseline = {
      version,
      createdAt: '2024-01-01T00:00:00.000Z',
      config: {
        sourceRoots: ['src'],
        exclude: ['**/*.test.ts']
      },
      counts: {
        modules: 2,
        issues: 0,
        manifests: 1
      },
      findings: [],
      modules: ['src/index.ts', 'src/utils.ts'],
      manifestHashes: {
        'src/CONTEXT.yaml': 'abc123def456'
      }
      // Note: No signature field in legacy baselines
    };
    fs.writeFileSync(
      path.join(testDir, 'DECA_BASELINE.json'),
      JSON.stringify(baseline, null, 2)
    );
  }

  // Helper to create legacy manifest
  function createLegacyManifest() {
    const manifest = `module:
  path: src/index.ts
  imports:
    - ./utils
  exports:
    - main
`;
    fs.writeFileSync(path.join(testDir, 'src', 'CONTEXT.yaml'), manifest);
  }

  // ============================================
  // SCENARIO 1: New Project (Before First Commit)
  // ============================================
  describe('Scenario 1: New Project (DECA before first commit)', () => {
    
    test('1.1: Install creates manifests in new project', async () => {
      createBasicProject();
      initGit();
      // No commits yet - fresh repo

      await engine.install(testDir);

      expect(fs.existsSync(path.join(testDir, 'src', 'CONTEXT.yaml'))).toBe(true);
    });

    test('1.2: Install creates baseline with signature', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);

      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      expect(fs.existsSync(baselinePath)).toBe(true);
      
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      expect(baseline.version).toBe(BASELINE_VERSION_CURRENT);
      expect(baseline.signature).toBeDefined();
      expect(baseline.signature.length).toBe(32);
    });

    test('1.3: Install creates hash file', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);

      const hashPath = path.join(testDir, '.deca_baseline.sha256');
      expect(fs.existsSync(hashPath)).toBe(true);
    });

    test('1.4: Install creates audit log with install entry', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);

      const auditPath = path.join(testDir, '.deca_audit.log');
      expect(fs.existsSync(auditPath)).toBe(true);
      
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      const lastEntry = JSON.parse(lines[lines.length - 1]);
      expect(lastEntry.operation).toBe('install');
      expect(lastEntry.result).toBe('pass');
    });

    test('1.5: Reconcile passes after fresh install', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      expect(result.passed).toBe(true);
      expect(result.mismatches.length).toBe(0);
    });

    test('1.6: Manifests correctly capture imports', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);

      const manifestPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      const manifestContent = fs.readFileSync(manifestPath, 'utf-8');
      
      // index.ts imports utils, so manifest should reflect this
      expect(manifestContent).toContain('imports');
      expect(manifestContent).toContain('utils');
    });

    test('1.7: Can commit after DECA install', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);
      
      // Should be able to commit without errors
      expect(() => {
        gitCommit('Initial commit with DECA');
      }).not.toThrow();
    });

    test('1.8: Reconcile still passes after commit (with re-scan)', async () => {
      createBasicProject();
      initGit();

      await engine.install(testDir);
      gitCommit('Initial commit with DECA');
      
      // After commit, git hash changed - need to re-scan baseline
      // This is expected behavior: baseline signature is tied to git state
      await engine.install(testDir);
      
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });
  });

  // ============================================
  // SCENARIO 2: Existing Project (No Previous DECA)
  // ============================================
  describe('Scenario 2: Existing Project (no previous DECA)', () => {

    test('2.1: Install works on existing project with history', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      // Add more files to simulate existing project
      fs.writeFileSync(
        path.join(testDir, 'src', 'api.ts'),
        `import { helper } from './utils';\n\nexport function fetchData() {\n  return helper();\n}\n`
      );
      gitCommit('Add API module');

      await engine.install(testDir);

      // Verify install worked by checking baseline
      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.counts.modules).toBeGreaterThanOrEqual(3);
    });

    test('2.2: Manifests created for all source files', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');

      await engine.install(testDir);

      // Should have manifest covering src files
      const manifestPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      expect(fs.existsSync(manifestPath)).toBe(true);
    });

    test('2.3: Baseline reflects existing module count', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.counts.modules).toBeGreaterThanOrEqual(2);
    });

    test('2.4: Reconcile detects undeclared imports', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      await engine.install(testDir);

      // Add undeclared import
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        `import { helper } from './utils';\nimport { newThing } from './newmodule';\n`
      );

      const result = await engine.reconcile(testDir);

      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'undeclared_import')).toBe(true);
    });

    test('2.5: Re-install detects new modules in baseline', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      await engine.install(testDir);
      
      // Check initial module count
      const initialBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      const initialModuleCount = initialBaseline.counts.modules;

      // Add new module
      fs.writeFileSync(
        path.join(testDir, 'src', 'newmodule.ts'),
        `export const newThing = 'new';\n`
      );

      // Re-install to detect new module
      await engine.install(testDir);
      
      // Check that new module is in baseline
      const updatedBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(updatedBaseline.modules).toContain('src/newmodule.ts');
      expect(updatedBaseline.counts.modules).toBe(initialModuleCount + 1);
    });

    test('2.6: Audit log tracks all operations', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');

      await engine.install(testDir);
      await engine.reconcile(testDir);

      const auditPath = path.join(testDir, '.deca_audit.log');
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      
      const operations = lines.map(l => JSON.parse(l).operation);
      expect(operations).toContain('install');
      expect(operations).toContain('reconcile');
    });
  });

  // ============================================
  // SCENARIO 3: Upgrade from Previous DECA Version
  // ============================================
  describe('Scenario 3: Existing Project with previous DECA version', () => {

    test('3.1: Reconcile migrates v2.0.0 baseline automatically', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.0.0');
      createLegacyManifest();

      const result = await engine.reconcile(testDir);

      // Should migrate and continue
      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.version).toBe(BASELINE_VERSION_CURRENT);
      expect(baseline.signature).toBeDefined();
    });

    test('3.2: Reconcile migrates v2.2.0 baseline automatically', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.2.0');
      createLegacyManifest();

      await engine.reconcile(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.version).toBe(BASELINE_VERSION_CURRENT);
    });

    test('3.3: Reconcile rejects baseline older than minimum supported', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('1.0.0'); // Too old
      createLegacyManifest();

      const result = await engine.reconcile(testDir);

      // Should fail with version error in strict mode, or warn in standard
      // The behavior depends on securityLevel
      expect(result.mismatches.length).toBeGreaterThan(0);
    });

    test('3.4: Migration preserves existing data', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.0.0');
      createLegacyManifest();

      const originalBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      const originalModules = originalBaseline.modules;

      await engine.reconcile(testDir);

      const migratedBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      
      // Modules should be preserved
      expect(migratedBaseline.modules).toEqual(originalModules);
    });

    test('3.5: Migration adds signature to unsigned baseline', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.2.0');
      createLegacyManifest();

      // Verify no signature before migration
      const beforeBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(beforeBaseline.signature).toBeUndefined();

      await engine.reconcile(testDir);

      const afterBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(afterBaseline.signature).toBeDefined();
      expect(afterBaseline.signature.length).toBe(32);
    });

    test('3.6: Migration creates hash file if missing', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.2.0');
      createLegacyManifest();

      const hashPath = path.join(testDir, '.deca_baseline.sha256');
      expect(fs.existsSync(hashPath)).toBe(false);

      await engine.reconcile(testDir);

      expect(fs.existsSync(hashPath)).toBe(true);
    });

    test('3.7: Subsequent reconciles work after migration', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      createLegacyBaseline('2.0.0');
      createLegacyManifest();

      // First reconcile triggers migration
      await engine.reconcile(testDir);

      // Second reconcile should work normally
      const result = await engine.reconcile(testDir);
      
      // No migration-related mismatches
      const migrationMismatches = result.mismatches.filter(
        m => m.details?.includes('migrat') || m.details?.includes('version')
      );
      expect(migrationMismatches.length).toBe(0);
    });

    test('3.8: Handles missing version field gracefully', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      // Create baseline without version field
      const baseline = {
        createdAt: '2024-01-01T00:00:00.000Z',
        config: { sourceRoots: ['src'] },
        counts: { modules: 2, issues: 0, manifests: 1 },
        findings: [],
        modules: ['src/index.ts', 'src/utils.ts'],
        manifestHashes: { 'src/CONTEXT.yaml': 'abc123' }
      };
      fs.writeFileSync(
        path.join(testDir, 'DECA_BASELINE.json'),
        JSON.stringify(baseline, null, 2)
      );
      createLegacyManifest();

      // Should handle gracefully
      const result = await engine.reconcile(testDir);
      
      // Should either migrate or report error, not crash
      expect(result).toBeDefined();
    });

    test('3.9: Current version baseline requires no migration', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');

      // Install fresh to get current version baseline
      await engine.install(testDir);

      const beforeBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      const beforeVersion = beforeBaseline.version;
      const beforeSignature = beforeBaseline.signature;

      // Reconcile should not trigger migration
      await engine.reconcile(testDir);

      const afterBaseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      
      expect(afterBaseline.version).toBe(beforeVersion);
      // Signature may change if content changed, but version should stay same
    });
  });

  // ============================================
  // EDGE CASES
  // ============================================
  describe('Edge Cases', () => {

    test('Empty project (no source files) handles gracefully', async () => {
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'empty-project' }, null, 2)
      );
      // Create empty src directory
      fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
      initGit();

      await engine.install(testDir);

      // Should succeed - check baseline exists with 0 modules
      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.counts.modules).toBe(0);
    });

    test('Project without git handles gracefully', async () => {
      createBasicProject();
      // Don't init git

      await engine.install(testDir);

      // Should still work, just without git hash in signature
      expect(fs.existsSync(path.join(testDir, 'DECA_BASELINE.json'))).toBe(true);
      expect(fs.existsSync(path.join(testDir, 'src', 'CONTEXT.yaml'))).toBe(true);
    });

    test('Corrupted baseline file handled gracefully', async () => {
      createBasicProject();
      initGit();
      gitCommit('Initial commit');
      
      fs.writeFileSync(
        path.join(testDir, 'DECA_BASELINE.json'),
        'not valid json {'
      );
      createLegacyManifest();

      // Should not crash
      const result = await engine.reconcile(testDir);
      expect(result).toBeDefined();
    });

    test('Multiple source roots handled correctly', async () => {
      createBasicProject();
      fs.mkdirSync(path.join(testDir, 'lib'), { recursive: true });
      fs.writeFileSync(
        path.join(testDir, 'lib', 'shared.ts'),
        `export const shared = 'value';\n`
      );
      initGit();

      // Create config with multiple source roots
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ sourceRoots: ['src', 'lib'] }, null, 2)
      );

      await engine.install(testDir);

      // Verify install worked with multiple roots
      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );
      expect(baseline.counts.modules).toBeGreaterThanOrEqual(3);
    });
  });
});
