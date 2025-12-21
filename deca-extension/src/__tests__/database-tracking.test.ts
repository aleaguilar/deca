/**
 * Tests for Database Operation Tracking (v0.5.0)
 * Task 7: Supabase operation extraction and SSOT detection
 */

import { DecaEngine } from '../DecaEngine';
import { DEFAULT_DATABASE_TRACKING } from '../types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Database Operation Tracking (F6)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-db-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // EXTRACT DATABASE OPERATIONS TESTS
  // ==========================================================================

  describe('extractDatabaseOperations', () => {
    const patterns = DEFAULT_DATABASE_TRACKING.patterns;

    test('extracts .rpc() calls', () => {
      const content = `
        const result = await supabase.rpc('do_thing');
        const other = supabase.rpc("another_thing");
      `;

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.rpc).toContain('do_thing');
      expect(ops.rpc).toContain('another_thing');
      expect(ops.rpc).toHaveLength(2);
    });

    test('extracts .from() calls', () => {
      const content = `
        const users = await supabase.from('users').select('*');
        const posts = supabase.from("posts").insert({ title: 'Hello' });
      `;

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.table).toContain('users');
      expect(ops.table).toContain('posts');
      expect(ops.table).toHaveLength(2);
    });

    test('extracts .invoke() calls', () => {
      const content = `
        const { data } = await supabase.functions.invoke('process-data');
        supabase.functions.invoke("send-email", { body: {} });
      `;

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.invoke).toContain('process-data');
      expect(ops.invoke).toContain('send-email');
      expect(ops.invoke).toHaveLength(2);
    });

    test('deduplicates operations within same file', () => {
      const content = `
        await supabase.from('users').select('*');
        await supabase.from('users').insert({});
        await supabase.from('users').delete();
      `;

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.table).toEqual(['users']);
    });

    test('handles mixed operations', () => {
      const content = `
        const users = await supabase.from('users').select('*');
        const result = await supabase.rpc('calculate_total');
        await supabase.functions.invoke('notify');
      `;

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.table).toContain('users');
      expect(ops.rpc).toContain('calculate_total');
      expect(ops.invoke).toContain('notify');
    });

    test('returns empty arrays for content without operations', () => {
      const content = 'const x = 1; console.log(x);';

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.rpc).toHaveLength(0);
      expect(ops.table).toHaveLength(0);
      expect(ops.invoke).toHaveLength(0);
    });

    test('handles backtick strings', () => {
      const content = 'const data = await supabase.from(`users`).select();';

      const ops = engine.extractDatabaseOperations(content, patterns);

      expect(ops.table).toContain('users');
    });
  });

  // ==========================================================================
  // BUILD DATABASE OPERATIONS MAP TESTS
  // ==========================================================================

  describe('buildDatabaseOperationsMap', () => {
    test('builds map when tracking is enabled', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export async function getUsers() {
          return supabase.from('users').select('*');
        }
      `);

      const opsMap = engine.buildDatabaseOperationsMap(testDir);

      expect(opsMap.has('src/api.ts')).toBe(true);
      expect(opsMap.get('src/api.ts')?.table).toContain('users');
    });

    test('returns empty map when tracking is disabled', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: false }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export const data = supabase.from('users').select('*');
      `);

      const opsMap = engine.buildDatabaseOperationsMap(testDir);

      expect(opsMap.size).toBe(0);
    });

    test('skips files without operations', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export const data = supabase.from('users').select('*');
      `);

      const opsMap = engine.buildDatabaseOperationsMap(testDir);

      expect(opsMap.has('src/utils.ts')).toBe(false);
      expect(opsMap.has('src/api.ts')).toBe(true);
    });
  });

  // ==========================================================================
  // SSOT VIOLATION DETECTION TESTS
  // ==========================================================================

  describe('detectSSOTViolations', () => {
    beforeEach(() => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );
    });

    test('detects same table accessed in multiple files', () => {
      fs.writeFileSync(path.join(testDir, 'src/fileA.ts'), `
        export const users = supabase.from('users').select('*');
      `);
      fs.writeFileSync(path.join(testDir, 'src/fileB.ts'), `
        export const allUsers = supabase.from('users').select('id');
      `);

      const violations = engine.detectSSOTViolations(testDir);

      expect(violations).toHaveLength(1);
      expect(violations[0].operationType).toBe('table');
      expect(violations[0].operationName).toBe('users');
      expect(violations[0].files).toContain('src/fileA.ts');
      expect(violations[0].files).toContain('src/fileB.ts');
    });

    test('detects same RPC called in multiple files', () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        await supabase.rpc('calculate_total');
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        await supabase.rpc('calculate_total');
      `);

      const violations = engine.detectSSOTViolations(testDir);

      const rpcViolation = violations.find(v => 
        v.operationType === 'rpc' && v.operationName === 'calculate_total'
      );
      expect(rpcViolation).toBeDefined();
      expect(rpcViolation?.files).toHaveLength(2);
    });

    test('no violations when operations are unique per file', () => {
      fs.writeFileSync(path.join(testDir, 'src/users.ts'), `
        export const data = supabase.from('users').select('*');
      `);
      fs.writeFileSync(path.join(testDir, 'src/posts.ts'), `
        export const data = supabase.from('posts').select('*');
      `);

      const violations = engine.detectSSOTViolations(testDir);

      expect(violations).toHaveLength(0);
    });

    test('returns empty when tracking disabled', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: false }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        await supabase.from('users').select();
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        await supabase.from('users').select();
      `);

      const violations = engine.detectSSOTViolations(testDir);

      expect(violations).toHaveLength(0);
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION TESTS
  // ==========================================================================

  describe('Reconcile with SSOT detection', () => {
    test('standard mode: SSOT violations appear in warnings', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = supabase.from('users').select();
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = supabase.from('users').select();
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const ssotWarnings = result.warnings?.filter(w => w.includes('SSOT')) || [];
      expect(ssotWarnings.length).toBeGreaterThan(0);
      expect(ssotWarnings[0]).toContain('users');
    });

    test('strict mode: SSOT violations become errors', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict',
          databaseTracking: { enabled: true, patterns: DEFAULT_DATABASE_TRACKING.patterns }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = supabase.from('users').select();
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = supabase.from('users').select();
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const ssotMismatches = result.mismatches.filter(m => m.type === 'ssot_violation');
      expect(ssotMismatches.length).toBeGreaterThan(0);
      expect(ssotMismatches[0].details).toContain('Consider centralizing');
    });

    test('no SSOT warnings when tracking disabled', async () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = supabase.from('users').select();
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = supabase.from('users').select();
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const ssotWarnings = result.warnings?.filter(w => w.includes('SSOT')) || [];
      expect(ssotWarnings).toHaveLength(0);
    });
  });
});
