/**
 * Session Store - Persists current session context
 * 
 * Stores session info in .deca/session/current.json
 * Used by other commands to reference the active session
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

// ============================================================================
// TYPES
// ============================================================================

export interface SessionContext {
  /** Unique session ID (YYYYMMDD_HHMMSS_XXXX format) */
  sessionId: string;
  /** When the session started */
  startedAt: string;
  /** Whether to tag tasks with session ID */
  sessionTagTasks: boolean;
  /** Optional session description/goal */
  description?: string;
  /** Whether sandbox mode is active */
  sandbox?: boolean;
}

// ============================================================================
// SESSION ID GENERATION
// ============================================================================

/**
 * Generate a unique session ID
 * Format: YYYYMMDD_HHMMSS_XXXX (e.g., 20241230_143052_A7B2)
 */
export function generateSessionId(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  const timestamp = `${year}${month}${day}_${hours}${minutes}${seconds}`;
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  
  return `${timestamp}_${suffix}`;
}

// ============================================================================
// FILE PATHS
// ============================================================================

function getSessionDir(workspacePath: string): string {
  return path.join(workspacePath, '.deca', 'session');
}

function getCurrentSessionPath(workspacePath: string): string {
  return path.join(getSessionDir(workspacePath), 'current.json');
}

function getSessionHistoryPath(workspacePath: string): string {
  return path.join(getSessionDir(workspacePath), 'history.json');
}

// ============================================================================
// SESSION OPERATIONS
// ============================================================================

/**
 * Ensure the session directory exists
 */
function ensureSessionDir(workspacePath: string): void {
  const dir = getSessionDir(workspacePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * Get the current active session, or null if none
 */
export function getCurrentSession(workspacePath: string): SessionContext | null {
  const sessionPath = getCurrentSessionPath(workspacePath);
  
  if (!fs.existsSync(sessionPath)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(sessionPath, 'utf-8');
    return JSON.parse(content) as SessionContext;
  } catch {
    return null;
  }
}

/**
 * Save the current session context
 */
export function saveCurrentSession(workspacePath: string, session: SessionContext): void {
  ensureSessionDir(workspacePath);
  const sessionPath = getCurrentSessionPath(workspacePath);
  fs.writeFileSync(sessionPath, JSON.stringify(session, null, 2));
}

/**
 * Clear the current session (on session end)
 */
export function clearCurrentSession(workspacePath: string): SessionContext | null {
  const current = getCurrentSession(workspacePath);
  const sessionPath = getCurrentSessionPath(workspacePath);
  
  if (fs.existsSync(sessionPath)) {
    fs.unlinkSync(sessionPath);
  }
  
  // Archive to history
  if (current) {
    archiveSession(workspacePath, current);
  }
  
  return current;
}

/**
 * Archive a session to history
 */
function archiveSession(workspacePath: string, session: SessionContext): void {
  ensureSessionDir(workspacePath);
  const historyPath = getSessionHistoryPath(workspacePath);
  
  let history: SessionContext[] = [];
  if (fs.existsSync(historyPath)) {
    try {
      history = JSON.parse(fs.readFileSync(historyPath, 'utf-8'));
    } catch {
      history = [];
    }
  }
  
  // Keep last 50 sessions
  history.unshift(session);
  if (history.length > 50) {
    history = history.slice(0, 50);
  }
  
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
}

/**
 * Get session history
 */
export function getSessionHistory(workspacePath: string, limit: number = 10): SessionContext[] {
  const historyPath = getSessionHistoryPath(workspacePath);
  
  if (!fs.existsSync(historyPath)) {
    return [];
  }
  
  try {
    const history = JSON.parse(fs.readFileSync(historyPath, 'utf-8')) as SessionContext[];
    return history.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Get the last session (for `--since last-session` functionality)
 */
export function getLastSession(workspacePath: string): SessionContext | null {
  const history = getSessionHistory(workspacePath, 1);
  return history[0] || null;
}

