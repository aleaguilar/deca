/**
 * DECA Configuration Types
 * Configuration structures and defaults
 */

// ============================================================================
// BASIC TYPES
// ============================================================================

export type SecurityLevel = 'legacy' | 'standard' | 'strict';
export type ImportExtractionMethod = 'regex' | 'ast';
export type SandboxMethod = 'worktree' | 'copy';

// ============================================================================
// FRAMEWORK DETECTION
// ============================================================================

export interface FrameworkPattern {
  name: string;
  entryPatterns: string[];
  detectFile?: string;
}

export const FRAMEWORK_PATTERNS: FrameworkPattern[] = [
  {
    name: 'Next.js (App Router)',
    entryPatterns: ['**/app/**/page.{ts,tsx}', '**/app/**/layout.{ts,tsx}', '**/app/**/route.{ts,tsx}'],
    detectFile: 'next.config.js'
  },
  {
    name: 'Next.js (Pages Router)',
    entryPatterns: ['**/pages/**/*.{ts,tsx}', '!**/pages/_*.{ts,tsx}'],
    detectFile: 'next.config.js'
  },
  {
    name: 'Express/Node',
    entryPatterns: ['**/server.{ts,js}', '**/index.{ts,js}', '**/app.{ts,js}'],
    detectFile: undefined
  },
  {
    name: 'Vite',
    entryPatterns: ['**/main.{ts,tsx}', '**/index.html'],
    detectFile: 'vite.config.ts'
  },
  {
    name: 'React Scripts (CRA)',
    entryPatterns: ['**/index.{ts,tsx}', '**/App.{ts,tsx}'],
    detectFile: undefined
  }
];

// ============================================================================
// SUB-CONFIGURATIONS
// ============================================================================

export interface HotFileRiskConfig {
  useChangeFrequency: boolean;
  changeWindowDays: number;
  importerWeight: number;
  changeWeight: number;
}

export interface OwnershipDeclaration {
  owner: string;
  tables?: string[];
  rpc?: string[];
  apis?: string[];
}

export interface OrphanDetectionConfig {
  enabled: boolean;
  excludePatterns: string[];
  treatAsError: boolean;
  entryPoints?: string[];
  detectFrameworks?: boolean;
}

export interface DatabaseTrackingConfig {
  enabled: boolean;
  patterns: {
    rpc: string;
    table: string;
    invoke: string;
  };
}

export interface ExternalApiPattern {
  name: string;
  pattern: string;
}

export interface ExternalApiTrackingConfig {
  enabled: boolean;
  patterns: ExternalApiPattern[];
}

export interface SandboxConfig {
  enabled: boolean;
  method: SandboxMethod;
  autoCleanup: boolean;
}

// ============================================================================
// v0.8.0 CONFIGURATIONS
// ============================================================================

/**
 * Recipe definition for compound command execution
 */
export interface RecipeConfig {
  /** Commands to execute in order */
  commands: string[];
  /** Continue executing remaining commands on failure (default: false) */
  continueOnError?: boolean;
}

/**
 * Taskmaster integration settings
 */
export interface TaskmasterConfig {
  /** Whether Taskmaster integration is enabled */
  enabled: boolean;
  /** Show pending tasks on deca start */
  showOnStart?: boolean;
  /** Auto-tag new tasks with current session ID */
  sessionTagTasks?: boolean;
}

// ============================================================================
// MAIN CONFIG
// ============================================================================

export interface DecaConfig {
  sourceRoots: string[];
  exclude: string[];
  manifestLocation: 'colocated' | 'centralized';
  manifestPath?: string;
  securityLevel?: SecurityLevel;
  importExtraction?: ImportExtractionMethod;
  requireFullCoverage?: boolean;
  // v0.5.0
  orphanDetection?: OrphanDetectionConfig;
  hotFileThreshold?: number;
  maxManifestAge?: number;
  databaseTracking?: DatabaseTrackingConfig;
  externalApiTracking?: ExternalApiTrackingConfig;
  sandbox?: SandboxConfig;
  // v0.5.1
  hotFileRisk?: HotFileRiskConfig;
  ownership?: OwnershipDeclaration[];
  // v0.8.0 - Workflow automation
  /** Check for DECA updates on start (default: true) */
  checkUpdates?: boolean;
  /** Taskmaster integration settings */
  taskmaster?: TaskmasterConfig;
  /** Custom command recipes */
  recipes?: Record<string, RecipeConfig>;
  // v0.9.2 - Librarian (code coordination)
  /** Librarian configuration for parallel agent coordination */
  librarian?: import('./librarian').LibrarianConfig;
}

