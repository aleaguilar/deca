/**
 * Crypto Utilities
 * 
 * Extracted from DecaEngine for better modularity.
 * Provides hashing and signing utilities.
 */

import * as crypto from 'crypto';
import * as fs from 'fs';

/**
 * Hash content using SHA-256 (truncated to 32 chars)
 */
export function hashContent(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 32);
}

/**
 * Hash a file's content
 */
export function hashFile(filePath: string): string {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return hashContent(content);
  } catch {
    return 'FILE_NOT_FOUND';
  }
}

/**
 * Create HMAC signature
 */
export function createHmacSignature(content: string, key: string): string {
  return crypto.createHmac('sha256', key).update(content).digest('hex').slice(0, 32);
}

/**
 * Generate a random session ID
 */
export function generateSessionId(): string {
  const now = new Date();
  const date = now.toISOString().split('T')[0].replace(/-/g, '');
  const time = now.toTimeString().split(' ')[0].replace(/:/g, '').slice(0, 6);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${date}_${time}_${rand}`;
}

/**
 * Compare two strings in constant time (prevents timing attacks)
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

