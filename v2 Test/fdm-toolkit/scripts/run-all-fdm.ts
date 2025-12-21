/**
 * FDM Master Runner Script
 * 
 * Orchestrates execution of all FDM generator scripts in the correct order.
 * Provides timing, progress, and summary reporting.
 * 
 * Run: npx tsx scripts/run-all-fdm.ts [--skip-db] [--verbose]
 * 
 * Options:
 *   --skip-db   Skip database-dependent scripts (useful for CI without DB access)
 *   --verbose   Show full script output instead of progress dots
 *   --help      Show help message
 */

import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// CONFIGURATION
// ============================================================================

interface ScriptConfig {
  name: string;
  file: string;
  description: string;
  requiresDB: boolean;
  optional?: boolean;
}

const SCRIPTS: ScriptConfig[] = [
  {
    name: 'FDM Generator',
    file: 'generate-fdm.ts',
    description: 'Scans codebase for imports, RPCs, tables, edge function calls',
    requiresDB: false,
  },
  {
    name: 'API Tree Generator',
    file: 'generate-api-tree.ts',
    description: 'Maps external API usage across edge functions',
    requiresDB: false,
  },
  {
    name: 'Registry Generator',
    file: 'generate-registries.ts',
    description: 'Creates ROUTES, HOOKS, EDGE_FUNCTIONS registries',
    requiresDB: true,
  },
  {
    name: 'Orphan Analyzer',
    file: 'generate-orphan-analysis.ts',
    description: 'Cross-references FDM with database to find orphaned items',
    requiresDB: false,
  },
  {
    name: 'FDM Markdown',
    file: 'generate-fdm-markdown.ts',
    description: 'Generates human-readable FILE_DEPENDENCY_MATRIX.md',
    requiresDB: false,
    optional: true,
  },
  {
    name: 'API Tree Markdown',
    file: 'generate-api-tree-markdown.ts',
    description: 'Generates human-readable API_TREE.md',
    requiresDB: false,
    optional: true,
  },
];

const SESSION_ID = process.env.GITHUB_SESSION_ID || 
  `LOCAL-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

// ============================================================================
// CLI ARGS
// ============================================================================

const args = process.argv.slice(2);
const skipDB = args.includes('--skip-db');
const verbose = args.includes('--verbose');
const showHelp = args.includes('--help') || args.includes('-h');

function printHelp() {
  console.log(`
FDM Master Runner

Usage: npx tsx scripts/run-all-fdm.ts [options]

Options:
  --skip-db   Skip scripts that require database connection
  --verbose   Show full output from each script
  --help, -h  Show this help message

