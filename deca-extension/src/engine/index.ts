/**
 * DECA Engine - Main Entry Point
 *
 * This module provides the DecaEngine class as a facade over domain-specific modules.
 * The refactoring preserves the public API while organizing internal logic into
 * 11 focused modules (v0.9.1 full decomposition).
 */

// Re-export the engine and types from the main file for backwards compatibility
export { DecaEngine } from '../DecaEngine';

// Re-export types for convenience
export * from '../types';

// Re-export domain modules for direct usage
export * as ConfigUtils from './config';
export * as ImportUtils from './imports';
export * as LedgerUtils from './ledger';
export * as BaselineUtils from './baseline';
export * as ScannerUtils from './scanner';
export * as ManifestUtils from './manifest';
export * as DetectionUtils from './detection';
export * as SessionUtils from './session';
export * as GeneratorUtils from './generator';
export * as InstallerUtils from './installer';
export * as ReconcilerUtils from './reconciler';
export * as LearningUtils from './learning';
export * as LibrarianUtils from './librarian';

// Re-export tool integration
export { ToolIntegration, checkToolsInstalled } from '../ToolIntegration';

