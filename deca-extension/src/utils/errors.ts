/**
 * Error Handling Utilities
 * 
 * Provides consistent error handling patterns across DECA.
 * Replaces empty catch blocks with proper logging.
 */

import * as fs from 'fs';

/**
 * Log levels for DECA operations
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Whether debug logging is enabled (set via DECA_DEBUG env var)
 */
export const isDebugEnabled = (): boolean => {
  return process.env.DECA_DEBUG === '1' || process.env.DECA_DEBUG === 'true';
};

/**
 * Log a debug message (only shown if DECA_DEBUG=1)
 */
export function logDebug(message: string, context?: Record<string, unknown>): void {
  if (isDebugEnabled()) {
    const contextStr = context ? ` ${JSON.stringify(context)}` : '';
    console.debug(`[DECA DEBUG] ${message}${contextStr}`);
  }
}

/**
 * Log an info message
 */
export function logInfo(message: string): void {
  console.log(`[DECA] ${message}`);
}

/**
 * Log a warning message
 */
export function logWarn(message: string, context?: Record<string, unknown>): void {
  const contextStr = context ? ` ${JSON.stringify(context)}` : '';
  console.warn(`[DECA WARN] ${message}${contextStr}`);
}

/**
 * Log an error message
 */
export function logError(message: string, error?: Error): void {
  const errorStr = error ? `: ${error.message}` : '';
  console.error(`[DECA ERROR] ${message}${errorStr}`);
  if (isDebugEnabled() && error?.stack) {
    console.error(error.stack);
  }
}

/**
 * Safely parse JSON with fallback
 * Returns the parsed value or the fallback if parsing fails
 */
export function safeJsonParse<T>(json: string, fallback: T, context?: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    logDebug(`Failed to parse JSON${context ? ` for ${context}` : ''}`, {
      error: error instanceof Error ? error.message : String(error),
      jsonPreview: json.slice(0, 100)
    });
    return fallback;
  }
}

/**
 * Safely read and parse a JSON file
 * Returns the parsed value or the fallback if reading/parsing fails
 */
export function safeReadJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) {
      logDebug(`File not found: ${filePath}`);
      return fallback;
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    return safeJsonParse(content, fallback, filePath);
  } catch (error) {
    logDebug(`Failed to read file: ${filePath}`, {
      error: error instanceof Error ? error.message : String(error)
    });
    return fallback;
  }
}

/**
 * Safely execute a function that might throw
 * Returns the result or undefined if it throws
 */
export function safeTry<T>(fn: () => T, context?: string): T | undefined {
  try {
    return fn();
  } catch (error) {
    logDebug(`Operation failed${context ? `: ${context}` : ''}`, {
      error: error instanceof Error ? error.message : String(error)
    });
    return undefined;
  }
}

/**
 * Safely execute an async function that might throw
 */
export async function safeTryAsync<T>(fn: () => Promise<T>, context?: string): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    logDebug(`Async operation failed${context ? `: ${context}` : ''}`, {
      error: error instanceof Error ? error.message : String(error)
    });
    return undefined;
  }
}

/**
 * Custom DECA error with context
 */
export class DecaError extends Error {
  public readonly code: string;
  public readonly context?: Record<string, unknown>;

  constructor(message: string, code: string, context?: Record<string, unknown>) {
    super(message);
    this.name = 'DecaError';
    this.code = code;
    this.context = context;
  }
}

/**
 * Error codes for DECA operations
 */
export const ErrorCodes = {
  // Configuration errors
  CONFIG_NOT_FOUND: 'DECA_CONFIG_NOT_FOUND',
  CONFIG_INVALID: 'DECA_CONFIG_INVALID',
  
  // Baseline errors
  BASELINE_NOT_FOUND: 'DECA_BASELINE_NOT_FOUND',
  BASELINE_TAMPERED: 'DECA_BASELINE_TAMPERED',
  BASELINE_OUTDATED: 'DECA_BASELINE_OUTDATED',
  
  // Session errors
  SESSION_NOT_FOUND: 'DECA_SESSION_NOT_FOUND',
  SESSION_ACTIVE: 'DECA_SESSION_ACTIVE',
  
  // Manifest errors
  MANIFEST_NOT_FOUND: 'DECA_MANIFEST_NOT_FOUND',
  MANIFEST_INVALID: 'DECA_MANIFEST_INVALID',
  
  // Git errors
  GIT_NOT_AVAILABLE: 'DECA_GIT_NOT_AVAILABLE',
  GIT_OPERATION_FAILED: 'DECA_GIT_OPERATION_FAILED',
  
  // Sandbox errors
  SANDBOX_NOT_FOUND: 'DECA_SANDBOX_NOT_FOUND',
  SANDBOX_MERGE_FAILED: 'DECA_SANDBOX_MERGE_FAILED',
  
  // Reconciliation errors
  RECONCILE_FAILED: 'DECA_RECONCILE_FAILED',
  IMPORT_MISMATCH: 'DECA_IMPORT_MISMATCH',
  EXPORT_MISMATCH: 'DECA_EXPORT_MISMATCH',
} as const;

/**
 * Create a DecaError with proper context
 */
export function createError(
  code: keyof typeof ErrorCodes,
  message: string,
  context?: Record<string, unknown>
): DecaError {
  return new DecaError(message, ErrorCodes[code], context);
}

/**
 * Wrap an error with DECA context
 */
export function wrapError(
  error: unknown,
  code: keyof typeof ErrorCodes,
  message: string
): DecaError {
  const originalMessage = error instanceof Error ? error.message : String(error);
  return new DecaError(
    `${message}: ${originalMessage}`,
    ErrorCodes[code],
    { originalError: originalMessage }
  );
}

