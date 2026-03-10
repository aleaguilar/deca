import { DecaEngine } from '../DecaEngine';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Integration Tests', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-integration-'));
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ===========================================================================
  // FULL WORKFLOW TESTS
  // ===========================================================================

  describe('full workflow with custom config', () => {
    test('install → startSession → reconcile → endSession', async () => {
      // Setup project with custom structure
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['modules'],
          exclude: ['**/*.test.ts']
        })
      );
      fs.mkdirSync(path.join(testDir, 'modules'));
      fs.writeFileSync(
        path.join(testDir, 'modules', 'auth.ts'),
        'import jwt from "jsonwebtoken"; export const auth = () => {};'
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'test' })
      );

      // Install
      await engine.install(testDir);
      expect(fs.existsSync(path.join(testDir, 'DECA_BASELINE.json'))).toBe(true);
      expect(fs.existsSync(path.join(testDir, 'modules', 'CONTEXT.yaml'))).toBe(true);

      // Verify baseline has correct config
      const baseline = JSON.parse(fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8'));
      expect(baseline.config.sourceRoots).toContain('modules');

      // Start session
      const session = await engine.startSession(testDir);
      // Session ID format: YYYYMMDD_HHMMSS_XXXX (like migrations)
      expect(session.id).toMatch(/^\d{8}_\d{6}_[A-Z0-9]{4}$/);
      expect(fs.existsSync(path.join(testDir, '.deca_session.json'))).toBe(true);
      expect(fs.existsSync(path.join(testDir, 'DECA_SESSION_PROMPT.md'))).toBe(true);

      // Reconcile (should pass - no changes)
      const reconcile1 = await engine.reconcile(testDir);
      expect(reconcile1.passed).toBe(true);
      expect(reconcile1.mismatches).toHaveLength(0);

      // Simulate AI adding undeclared import
      fs.writeFileSync(
        path.join(testDir, 'modules', 'auth.ts'),
        'import jwt from "jsonwebtoken"; import axios from "axios"; export const auth = () => {};'
      );

      // Reconcile (should fail - undeclared import)
      const reconcile2 = await engine.reconcile(testDir);
      expect(reconcile2.passed).toBe(false);
      expect(reconcile2.mismatches.some(m => m.type === 'undeclared_import')).toBe(true);
      expect(reconcile2.mismatches.some(m => m.details.includes('axios'))).toBe(true);

      // End session
      const end = await engine.endSession(testDir);
      expect(end.session.id).toBe(session.id);
      expect(end.changes.files).toBe(1); // auth.ts changed
      expect(fs.existsSync(path.join(testDir, '.deca_session.json'))).toBe(false);
      expect(fs.existsSync(path.join(testDir, 'DECA_SESSION_PROMPT.md'))).toBe(false);

      // Verify audit log created
      expect(fs.existsSync(path.join(testDir, '.deca_audit.json'))).toBe(true);
      const auditLog = JSON.parse(fs.readFileSync(path.join(testDir, '.deca_audit.json'), 'utf-8'));
      expect(auditLog).toHaveLength(1);
      expect(auditLog[0].sessionId).toBe(session.id);
    });
  });

  // ===========================================================================
  // BACKWARD COMPATIBILITY TESTS
  // ===========================================================================

  describe('backward compatibility', () => {
    test('v0.2.0 baseline (version 2.0.0) still works', async () => {
      // Create v0.2.0 baseline (old format without config field)
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src', 'CONTEXT.yaml'), `
module:
  path: src/index.ts
  type: module

dependencies:
  internal:
    # none
  external:
    # none
`);

      const oldBaseline = {
        version: '2.0.0',
        createdAt: new Date().toISOString(),
        counts: { modules: 1, issues: 0, manifests: 1 },
        findings: [],
        modules: ['src/index.ts'],
        manifestHashes: { 'src/CONTEXT.yaml': 'abc123def456abc123def456abc123de' }
        // Note: no 'config' field in v2.0.0
      };
      fs.writeFileSync(
        path.join(testDir, 'DECA_BASELINE.json'),
        JSON.stringify(oldBaseline)
      );

      // Should not crash when reading old baseline
      const status = await engine.getStatus(testDir);
      expect(status.installed).toBe(true);
      expect(status.moduleCount).toBe(1);

      // Reconcile should still work
      const result = await engine.reconcile(testDir);
      // It will detect manifest_tampered because hashes don't match, but shouldn't crash
      expect(result).toBeDefined();
    });

    test('projects without config file use auto-detection', async () => {
      // Setup project without deca.config.json
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'export const x = 1;'
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'test' })
      );

      await engine.install(testDir);

      const baseline = JSON.parse(
        fs.readFileSync(path.join(testDir, 'DECA_BASELINE.json'), 'utf-8')
      );

      // Should have auto-detected src/
      expect(baseline.config.sourceRoots).toContain('src');
    });
  });

  // ===========================================================================
  // MANIFEST TAMPERING DETECTION TESTS
  // ===========================================================================

  describe('manifest tampering detection', () => {
    test('detects manifest modification during session', async () => {
      // Setup
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'import react from "react"; export const x = 1;'
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'test' })
      );

      await engine.install(testDir);
      await engine.startSession(testDir);

      // Tamper with manifest
      const contextPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      let content = fs.readFileSync(contextPath, 'utf-8');
      content += '\n# Tampered!';
      fs.writeFileSync(contextPath, content);

      // Reconcile should detect tampering
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'manifest_tampered')).toBe(true);
    });

    test('bidirectional reconcile detects unused declarations', async () => {
      // Setup
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        'import react from "react"; export const x = 1;'
      );
      fs.writeFileSync(
        path.join(testDir, 'package.json'),
        JSON.stringify({ name: 'test' })
      );

      // Install first to create baseline and auto-generated manifests
      await engine.install(testDir);

      // Now overwrite manifest with an unused declaration (lodash)
      // This simulates a manifest that claims lodash is a dep but code doesn't use it
      const contextPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      const manifestContent = `# DECA Context Manifest
directory:
  path: src/
  type: directory
  scope: directory

modules:
  - path: "src/index.ts"
    type: module
    dependencies:
      internal: []
      external:
        - "react"
        - "lodash"

permissions:
  allowed_to_modify:
    - "src/index.ts"
`;
      fs.writeFileSync(contextPath, manifestContent);

      // Start session AFTER writing the tampered manifest so it snapshots the new hash
      await engine.startSession(testDir);

      // Reconcile should detect unused declaration (lodash not actually imported)
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'unused_declaration')).toBe(true);
      expect(result.mismatches.some(m => m.details.includes('lodash'))).toBe(true);
    });
  });

  // ===========================================================================
  // UNINSTALL TESTS
  // ===========================================================================

  describe('uninstall', () => {
    test('removes all DECA files', async () => {
      // Setup and install
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'package.json'), JSON.stringify({ name: 'test' }));

      await engine.install(testDir);

      // Verify files exist
      expect(fs.existsSync(path.join(testDir, 'DECA_BASELINE.json'))).toBe(true);
      const agentsPath = path.join(testDir, 'AGENTS.md');
      const agentCompatPath = path.join(testDir, 'AGENT.md');
      expect(fs.existsSync(agentsPath)).toBe(true);
      expect(fs.existsSync(agentCompatPath)).toBe(true);
      expect(fs.readFileSync(agentCompatPath, 'utf-8')).toContain('AGENTS.md');
      expect(fs.existsSync(path.join(testDir, 'src', 'CONTEXT.yaml'))).toBe(true);

      // Uninstall
      const result = await engine.uninstall(testDir);

      // Verify files removed
      expect(fs.existsSync(path.join(testDir, 'DECA_BASELINE.json'))).toBe(false);
      expect(fs.existsSync(path.join(testDir, 'AGENTS.md'))).toBe(false);
      expect(fs.existsSync(path.join(testDir, 'AGENT.md'))).toBe(false);
      expect(fs.existsSync(path.join(testDir, 'src', 'CONTEXT.yaml'))).toBe(false);

      // Source files should still exist
      expect(fs.existsSync(path.join(testDir, 'src', 'index.ts'))).toBe(true);

      // Verify removed list
      expect(result.removed).toContain('DECA_BASELINE.json');
      expect(result.removed).toContain('AGENTS.md');
      expect(result.removed).toContain('AGENT.md');
    });
  });

  // ===========================================================================
  // STATUS TESTS
  // ===========================================================================

  describe('getStatus', () => {
    test('returns correct status for uninstalled project', async () => {
      const status = await engine.getStatus(testDir);
      expect(status.installed).toBe(false);
      expect(status.hasBaseline).toBe(false);
      expect(status.hasSession).toBe(false);
      expect(status.moduleCount).toBe(0);
    });

    test('returns correct status for installed project', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'package.json'), JSON.stringify({ name: 'test' }));

      await engine.install(testDir);

      const status = await engine.getStatus(testDir);
      expect(status.installed).toBe(true);
      expect(status.hasBaseline).toBe(true);
      expect(status.hasSession).toBe(false);
      expect(status.moduleCount).toBe(1);
      expect(status.manifestCount).toBe(1);
    });

    test('returns correct status during active session', async () => {
      fs.mkdirSync(path.join(testDir, 'src'));
      fs.writeFileSync(path.join(testDir, 'src', 'index.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'package.json'), JSON.stringify({ name: 'test' }));

      await engine.install(testDir);
      const session = await engine.startSession(testDir);

      const status = await engine.getStatus(testDir);
      expect(status.installed).toBe(true);
      expect(status.hasSession).toBe(true);
      expect(status.sessionId).toBe(session.id);
    });
  });
});
