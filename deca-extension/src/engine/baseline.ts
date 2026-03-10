/**
 * DECA Engine - Baseline Management Module
 * Baseline signing, integrity validation, version migration, and audit logging
 */

import * as fs from 'fs';
import * as path from 'path';

import {
  BaselineData,
  AuditLogEntry,
  BASELINE_VERSION_CURRENT,
  BASELINE_VERSION_MIN_SUPPORTED
} from '../types';

import * as cryptoUtils from '../utils/crypto';
import * as gitUtils from '../utils/git';

// Re-export constants so consumers can import from this module directly
export { BASELINE_VERSION_CURRENT, BASELINE_VERSION_MIN_SUPPORTED };

// --------------------------------------------------------------------------
// SIGNING
// --------------------------------------------------------------------------

/**
 * Sign baseline with HMAC for tamper detection.
 * Uses git commit hash as part of signing key (ties to repo state).
 */
export function signBaseline(baseline: BaselineData, workspacePath: string): string {
  const gitHash = gitUtils.getGitCommitForSigning(workspacePath);

  const key = `deca-${gitHash}-${baseline.createdAt}`;
  const content = JSON.stringify({
    counts: baseline.counts,
    modules: baseline.modules,
    manifestHashes: baseline.manifestHashes
  });

  return cryptoUtils.createHmacSignature(content, key);
}

// --------------------------------------------------------------------------
// INTEGRITY VALIDATION
// --------------------------------------------------------------------------

/**
 * Validate baseline hasn't been tampered with.
 * Checks stored hash file and HMAC signature.
 */
export function validateBaselineIntegrity(workspacePath: string): { valid: boolean; reason?: string } {
  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
  const hashPath = path.join(workspacePath, '.deca_baseline.sha256');

  if (!fs.existsSync(baselinePath)) {
    return { valid: true }; // No baseline yet
  }

  try {
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));

    // Check stored hash file
    if (fs.existsSync(hashPath)) {
      const storedHash = fs.readFileSync(hashPath, 'utf-8').trim();
      const currentHash = cryptoUtils.hashFile(baselinePath);

      if (storedHash !== currentHash) {
        return {
          valid: false,
          reason: `Baseline file modified outside DECA (expected: ${storedHash.slice(0, 8)}, got: ${currentHash.slice(0, 8)})`
        };
      }
    }

    // Check signature if present (v2.3.0+)
    if (baseline.signature) {
      const expectedSig = signBaseline(baseline, workspacePath);
      if (baseline.signature !== expectedSig) {
        return {
          valid: false,
          reason: 'Baseline signature mismatch - file was tampered with'
        };
      }
    }

    return { valid: true };
  } catch (err: any) {
    return { valid: false, reason: `Baseline validation error: ${err.message}` };
  }
}

// --------------------------------------------------------------------------
// SAVE WITH INTEGRITY
// --------------------------------------------------------------------------

/**
 * Save baseline with integrity protection (signature + hash file).
 */
export function saveBaselineWithIntegrity(workspacePath: string, baseline: BaselineData): void {
  // Add signature
  const signedBaseline: BaselineData = {
    ...baseline,
    signature: signBaseline(baseline, workspacePath)
  };

  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
  const hashPath = path.join(workspacePath, '.deca_baseline.sha256');

  // Write baseline
  fs.writeFileSync(baselinePath, JSON.stringify(signedBaseline, null, 2));

  // Write hash for external validation
  const hash = cryptoUtils.hashFile(baselinePath);
  fs.writeFileSync(hashPath, hash);
}

// --------------------------------------------------------------------------
// AUDIT LOGGING
// --------------------------------------------------------------------------

/**
 * Append entry to audit log for forensics.
 */
export function appendAuditLog(workspacePath: string, entry: AuditLogEntry): void {
  const auditPath = path.join(workspacePath, '.deca_audit.log');
  const line = JSON.stringify(entry) + '\n';
  fs.appendFileSync(auditPath, line);
}

// --------------------------------------------------------------------------
// VERSION MANAGEMENT
// --------------------------------------------------------------------------

/**
 * Compare version strings (simple semantic version comparison).
 * Returns negative if v1 < v2, positive if v1 > v2, zero if equal.
 */
export function compareVersions(v1: string, v2: string): number {
  const parts1 = v1.split('.').map(Number);
  const parts2 = v2.split('.').map(Number);

  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0;
    const p2 = parts2[i] || 0;
    if (p1 < p2) return -1;
    if (p1 > p2) return 1;
  }
  return 0;
}

/**
 * Validate and migrate baseline version if needed.
 */
export function validateBaselineVersion(workspacePath: string): {
  valid: boolean;
  version?: string;
  migrated?: boolean;
  reason?: string;
} {
  const baselinePath = path.join(workspacePath, 'DECA_BASELINE.json');
  if (!fs.existsSync(baselinePath)) {
    return { valid: true }; // No baseline yet
  }

  try {
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
    const version = baseline.version || '1.0.0'; // Assume old if missing

    // Check if version is too old
    if (compareVersions(version, BASELINE_VERSION_MIN_SUPPORTED) < 0) {
      return {
        valid: false,
        version,
        reason: `Baseline version ${version} is too old (minimum: ${BASELINE_VERSION_MIN_SUPPORTED})`
      };
    }

    // Check if migration needed
    if (compareVersions(version, BASELINE_VERSION_CURRENT) < 0) {
      const migrated = migrateBaseline(workspacePath, baseline, version);
      return {
        valid: true,
        version,
        migrated
      };
    }

    return { valid: true, version };
  } catch (err: any) {
    return { valid: false, reason: `Version check error: ${err.message}` };
  }
}

/**
 * Migrate old baseline to current format.
 */
export function migrateBaseline(
  workspacePath: string,
  baseline: any,
  fromVersion: string
): boolean {
  try {
    // Migration from 2.0.0/2.1.0/2.2.0 to 2.3.0+
    if (compareVersions(fromVersion, '2.3.0') < 0) {
      // Add missing fields for 2.3.0
      if (!baseline.manifestCoverage) {
        baseline.manifestCoverage = {};
      }
      if (!baseline.counts.features) {
        baseline.counts.features = 0;
      }
      baseline.version = BASELINE_VERSION_CURRENT;

      // Re-sign with integrity protection
      saveBaselineWithIntegrity(workspacePath, baseline);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
