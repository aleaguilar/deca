/**
 * DECA VS Code Extension
 * 
 * This is a facade that re-exports from the modular extension/ directory.
 * The actual implementation is in:
 *   - extension/index.ts      - activate/deactivate
 *   - extension/sidebar.ts    - sidebar provider
 *   - extension/commands.ts   - command registration
 *   - extension/panels.ts     - HTML templates
 *   - extension/migrations.ts - migration detection
 */

export { activate, deactivate } from './extension/index';