// ============================================================================
// DEFAULTS
// ============================================================================

export const DEFAULT_ORPHAN_DETECTION: OrphanDetectionConfig = {
  enabled: true,
  excludePatterns: [
    '**/pages/**', '**/app/**', '**/main.ts', '**/main.tsx',
    '**/index.ts', '**/index.tsx', '**/App.tsx', '**/App.ts'
  ],
  treatAsError: false,
  entryPoints: [],
  detectFrameworks: true
};

export const DEFAULT_HOT_FILE_RISK: HotFileRiskConfig = {
  useChangeFrequency: true,
  changeWindowDays: 30,
  importerWeight: 0.4,
  changeWeight: 0.6
};

export const DEFAULT_DATABASE_TRACKING: DatabaseTrackingConfig = {
  enabled: false,
  patterns: {
    rpc: "\\.rpc\\(['\"`]([^'\"`]+)['\"`]",
    table: "\\.from\\(['\"`]([^'\"`]+)['\"`]",
    invoke: "\\.invoke\\(['\"`]([^'\"`]+)['\"`]"
  }
};

export const DEFAULT_EXTERNAL_API_TRACKING: ExternalApiTrackingConfig = {
  enabled: false,
  patterns: [
    { name: 'Stripe', pattern: 'api\\.stripe\\.com' },
    { name: 'OpenAI', pattern: 'api\\.openai\\.com' }
  ]
};

export const DEFAULT_SANDBOX: SandboxConfig = {
  enabled: false,
  method: 'worktree',
  autoCleanup: true
};

export const DEFAULT_TASKMASTER: TaskmasterConfig = {
  enabled: false,
  sessionTagTasks: true
};

/**
 * Built-in recipes for common workflows
 */
export const BUILTIN_RECIPES: Record<string, RecipeConfig> = {
  morning: {
    commands: ['start', 'reconcile', 'audit'],
    continueOnError: false
  },
  evening: {
    commands: ['reconcile --strict', 'end'],
    continueOnError: false
  },
  full: {
    commands: ['reconcile', 'audit --detailed', 'status'],
    continueOnError: true
  },
  ci: {
    commands: ['reconcile --strict', 'audit'],
    continueOnError: false
  }
};

export const DEFAULT_CONFIG: DecaConfig = {
  sourceRoots: ['src'],
  exclude: [
    '**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.spec.tsx',
    '**/__tests__/**', '**/__mocks__/**', '**/*.d.ts',
    '**/*.stories.ts', '**/*.stories.tsx', '**/*.config.ts', '**/*.config.js',
    '**/scripts/**', '**/dist/**', '**/build/**', '**/.next/**', '**/out/**',
    '**/node_modules/**', '**/.*/**', '**/examples/**', '**/templates/**', '**/docs/**'
  ],
  manifestLocation: 'colocated',
  // Prefer AST-based import extraction by default to avoid false positives from
  // comments/template strings (regex can match "import ..." inside snippets).
  importExtraction: 'ast',
  orphanDetection: DEFAULT_ORPHAN_DETECTION,
  hotFileThreshold: 5,
  maxManifestAge: 24,
  databaseTracking: DEFAULT_DATABASE_TRACKING,
  externalApiTracking: DEFAULT_EXTERNAL_API_TRACKING,
  sandbox: DEFAULT_SANDBOX,
  hotFileRisk: DEFAULT_HOT_FILE_RISK,
  ownership: [],
  // v0.8.0 defaults
  checkUpdates: true,
  taskmaster: DEFAULT_TASKMASTER,
  recipes: {}
};

export const AUTO_DETECT_ROOTS = [
  'src', 'app', 'lib', 'pages', 'components', 'features', 'modules', 'packages'
];

// ============================================================================
// VERSION CONSTANTS
// ============================================================================

export const DECA_VERSION = '0.8.0';
export const BASELINE_VERSION_CURRENT = '2.8.0';
export const BASELINE_VERSION_MIN_SUPPORTED = '2.0.0';
export const DEVLOG_VERSION = '1.0.0';

