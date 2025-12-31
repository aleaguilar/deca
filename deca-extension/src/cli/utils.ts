/**
 * CLI Shared Utilities
 * Colors, logging, and common helpers used across all CLI commands
 */

// Terminal colors
export const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

// Logging functions
export function log(message: string, color: string = colors.reset): void {
  console.log(`${color}${message}${colors.reset}`);
}

export function logSuccess(message: string): void {
  log(`✓ ${message}`, colors.green);
}

export function logError(message: string): void {
  log(`✗ ${message}`, colors.red);
}

export function logWarning(message: string): void {
  log(`⚠ ${message}`, colors.yellow);
}

export function logInfo(message: string): void {
  log(`ℹ ${message}`, colors.cyan);
}

// Priority colors for task display
export const priorityColors: Record<string, string> = {
  high: colors.red,
  critical: colors.red,
  medium: colors.yellow,
  low: colors.dim
};

// Severity colors for audit display
export const severityColors: Record<string, string> = {
  critical: colors.red,
  warning: colors.yellow,
  info: colors.cyan,
};

