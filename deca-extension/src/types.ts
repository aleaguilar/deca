/**
 * DECA Types and Configuration
 * 
 * This is a facade that re-exports from the modular types/ directory.
 * The actual type definitions are in:
 *   - types/config.ts    - Configuration types and defaults
 *   - types/module.ts    - Module metadata types
 *   - types/manifest.ts  - Manifest structure types
 *   - types/reconcile.ts - Reconciliation types
 *   - types/session.ts   - Session and sandbox types
 *   - types/baseline.ts  - Baseline data types
 *   - types/workflow.ts  - Workflow tracing types
 *   - types/devlog.ts    - Development log types
 * 
 * Import from this file to maintain backwards compatibility:
 *   import { DecaConfig, ModuleInfo } from './types';
 */

export * from './types/index';
