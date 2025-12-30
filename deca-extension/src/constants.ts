/**
 * DECA Constants
 * 
 * Centralized configuration values and magic numbers.
 * All numeric literals that have semantic meaning should be defined here.
 * 
 * @module constants
 */

// =============================================================================
// BUFFER SIZES
// =============================================================================

/** Maximum buffer size for exec operations (10MB) */
export const EXEC_MAX_BUFFER = 10 * 1024 * 1024;

/** Maximum buffer size for large operations like madge (50MB) */
export const EXEC_MAX_BUFFER_LARGE = 50 * 1024 * 1024;

// =============================================================================
// TIME CONSTANTS
// =============================================================================

/** Default max age for manifests in hours before warning */
export const DEFAULT_MAX_MANIFEST_AGE_HOURS = 24;

/** Default time window for change analysis in days */
export const DEFAULT_CHANGE_WINDOW_DAYS = 30;

/** Milliseconds per hour (for age calculations) */
export const MS_PER_HOUR = 1000 * 60 * 60;

/** Milliseconds per day */
export const MS_PER_DAY = MS_PER_HOUR * 24;

// =============================================================================
// HOT FILE DETECTION
// =============================================================================

/** Default threshold for hot file detection (files with N+ dependents) */
export const DEFAULT_HOT_FILE_THRESHOLD = 5;

// =============================================================================
// CODE QUALITY LIMITS
// =============================================================================

/**
 * Maximum recommended lines per file
 */
export const MAX_FILE_LINES = {
  /** TypeScript files */
  TYPESCRIPT: 500,
  /** JavaScript files (tends to be more verbose) */
  JAVASCRIPT: 300,
} as const;

/** Maximum recommended lines per function */
export const MAX_FUNCTION_LINES = 50;

/** Maximum recommended imports per file */
export const MAX_IMPORTS_PER_FILE = 15;

/** Maximum recommended nesting depth */
export const MAX_NESTING_DEPTH = 4;

// =============================================================================
// AUDIT LIMITS
// =============================================================================

/** Maximum findings to report per file for nesting issues */
export const MAX_NESTING_FINDINGS_PER_FILE = 5;

/** Maximum findings to report per file for magic numbers */
export const MAX_MAGIC_NUMBER_FINDINGS_PER_FILE = 3;

/** Default max findings per rule */
export const DEFAULT_MAX_FINDINGS_PER_RULE = 10;

// =============================================================================
// MANIFEST GENERATION LIMITS
// =============================================================================

/** Maximum imports to include in auto-generated manifest */
export const MANIFEST_MAX_IMPORTS = 30;

/** Maximum files to include in auto-generated manifest */
export const MANIFEST_MAX_FILES = 15;

/** Maximum files for multi-file manifest scope */
export const MANIFEST_MAX_MULTIFILE = 20;

/** Maximum imports for minimal manifest */
export const MANIFEST_MAX_MINIMAL_IMPORTS = 20;

// =============================================================================
// STRING TRUNCATION LIMITS
// =============================================================================

/** Maximum length for code preview in findings */
export const CODE_PREVIEW_MAX_LENGTH = 100;

/** Maximum length for truncated code snippets */
export const CODE_SNIPPET_MAX_LENGTH = 60;

/** Context window size for pattern matching (before) */
export const PATTERN_CONTEXT_BEFORE = 50;

/** Context window size for pattern matching (after) */
export const PATTERN_CONTEXT_AFTER = 100;

/** Large context window for props matching */
export const PROPS_CONTEXT_BEFORE = 200;

/** Maximum content scan range for function body extraction */
export const FUNCTION_BODY_SCAN_RANGE = 5000;

/** Maximum function body preview length */
export const FUNCTION_BODY_PREVIEW_LENGTH = 500;

// =============================================================================
// SECURITY LIMITS
// =============================================================================

/** Maximum length for ownership patterns (prevents ReDoS) */
export const MAX_OWNERSHIP_PATTERN_LENGTH = 256;

/** Length of truncated HMAC signatures */
export const HMAC_SIGNATURE_LENGTH = 32;

/** Random ID suffix length (substring(2, 8) generates 6 chars) */
export const RANDOM_ID_START = 2;
export const RANDOM_ID_END = 8;

// =============================================================================
// RISK SCORING
// =============================================================================

/**
 * Severity weights for risk score calculation
 */
export const SEVERITY_WEIGHTS = {
  critical: 10,
  warning: 3,
  info: 1,
} as const;

/**
 * Risk score thresholds for categorization
 */
export const RISK_SCORE_THRESHOLDS = {
  /** Score <= 10 is low risk */
  LOW: 10,
  /** Score <= 30 is medium risk */
  MEDIUM: 30,
  /** Score <= 60 is high risk */
  HIGH: 60,
  /** Score > 60 is critical risk */
  CRITICAL: 100,
} as const;

// =============================================================================
// EXIT CODES
// =============================================================================

/**
 * CLI exit codes for different scenarios
 */
export const EXIT_CODES = {
  SUCCESS: 0,
  GENERAL_ERROR: 1,
  RECONCILE_FAILED: 1,
  AUDIT_CRITICAL: 2,
  AUDIT_WARNING: 1,
} as const;

// =============================================================================
// COMMON ALLOWED VALUES
// =============================================================================

/**
 * Numbers that are commonly allowed without being flagged as magic numbers
 */
export const ALLOWED_MAGIC_NUMBERS = new Set([
  '-1', '0', '1', '2', '10', '100', '1000', '24', '60', '1024'
]);

/** Threshold for flagging magic numbers (only flag if > this value) */
export const MAGIC_NUMBER_FLAG_THRESHOLD = 10;

// =============================================================================
// FILE PERMISSIONS
// =============================================================================

/** Unix permission for executable files */
export const EXECUTABLE_PERMISSION = '755';

