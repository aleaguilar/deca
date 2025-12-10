/**
 * Codebase Auditor
 * 
 * Deterministic codebase analysis and manifest generation for AI agents.
 */

// Core analyzer
export { 
  CodebaseAnalyzer,
  type PageManifest,
  type DependencyEntry,
  type AnalysisIssue,
  type AnalyzerConfig
} from './analyzer';

// Manifest generator
export {
  ManifestGenerator,
  type ManifestGeneratorConfig,
  type MasterIndex,
  type PageSummary
} from './manifest-generator';

// CI validator
export {
  ManifestValidator,
  type ValidationResult,
  type ValidationError,
  type ValidationWarning,
  type ValidationSummary
} from './validator';

// AI context extractor
export {
  AIContextExtractor,
  type AIContext,
  type AIContextFile,
  type DatabaseTableSchema,
  type EdgeFunctionContext,
  type ExtractorConfig
} from './ai-context';
