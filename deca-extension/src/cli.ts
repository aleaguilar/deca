#!/usr/bin/env node

/**
 * DECA CLI Wrapper
 * 
 * Command-line interface for DECA operations in CI/CD environments.
 * 
 * Usage:
 *   node -r ts-node/register src/cli.ts reconcile
 *   node -r ts-node/register src/cli.ts verify
 */

import { DecaEngine } from './DecaEngine';
import * as path from 'path';

const command = process.argv[2];
const workspacePath = process.cwd();

const engine = new DecaEngine();

async function main() {
  try {
    switch (command) {
      case 'reconcile':
        const reconcileResult = await engine.reconcile(workspacePath);
        console.log(JSON.stringify(reconcileResult, null, 2));
        process.exit(reconcileResult.passed ? 0 : 1);
        break;
      
      case 'verify':
        const verifyResult = await engine.verify(workspacePath);
        console.log(JSON.stringify(verifyResult, null, 2));
        process.exit(verifyResult.passed ? 0 : 1);
        break;
      
      default:
        console.error(`Unknown command: ${command}`);
        console.error('Usage: node -r ts-node/register src/cli.ts [reconcile|verify]');
        process.exit(1);
    }
  } catch (error: any) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

main();
