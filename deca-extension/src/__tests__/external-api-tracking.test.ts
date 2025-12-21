/**
 * Tests for External API Tracking (v0.5.0)
 * Task 8: External API detection and SSOT
 */

import { DecaEngine } from '../DecaEngine';
import { DEFAULT_EXTERNAL_API_TRACKING } from '../types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('External API Tracking (F7)', () => {
  let engine: DecaEngine;
  let testDir: string;

  beforeEach(() => {
    engine = new DecaEngine();
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deca-api-'));
    fs.mkdirSync(path.join(testDir, 'src'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  // ==========================================================================
  // EXTRACT EXTERNAL API CALLS TESTS
  // ==========================================================================

  describe('extractExternalApiCalls', () => {
    const patterns = DEFAULT_EXTERNAL_API_TRACKING.patterns;

    test('detects Stripe API endpoints', () => {
      const content = `
        const response = await fetch('https://api.stripe.com/v1/customers');
        const payment = await fetch("https://api.stripe.com/v1/payments");
      `;

      const calls = engine.extractExternalApiCalls(content, patterns);

      const stripe = calls.find(c => c.name === 'Stripe');
      expect(stripe).toBeDefined();
      expect(stripe?.matches).toContain('api.stripe.com');
    });

    test('detects OpenAI API endpoints', () => {
      const content = `
        const completion = await fetch('https://api.openai.com/v1/chat/completions');
      `;

      const calls = engine.extractExternalApiCalls(content, patterns);

      const openai = calls.find(c => c.name === 'OpenAI');
      expect(openai).toBeDefined();
      expect(openai?.matches).toContain('api.openai.com');
    });

    test('returns empty for content without API calls', () => {
      const content = 'const x = 1; console.log(x);';

      const calls = engine.extractExternalApiCalls(content, patterns);

      expect(calls).toHaveLength(0);
    });

    test('deduplicates matches', () => {
      const content = `
        fetch('https://api.stripe.com/v1/a');
        fetch('https://api.stripe.com/v1/b');
        fetch('https://api.stripe.com/v1/c');
      `;

      const calls = engine.extractExternalApiCalls(content, patterns);

      const stripe = calls.find(c => c.name === 'Stripe');
      expect(stripe?.matches).toEqual(['api.stripe.com']);
    });

    test('handles custom patterns', () => {
      const customPatterns = [
        { name: 'GitHub', pattern: 'api\\.github\\.com' },
        { name: 'Twilio', pattern: 'api\\.twilio\\.com' }
      ];

      const content = `
        const repos = await fetch('https://api.github.com/repos');
        const sms = await fetch('https://api.twilio.com/send');
      `;

      const calls = engine.extractExternalApiCalls(content, customPatterns);

      expect(calls).toHaveLength(2);
      expect(calls.find(c => c.name === 'GitHub')).toBeDefined();
      expect(calls.find(c => c.name === 'Twilio')).toBeDefined();
    });
  });

  // ==========================================================================
  // BUILD API CALLS MAP TESTS
  // ==========================================================================

  describe('buildExternalApiCallsMap', () => {
    test('builds map when tracking is enabled', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          externalApiTracking: { 
            enabled: true, 
            patterns: DEFAULT_EXTERNAL_API_TRACKING.patterns 
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export async function charge() {
          return fetch('https://api.stripe.com/v1/charges');
        }
      `);

      const apiMap = engine.buildExternalApiCallsMap(testDir);

      expect(apiMap.has('src/api.ts')).toBe(true);
      const calls = apiMap.get('src/api.ts');
      expect(calls?.find(c => c.name === 'Stripe')).toBeDefined();
    });

    test('returns empty map when tracking is disabled (default)', () => {
      // Default config has externalApiTracking.enabled = false
      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export const data = fetch('https://api.stripe.com/v1/charges');
      `);

      const apiMap = engine.buildExternalApiCallsMap(testDir);

      expect(apiMap.size).toBe(0);
    });

    test('skips files without API calls', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          externalApiTracking: { 
            enabled: true, 
            patterns: DEFAULT_EXTERNAL_API_TRACKING.patterns 
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/utils.ts'), 'export const x = 1;');
      fs.writeFileSync(path.join(testDir, 'src/api.ts'), `
        export const data = fetch('https://api.stripe.com');
      `);

      const apiMap = engine.buildExternalApiCallsMap(testDir);

      expect(apiMap.has('src/utils.ts')).toBe(false);
      expect(apiMap.has('src/api.ts')).toBe(true);
    });
  });

  // ==========================================================================
  // SSOT VIOLATION DETECTION TESTS
  // ==========================================================================

  describe('detectExternalApiSSOTViolations', () => {
    beforeEach(() => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          externalApiTracking: { 
            enabled: true, 
            patterns: DEFAULT_EXTERNAL_API_TRACKING.patterns 
          }
        })
      );
    });

    test('detects same API endpoint in multiple files', () => {
      fs.writeFileSync(path.join(testDir, 'src/fileA.ts'), `
        export const a = fetch('https://api.stripe.com/v1/customers');
      `);
      fs.writeFileSync(path.join(testDir, 'src/fileB.ts'), `
        export const b = fetch('https://api.stripe.com/v1/charges');
      `);

      const violations = engine.detectExternalApiSSOTViolations(testDir);

      expect(violations).toHaveLength(1);
      expect(violations[0].apiName).toBe('Stripe');
      expect(violations[0].files).toContain('src/fileA.ts');
      expect(violations[0].files).toContain('src/fileB.ts');
    });

    test('no violations when APIs are unique per file', () => {
      fs.writeFileSync(path.join(testDir, 'src/stripe.ts'), `
        export const x = fetch('https://api.stripe.com');
      `);
      fs.writeFileSync(path.join(testDir, 'src/openai.ts'), `
        export const y = fetch('https://api.openai.com');
      `);

      const violations = engine.detectExternalApiSSOTViolations(testDir);

      expect(violations).toHaveLength(0);
    });

    test('returns empty when tracking disabled', () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          externalApiTracking: { enabled: false }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = fetch('https://api.stripe.com');
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = fetch('https://api.stripe.com');
      `);

      const violations = engine.detectExternalApiSSOTViolations(testDir);

      expect(violations).toHaveLength(0);
    });
  });

  // ==========================================================================
  // RECONCILE INTEGRATION TESTS
  // ==========================================================================

  describe('Reconcile with external API SSOT detection', () => {
    test('standard mode: API SSOT violations appear in warnings', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          externalApiTracking: { 
            enabled: true, 
            patterns: DEFAULT_EXTERNAL_API_TRACKING.patterns 
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = fetch('https://api.stripe.com');
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = fetch('https://api.stripe.com');
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const ssotWarnings = result.warnings?.filter(w => 
        w.includes('SSOT') && w.includes('Stripe')
      ) || [];
      expect(ssotWarnings.length).toBeGreaterThan(0);
    });

    test('strict mode: API SSOT violations become errors', async () => {
      fs.writeFileSync(
        path.join(testDir, 'deca.config.json'),
        JSON.stringify({
          sourceRoots: ['src'],
          securityLevel: 'strict',
          externalApiTracking: { 
            enabled: true, 
            patterns: DEFAULT_EXTERNAL_API_TRACKING.patterns 
          }
        })
      );

      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = fetch('https://api.stripe.com');
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = fetch('https://api.stripe.com');
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const ssotMismatches = result.mismatches.filter(m => 
        m.type === 'ssot_violation' && m.details.includes('Stripe')
      );
      expect(ssotMismatches.length).toBeGreaterThan(0);
    });

    test('no API warnings when tracking disabled', async () => {
      fs.writeFileSync(path.join(testDir, 'src/a.ts'), `
        export const x = fetch('https://api.stripe.com');
      `);
      fs.writeFileSync(path.join(testDir, 'src/b.ts'), `
        export const y = fetch('https://api.stripe.com');
      `);

      await engine.install(testDir);
      const result = await engine.reconcile(testDir);

      const apiWarnings = result.warnings?.filter(w => 
        w.includes('Stripe') || w.includes('OpenAI')
      ) || [];
      expect(apiWarnings).toHaveLength(0);
    });
  });
});
