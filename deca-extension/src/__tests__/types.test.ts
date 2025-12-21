/**
 * Tests for DECA types and helper functions
 */

import { 
  getMismatchSeverity, 
  MISMATCH_LABELS, 
  MismatchType,
  DEFAULT_CONFIG,
  DEFAULT_ORPHAN_DETECTION,
  DEFAULT_DATABASE_TRACKING,
  DEFAULT_SANDBOX
} from '../types';

describe('Types', () => {
  describe('getMismatchSeverity', () => {
    test('always returns error for critical issues', () => {
      expect(getMismatchSeverity('undeclared_import')).toBe('error');
      expect(getMismatchSeverity('baseline_tampered')).toBe('error');
      expect(getMismatchSeverity('manifest_tampered')).toBe('error');
      expect(getMismatchSeverity('broken_import')).toBe('error');
    });

    test('returns warning for optional checks in standard mode', () => {
      expect(getMismatchSeverity('orphaned_file', false)).toBe('warning');
      expect(getMismatchSeverity('uncovered_file', false)).toBe('warning');
      expect(getMismatchSeverity('ssot_violation', false)).toBe('warning');
      expect(getMismatchSeverity('dangerous_pattern', false)).toBe('warning');
    });

    test('returns error for optional checks in strict mode', () => {
      expect(getMismatchSeverity('orphaned_file', true)).toBe('error');
      expect(getMismatchSeverity('uncovered_file', true)).toBe('error');
      expect(getMismatchSeverity('ssot_violation', true)).toBe('error');
      expect(getMismatchSeverity('dangerous_pattern', true)).toBe('error');
    });

    test('returns warning for informational issues', () => {
      expect(getMismatchSeverity('unused_declaration')).toBe('warning');
      expect(getMismatchSeverity('hot_file_modified')).toBe('warning');
      expect(getMismatchSeverity('stale_manifest')).toBe('warning');
    });
  });

  describe('MISMATCH_LABELS', () => {
    test('has labels for all v0.4.0 mismatch types', () => {
      const v040Types: MismatchType[] = [
        'undeclared_import',
        'unused_declaration',
        'missing_in_code',
        'manifest_tampered',
        'baseline_tampered',
        'uncovered_file',
        'boundary_violation',
        'dangerous_pattern'
      ];

      for (const type of v040Types) {
        expect(MISMATCH_LABELS[type]).toBeDefined();
        expect(typeof MISMATCH_LABELS[type]).toBe('string');
      }
    });

    test('has labels for all v0.5.0 mismatch types', () => {
      const v050Types: MismatchType[] = [
        'orphaned_file',
        'broken_import',
        'hot_file_modified',
        'stale_manifest',
        'ssot_violation'
      ];

      for (const type of v050Types) {
        expect(MISMATCH_LABELS[type]).toBeDefined();
        expect(typeof MISMATCH_LABELS[type]).toBe('string');
      }
    });

    test('labels are human-readable', () => {
      expect(MISMATCH_LABELS.orphaned_file).toBe('Orphaned File');
      expect(MISMATCH_LABELS.broken_import).toBe('Broken Import');
      expect(MISMATCH_LABELS.ssot_violation).toBe('SSOT Violation');
    });
  });

  describe('Default Configurations', () => {
    test('DEFAULT_CONFIG has all v0.5.0 fields', () => {
      expect(DEFAULT_CONFIG.orphanDetection).toBeDefined();
      expect(DEFAULT_CONFIG.hotFileThreshold).toBeDefined();
      expect(DEFAULT_CONFIG.maxManifestAge).toBeDefined();
      expect(DEFAULT_CONFIG.databaseTracking).toBeDefined();
      expect(DEFAULT_CONFIG.externalApiTracking).toBeDefined();
      expect(DEFAULT_CONFIG.sandbox).toBeDefined();
    });

    test('DEFAULT_ORPHAN_DETECTION has correct structure', () => {
      expect(DEFAULT_ORPHAN_DETECTION.enabled).toBe(true);
      expect(DEFAULT_ORPHAN_DETECTION.treatAsError).toBe(false);
      expect(Array.isArray(DEFAULT_ORPHAN_DETECTION.excludePatterns)).toBe(true);
      expect(DEFAULT_ORPHAN_DETECTION.excludePatterns.length).toBeGreaterThan(0);
    });

    test('DEFAULT_DATABASE_TRACKING has regex patterns', () => {
      expect(DEFAULT_DATABASE_TRACKING.enabled).toBe(false);
      expect(DEFAULT_DATABASE_TRACKING.patterns.rpc).toContain('.rpc');
      expect(DEFAULT_DATABASE_TRACKING.patterns.table).toContain('.from');
      expect(DEFAULT_DATABASE_TRACKING.patterns.invoke).toContain('.invoke');
    });

    test('DEFAULT_SANDBOX has correct defaults', () => {
      expect(DEFAULT_SANDBOX.enabled).toBe(false);
      expect(DEFAULT_SANDBOX.method).toBe('worktree');
      expect(DEFAULT_SANDBOX.autoCleanup).toBe(true);
    });
  });
});