Scripts executed (in order):
${SCRIPTS.map((s, i) => `  ${i + 1}. ${s.name}${s.requiresDB ? ' [DB]' : ''}${s.optional ? ' [Optional]' : ''}`).join('\n')}
`);
}

function printHeader() {
  const now = new Date();
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║              FDM GENERATION SUITE                             ║');
  console.log('╠═══════════════════════════════════════════════════════════════╣');
  console.log(`║  Session:  ${SESSION_ID.padEnd(50)}║`);
  console.log(`║  Started:  ${now.toISOString().padEnd(50)}║`);
  if (skipDB) {
    console.log('║  Mode:     --skip-db (database scripts disabled)              ║');
  }
  console.log('╚═══════════════════════════════════════════════════════════════╝');
  console.log('');
}

// ============================================================================
// SCRIPT EXECUTION
// ============================================================================

interface ScriptResult {
  name: string;
  success: boolean;
  duration: number;
  output?: string;
  error?: string;
}

async function runScript(config: ScriptConfig, index: number, total: number): Promise<ScriptResult> {
  const scriptPath = path.join(__dirname, config.file);
  const startTime = Date.now();
  
  if (!fs.existsSync(scriptPath)) {
    return {
      name: config.name,
      success: false,
      duration: 0,
      error: `Script not found: ${config.file}`,
    };
  }
  
  const prefix = `[${index + 1}/${total}]`;
  process.stdout.write(`${prefix} ${config.name}... `);
  
  return new Promise((resolve) => {
    const child = spawn('npx', ['tsx', scriptPath], {
      cwd: path.resolve(__dirname, '..'),
      shell: true,
      env: {
        ...process.env,
        GITHUB_SESSION_ID: SESSION_ID,
      },
    });
    
    let stdout = '';
    let stderr = '';
    
    child.stdout.on('data', (data) => {
      stdout += data.toString();
      if (verbose) {
        process.stdout.write(data);
      } else {
        process.stdout.write('.');
      }
    });
    
    child.stderr.on('data', (data) => {
      stderr += data.toString();
      if (verbose) {
        process.stderr.write(data);
      }
    });
    
    child.on('close', (code) => {
      const duration = Date.now() - startTime;
      const success = code === 0;
      
      if (!verbose) {
        process.stdout.write(success ? ' ✓' : ' ✗');
      }
      console.log(` (${(duration / 1000).toFixed(2)}s)`);
      
      resolve({
        name: config.name,
        success,
        duration,
        output: stdout,
        error: success ? undefined : stderr || `Exit code: ${code}`,
      });
    });
    
    child.on('error', (err) => {
      const duration = Date.now() - startTime;
      console.log(' ✗ (error)');
      resolve({
        name: config.name,
        success: false,
        duration,
        error: err.message,
      });
    });
  });
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  if (showHelp) {
    printHelp();
    process.exit(0);
  }
  
  printHeader();
  
  // Filter scripts based on --skip-db flag
  const scriptsToRun = SCRIPTS.filter(s => !skipDB || !s.requiresDB);
  
  console.log(`Running ${scriptsToRun.length} scripts...\n`);
  
  const results: ScriptResult[] = [];
  
  for (let i = 0; i < scriptsToRun.length; i++) {
    const config = scriptsToRun[i];
    const result = await runScript(config, i, scriptsToRun.length);
    results.push(result);
    
    // Stop on non-optional failure
    if (!result.success && !config.optional) {
      console.log(`\n❌ Critical script failed: ${config.name}`);
      if (result.error) {
        console.log(`   Error: ${result.error}`);
      }
      break;
    }
  }
  
  // Print summary
  console.log('\n');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('                        SUMMARY                                ');
  console.log('═══════════════════════════════════════════════════════════════');
  
  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  const totalTime = results.reduce((sum, r) => sum + r.duration, 0);
  
  console.log(`  Total scripts: ${results.length}`);
  console.log(`  Successful:    ${successful}`);
  console.log(`  Failed:        ${failed}`);
  console.log(`  Total time:    ${(totalTime / 1000).toFixed(2)}s`);
  console.log('');
  
  // Show failed scripts
  if (failed > 0) {
    console.log('Failed scripts:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`  ❌ ${r.name}: ${r.error || 'Unknown error'}`);
    });
    console.log('');
  }
  
  // Try to read generated stats
  const fdmPath = path.join(__dirname, '..', 'docs', 'registries', 'FILE_DEPENDENCY_MATRIX.json');
  if (fs.existsSync(fdmPath)) {
    try {
      const fdm = JSON.parse(fs.readFileSync(fdmPath, 'utf-8'));
      console.log('Generated FDM Summary:');
      console.log(`  Pages:          ${fdm.summary?.pages || 0}`);
      console.log(`  Components:     ${fdm.summary?.components || 0}`);
      console.log(`  Hooks:          ${fdm.summary?.hooks || 0}`);
      console.log(`  Edge Functions: ${fdm.summary?.edge_functions || 0}`);
      console.log(`  Orphaned:       ${fdm.summary?.orphaned_files || 0}`);
      console.log(`  Hot Files:      ${fdm.summary?.hot_files || 0}`);
      console.log('');
    } catch {
      // Ignore parse errors
    }
  }
  
  console.log('═══════════════════════════════════════════════════════════════');
  
  // Exit with appropriate code
  const criticalFailure = results.some((r, i) => !r.success && !scriptsToRun[i].optional);
  process.exit(criticalFailure ? 1 : 0);
}

main();
