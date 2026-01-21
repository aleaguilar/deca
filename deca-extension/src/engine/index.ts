/**
 * DECA Engine - Main Entry Point
 * 
 * This module provides the DecaEngine class as a facade over domain-specific modules.
 * The refactoring preserves the public API while organizing internal logic into:
 * - config.ts: Configuration loading and merging
 * - imports.ts: Import resolution and dependency graphs
 * 
 * The DecaEngine class delegates to these modules while maintaining backwards compatibility.
 */

// Re-export the engine and types from the main file for backwards compatibility
// This allows gradual migration while preserving the public API
export { DecaEngine } from '../DecaEngine';

// Re-export types for convenience
export * from '../types';

// Re-export domain modules for direct usage
export * as ConfigUtils from './config';
export * as ImportUtils from './imports';
export * as LedgerUtils from './ledger';

// Re-export tool integration
export { ToolIntegration, checkToolsInstalled } from '../ToolIntegration';

