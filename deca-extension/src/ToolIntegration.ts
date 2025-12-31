/**
 * DECA Tool Integration Layer
 * 
 * This is a facade that re-exports from the modular tools/ directory.
 * The actual implementation is in:
 *   - tools/index.ts      - ToolIntegration class
 *   - tools/runner.ts     - tool detection and installation
 *   - tools/depcruiser.ts - dependency-cruiser integration
 *   - tools/madge.ts      - madge integration
 *   - tools/knip.ts       - knip integration
 *   - tools/ts-prune.ts   - ts-prune integration
 *   - tools/ts-visitor.ts - TypeScript AST visitor
 */

export { 
  ToolIntegration, 
  checkToolsInstalled, 
  installMissingTools,
  extractExportsWithTS
} from './tools';

export type {
  DepCruiserOutput,
  DepCruiserModule,
  KnipOutput,
  KnipIssue,
  TsPruneOutput,
  MadgeOutput,
  AnalysisResult
} from './tools';
