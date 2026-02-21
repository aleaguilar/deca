/**
 * DECA Types - Barrel Export
 * 
 * Re-exports all types from domain-specific modules.
 * Import from here to maintain backwards compatibility:
 *   import { DecaConfig, ModuleInfo } from './types';
 */

// Configuration types
export * from './config';

// Module metadata types
export * from './module';

// Manifest types
export * from './manifest';

// Reconciliation and verification types
export * from './reconcile';

// Session and sandbox types
export * from './session';

// Baseline data types
export * from './baseline';

// Workflow tracing types
export * from './workflow';

// Development log types
export * from './devlog';

// Evidence ledger types (v0.9.0)
export * from './ledger';

// Learning system types (v0.9.1)
export * from './learning';

// Librarian types (v0.9.2)
export * from './librarian';
