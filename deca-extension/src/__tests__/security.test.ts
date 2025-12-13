/**
 * Security Tests for DECA v0.4.0
 * Tests for: baseline integrity, uncovered files, AST extraction, 
 * dangerous patterns, boundary violations
 */

import * as fs from 'fs';
import * as path from 'path';
import { DecaEngine } from '../DecaEngine';

describe('Security Hardening (v0.4.0)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync('/tmp/deca-security-test-');
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // Helper to create a basic project structure
  const createBasicProject = () => {
    fs.mkdirSync(path.join(testDir, 'src'));
    fs.writeFileSync(
      path.join(testDir, 'package.json'),
      JSON.stringify({ name: 'test', version: '1.0.0' }, null, 2)
    );
    fs.writeFileSync(
      path.join(testDir, 'src', 'index.ts'),
      `import lodash from 'lodash';\nexport const x = 1;`
    );
  };

  describe('Baseline Integrity', () => {
    test('validateBaselineIntegrity returns valid for new project', () => {
      createBasicProject();
      const result = engine.validateBaselineIntegrity(testDir);
      expect(result.valid).toBe(true);
    });

    test('baseline is signed after install', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      
      expect(baseline.signature).toBeDefined();
      expect(baseline.signature.length).toBe(32);
    });

    test('hash file is created after install', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      const hashPath = path.join(testDir, '.deca_baseline.sha256');
      expect(fs.existsSync(hashPath)).toBe(true);
      
      const hash = fs.readFileSync(hashPath, 'utf-8').trim();
      expect(hash.length).toBe(32);
    });

    test('detects baseline file modification', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Tamper with baseline
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      baseline.counts.modules = 999; // Modify
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      const result = engine.validateBaselineIntegrity(testDir);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('modified outside DECA');
    });

    test('detects signature mismatch', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Tamper with signature
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      baseline.signature = 'invalid-signature-xxxxxxxx';
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      // Also update the hash file to match new file
      const hashPath = path.join(testDir, '.deca_baseline.sha256');
      fs.writeFileSync(hashPath, engine.hashFile(baselinePath));
      
      const result = engine.validateBaselineIntegrity(testDir);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('signature mismatch');
    });

    test('reconcile catches baseline tampering in standard mode', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Tamper with baseline
      const baselinePath = path.join(testDir, 'DECA_BASELINE.json');
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
      baseline.counts.modules = 999;
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
      
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'baseline_tampered')).toBe(true);
    });
  });

  describe('AST Import Extraction', () => {
    test('extracts standard imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `import React from 'react';
import { useState } from 'react';
import * as lodash from 'lodash';`);
      
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('react');
      expect(imports).toContain('lodash');
    });

    test('extracts dynamic imports with string literals', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `const mod = await import('lodash');`);
      
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('lodash');
    });

    test('extracts require statements', () => {
      const filePath = path.join(testDir, 'test.js');
      fs.writeFileSync(filePath, `const fs = require('fs');`);
      
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('fs');
    });

    test('extracts re-exports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `export { foo } from './foo';
export * from './bar';`);
      
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('./foo');
      expect(imports).toContain('./bar');
    });

    test('handles TSX files', () => {
      const filePath = path.join(testDir, 'test.tsx');
      fs.writeFileSync(filePath, `import React from 'react';
const App = () => <div>Hello</div>;`);
      
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('react');
    });

    test('falls back to regex on parse error', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `import lodash from 'lodash'; // valid
this is not valid typescript {{{{`);
      
      // Should not throw, should fall back to regex
      const imports = engine.extractImportsAST(filePath);
      expect(imports).toContain('lodash');
    });
  });

  describe('Dangerous Pattern Detection', () => {
    test('detects eval() usage', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `const result = eval('1 + 1');`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0]).toContain('eval()');
    });

    test('detects new Function()', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `const fn = new Function('a', 'return a * 2');`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0]).toContain('Function constructor');
    });

    test('detects dynamic require with variable', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `const modName = 'lodash';
const mod = require(modName);`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0]).toContain('Dynamic require()');
    });

    test('detects dynamic import with variable', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `const modName = 'lodash';
const mod = await import(modName);`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBeGreaterThan(0);
      expect(warnings[0]).toContain('Dynamic import()');
    });

    test('does not flag string literal imports', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `import('lodash');
require('fs');`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBe(0);
    });

    test('returns empty for clean files', () => {
      const filePath = path.join(testDir, 'test.ts');
      fs.writeFileSync(filePath, `import lodash from 'lodash';
export const x = lodash.get({}, 'a');`);
      
      const warnings = engine.detectDangerousPatterns(filePath);
      expect(warnings.length).toBe(0);
    });
  });

  describe('Uncovered File Detection', () => {
    test('reconcile in strict mode fails on uncovered files', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Create a new file without manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'sneaky.ts'),
        `import axios from 'axios'; export const y = 1;`
      );
      
      // Create strict config
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ 
          sourceRoots: ['src'],
          securityLevel: 'strict',
          exclude: []
        })
      );
      
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(false);
      expect(result.mismatches.some(m => m.type === 'uncovered_file')).toBe(true);
    });

    test('reconcile in standard mode warns on uncovered files', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Create a new file without manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'sneaky.ts'),
        `export const y = 1;`
      );
      
      const result = await engine.reconcile(testDir);
      expect(result.warnings).toBeDefined();
      expect(result.warnings!.some(w => w.includes('Uncovered'))).toBe(true);
    });

    test('legacy mode does not check for uncovered files', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Create legacy config
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ 
          sourceRoots: ['src'],
          securityLevel: 'legacy',
          exclude: []
        })
      );
      
      // Create a new file without manifest
      fs.writeFileSync(
        path.join(testDir, 'src', 'sneaky.ts'),
        `export const y = 1;`
      );
      
      const result = await engine.reconcile(testDir);
      expect(result.warnings).toBeUndefined();
      expect(result.mismatches.filter(m => m.type === 'uncovered_file').length).toBe(0);
    });
  });

  describe('Audit Logging', () => {
    test('install creates audit log entry', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      const auditPath = path.join(testDir, '.deca_audit.log');
      expect(fs.existsSync(auditPath)).toBe(true);
      
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      const lastEntry = JSON.parse(lines[lines.length - 1]);
      
      expect(lastEntry.operation).toBe('install');
      expect(lastEntry.result).toBe('pass');
    });

    test('reconcile creates audit log entry', async () => {
      createBasicProject();
      await engine.install(testDir);
      await engine.reconcile(testDir);
      
      const auditPath = path.join(testDir, '.deca_audit.log');
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      const lastEntry = JSON.parse(lines[lines.length - 1]);
      
      expect(lastEntry.operation).toBe('reconcile');
    });

    test('audit log is append-only', async () => {
      createBasicProject();
      await engine.install(testDir);
      await engine.reconcile(testDir);
      await engine.reconcile(testDir);
      
      const auditPath = path.join(testDir, '.deca_audit.log');
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      
      expect(lines.length).toBe(3); // install + 2 reconciles
    });

    test('verify creates audit log entry', async () => {
      createBasicProject();
      await engine.install(testDir);
      await engine.verify(testDir);
      
      const auditPath = path.join(testDir, '.deca_audit.log');
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      const lastEntry = JSON.parse(lines[lines.length - 1]);
      
      expect(lastEntry.operation).toBe('verify');
      expect(lastEntry.result).toBeDefined();
    });

    test('session_start creates audit log entry', async () => {
      createBasicProject();
      await engine.install(testDir);
      await engine.startSession(testDir);
      
      const auditPath = path.join(testDir, '.deca_audit.log');
      const lines = fs.readFileSync(auditPath, 'utf-8').trim().split('\n');
      const lastEntry = JSON.parse(lines[lines.length - 1]);
      
      expect(lastEntry.operation).toBe('session_start');
      expect(lastEntry.sessionId).toBeDefined();
      expect(lastEntry.result).toBe('pass');
    });
  });

  describe('Boundary Violations', () => {
    test('endSession tracks modified files', async () => {
      createBasicProject();
      await engine.install(testDir);
      await engine.startSession(testDir);
      
      // Modify a file during session
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        `import lodash from 'lodash';\nexport const x = 2; // modified`
      );
      
      const result = await engine.endSession(testDir);
      expect(result.changes.files).toBeGreaterThan(0);
    });

    test('endSession reports boundary violations when file not in allowed_to_modify', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      // Update manifest to restrict modifications
      const manifestPath = path.join(testDir, 'src', 'CONTEXT.yaml');
      const manifest = `module:
  path: src/
  type: module
  scope: directory
dependencies:
  external:
    - lodash
permissions:
  allowed_to_modify:
    - "src/other.ts"  # only this file allowed
`;
      fs.writeFileSync(manifestPath, manifest);
      
      // Start session after manifest update
      await engine.startSession(testDir);
      
      // Modify index.ts which is NOT in allowed_to_modify
      fs.writeFileSync(
        path.join(testDir, 'src', 'index.ts'),
        `import lodash from 'lodash';\nexport const x = 999;`
      );
      
      const result = await engine.endSession(testDir);
      expect(result.violations).toBeDefined();
      expect(result.violations!.some(v => v.includes('index.ts'))).toBe(true);
    });
  });

  describe('Config-Driven Security', () => {
    test('AST extraction can be enabled via config', async () => {
      createBasicProject();
      
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ 
          sourceRoots: ['src'],
          importExtraction: 'ast'
        })
      );
      
      await engine.install(testDir);
      
      // Should still work - just uses AST internally
      const result = await engine.reconcile(testDir);
      expect(result.passed).toBe(true);
    });

    test('requireFullCoverage can be disabled', async () => {
      createBasicProject();
      await engine.install(testDir);
      
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({ 
          sourceRoots: ['src'],
          securityLevel: 'standard',
          requireFullCoverage: false
        })
      );
      
      // Create uncovered file
      fs.writeFileSync(
        path.join(testDir, 'src', 'uncovered.ts'),
        `export const z = 1;`
      );
      
      const result = await engine.reconcile(testDir);
      // Should NOT have warnings about uncovered files
      expect(result.warnings?.some(w => w.includes('Uncovered'))).toBeFalsy();
    });
  });

  describe('matchesAnyPattern', () => {
    test('matches exact paths', () => {
      expect(engine.matchesAnyPattern('src/index.ts', ['src/index.ts'])).toBe(true);
    });

    test('matches glob patterns', () => {
      expect(engine.matchesAnyPattern('src/utils/helper.ts', ['src/utils/*'])).toBe(true);
    });

    test('matches double-star patterns', () => {
      expect(engine.matchesAnyPattern('src/deep/nested/file.ts', ['src/**/*.ts'])).toBe(true);
    });

    test('returns false for non-matching', () => {
      expect(engine.matchesAnyPattern('src/index.ts', ['lib/*'])).toBe(false);
    });
  });
});
