/**
 * Tests for Sandbox Mode (v0.5.0)
 * Task 9: Isolated development workspace
 */

import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync, spawnSync } from 'child_process';

describe('Sandbox Mode (F8)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-sandbox-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // Helper to initialize git repo
  const initGit = () => {
    try {
      execSync('git init', { cwd: testDir, stdio: 'ignore' });
      execSync('git config user.email "test@test.com"', { cwd: testDir, stdio: 'ignore' });
      execSync('git config user.name "Test"', { cwd: testDir, stdio: 'ignore' });
      // Disable commit signing so tests work in environments with global gpgsign=true
      execSync('git config commit.gpgsign false', { cwd: testDir, stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };

  const gitCommit = (message: string) => {
    try {
      execSync('git add -A', { cwd: testDir, stdio: 'ignore' });
      // Use spawnSync with array arguments to prevent command injection
      const result = spawnSync('git', ['commit', '-m', message, '--allow-empty'], { 
        cwd: testDir, 
        stdio: 'ignore',
        shell: false 
      });
      return result.status === 0;
    } catch {
      return false;
    }
  };

  // ==========================================================================
  // CREATE SANDBOX TESTS
  // ==========================================================================

  describe('createSandbox', () => {
    test('creates sandbox with copy method when git unavailable', async () => {
      // No git init
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'worktree', autoCleanup: true }
        })
      );
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const app = 1;');

      const result = await engine.createSandbox(testDir);

      expect(result.method).toBe('copy');
      expect(fs.existsSync(result.path)).toBe(true);
      expect(fs.existsSync(path.join(result.path, 'src/app.ts'))).toBe(true);
    });

    test('creates sandbox with worktree method when git available', async () => {
      const gitAvailable = initGit();
      if (!gitAvailable) {
        console.log('Skipping worktree test - git not available');
        return;
      }

      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const app = 1;');
      gitCommit('Initial');

      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'worktree', autoCleanup: true }
        })
      );

      const result = await engine.createSandbox(testDir);

      expect(result.method).toBe('worktree');
      expect(result.branch).toBeDefined();
      expect(result.branch).toMatch(/^deca-session-/);
      expect(fs.existsSync(result.path)).toBe(true);

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('excludes node_modules and .git from copy', async () => {
      fs.mkdirSync(path.join(testDir, 'node_modules/package'), { recursive: true });
      fs.writeFileSync(path.join(testDir, 'node_modules/package/index.js'), '');
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const app = 1;');

      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy', autoCleanup: true }
        })
      );

      const result = await engine.createSandbox(testDir);

      expect(fs.existsSync(path.join(result.path, 'node_modules'))).toBe(false);
      expect(fs.existsSync(path.join(result.path, 'src/app.ts'))).toBe(true);

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('cleans up existing sandbox before creating new one', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const app = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy', autoCleanup: true }
        })
      );

      // Create first sandbox
      const first = await engine.createSandbox(testDir);
      fs.writeFileSync(path.join(first.path, 'marker.txt'), 'first');

      // Create second sandbox
      const second = await engine.createSandbox(testDir);

      // First sandbox marker should be gone
      expect(fs.existsSync(path.join(second.path, 'marker.txt'))).toBe(false);

      // Cleanup
      await engine.discardSandbox(testDir);
    });
  });

  // ==========================================================================
  // REVIEW SANDBOX TESTS
  // ==========================================================================

  describe('reviewSandbox', () => {
    test('detects new file in sandbox', async () => {
      fs.writeFileSync(path.join(testDir, 'src/original.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      const sandbox = await engine.createSandbox(testDir);
      
      // Add a new file in sandbox
      fs.writeFileSync(path.join(sandbox.path, 'src/newfile.ts'), 'export const y = 2;');

      const review = await engine.reviewSandbox(testDir);

      expect(review.changedFiles).toContain('src/newfile.ts');

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('detects modified file in sandbox', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      const sandbox = await engine.createSandbox(testDir);
      
      // Modify the file in sandbox
      fs.writeFileSync(path.join(sandbox.path, 'src/app.ts'), 'export const x = 2; // modified');

      const review = await engine.reviewSandbox(testDir);

      expect(review.changedFiles).toContain('src/app.ts');

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('throws error when no sandbox exists', async () => {
      await expect(engine.reviewSandbox(testDir)).rejects.toThrow('No active sandbox found');
    });
  });

  // ==========================================================================
  // MERGE SANDBOX TESTS
  // ==========================================================================

  describe('mergeSandbox', () => {
    test('merges changes back to original (copy method)', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      const sandbox = await engine.createSandbox(testDir);
      
      // Make changes in sandbox
      fs.writeFileSync(path.join(sandbox.path, 'src/app.ts'), 'export const x = 2; // updated');
      fs.writeFileSync(path.join(sandbox.path, 'src/newfile.ts'), 'export const y = 3;');

      // Save session info
      fs.writeFileSync(
        path.join(testDir, '.deca_sandbox_session.json'),
        JSON.stringify({ method: 'copy' })
      );

      const result = await engine.mergeSandbox(testDir);

      expect(result.mergedFiles.length).toBeGreaterThan(0);
      
      // Verify changes were applied
      const appContent = fs.readFileSync(path.join(testDir, 'src/app.ts'), 'utf-8');
      expect(appContent).toContain('x = 2');
      expect(fs.existsSync(path.join(testDir, 'src/newfile.ts'))).toBe(true);
      
      // Sandbox should be cleaned up
      expect(fs.existsSync(path.join(testDir, '.deca_sandbox'))).toBe(false);
    });

    test('throws error when no sandbox exists', async () => {
      await expect(engine.mergeSandbox(testDir)).rejects.toThrow('No active sandbox found');
    });
  });

  // ==========================================================================
  // DISCARD SANDBOX TESTS
  // ==========================================================================

  describe('discardSandbox', () => {
    test('removes sandbox without applying changes', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      const sandbox = await engine.createSandbox(testDir);
      
      // Make changes in sandbox
      fs.writeFileSync(path.join(sandbox.path, 'src/app.ts'), 'export const x = 999;');

      await engine.discardSandbox(testDir);

      // Sandbox should be gone
      expect(fs.existsSync(path.join(testDir, '.deca_sandbox'))).toBe(false);
      
      // Original should be unchanged
      const appContent = fs.readFileSync(path.join(testDir, 'src/app.ts'), 'utf-8');
      expect(appContent).toBe('export const x = 1;');
    });

    test('handles non-existent sandbox gracefully', async () => {
      // Should not throw
      await expect(engine.discardSandbox(testDir)).resolves.not.toThrow();
    });
  });

  // ==========================================================================
  // SESSION WITH SANDBOX TESTS
  // ==========================================================================

  describe('startSessionWithSandbox', () => {
    test('starts session with sandbox when enabled', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      await engine.install(testDir);
      const session = await engine.startSessionWithSandbox(testDir, true);

      expect(session.sandbox).toBeDefined();
      expect(session.sandbox?.path).toContain('.deca_sandbox');
      expect(fs.existsSync(session.sandbox?.path || '')).toBe(true);

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('throws error when sandbox not enabled in config', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');

      await engine.install(testDir);
      
      await expect(engine.startSessionWithSandbox(testDir, true))
        .rejects.toThrow('Sandbox mode is not enabled');
    });

    test('starts normal session when sandbox=false', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');

      await engine.install(testDir);
      const session = await engine.startSessionWithSandbox(testDir, false);

      expect(session.sandbox).toBeUndefined();
      expect(fs.existsSync(path.join(testDir, '.deca_sandbox'))).toBe(false);
    });
  });

  // ==========================================================================
  // AUDIT LOG TESTS
  // ==========================================================================

  describe('Audit logging', () => {
    test('logs sandbox_create operation', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      await engine.install(testDir);
      await engine.startSessionWithSandbox(testDir, true);

      const auditLog = fs.readFileSync(path.join(testDir, '.deca_audit.log'), 'utf-8');
      expect(auditLog).toContain('sandbox_create');

      // Cleanup
      await engine.discardSandbox(testDir);
    });

    test('logs sandbox_discard operation', async () => {
      fs.writeFileSync(path.join(testDir, 'src/app.ts'), 'export const x = 1;');
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          sandbox: { enabled: true, method: 'copy' }
        })
      );

      await engine.install(testDir);
      await engine.startSessionWithSandbox(testDir, true);
      await engine.discardSandbox(testDir);

      const auditLog = fs.readFileSync(path.join(testDir, '.deca_audit.log'), 'utf-8');
      expect(auditLog).toContain('sandbox_discard');
    });
  });
});
