/**
 * deca impact / workflow - Database impact analysis and workflow discovery
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { colors, log, logError } from '../utils';

export async function runWorkflowCommand(
  workspacePath: string,
  subCommand: string,
  args: string[]
): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  
  // Check if workflow script exists
  if (!fs.existsSync(scriptPath)) {
    log('Workflow script not found at scripts/deca-workflow.ts', colors.yellow);
    log('Install with: cp templates/deca-workflow.ts scripts/', colors.dim);
    return;
  }
  
  try {
    switch (subCommand) {
      case 'discover':
      case 'generate': {
        log('\n🔍 Auto-discovering workflows from code...', colors.cyan);
        const discoverResult = spawnSync('npx', ['ts-node', scriptPath, 'discover'], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (discoverResult.status !== 0) {
          throw new Error('Workflow discovery failed');
        }
        break;
      }
        
      case 'trace': {
        if (!args[0]) {
          logError('Usage: deca workflow trace <file>');
          log('Example: deca workflow trace src/lib/pricing/calculate.ts', colors.dim);
          process.exit(1);
        }
        log(`\n🔗 Tracing upstream from: ${args[0]}`, colors.cyan);
        const traceResult = spawnSync('npx', ['ts-node', scriptPath, 'trace', args[0]], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (traceResult.status !== 0) {
          throw new Error('Trace failed');
        }
        break;
      }
        
      case 'tables': {
        log('\n📊 Listing detected tables...', colors.cyan);
        const tablesResult = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
          cwd: workspacePath, 
          stdio: 'inherit',
          shell: false
        });
        if (tablesResult.status !== 0) {
          throw new Error('Tables listing failed');
        }
        break;
      }
        
      case 'help':
        log('\n📖 DECA Workflow Discovery (v1.0 - AUTO-DISCOVERY)', colors.cyan);
        log('\nCommands:', colors.bright);
        log('  discover           Auto-discover workflows from code (scans for table queries)', colors.reset);
        log('  trace <file>       Trace a file to its entry point (page/api)', colors.reset);
        log('  tables             List all detected tables and their usage', colors.reset);
        log('  field-impact       Analyze impact of a table.column', colors.reset);
        log('\nDetection Methods:', colors.bright);
        log('  • Supabase: .from("table").select("col1, col2")', colors.dim);
        log('  • Prisma:   prisma.table.findMany({ select: { ... } })', colors.dim);
        log('  • SQL:      SELECT col1, col2 FROM table', colors.dim);
        log('  • madge:    Reverse dependency tracing to entry points', colors.dim);
        log('\nExamples:', colors.bright);
        log('  deca workflow discover', colors.dim);
        log('  deca workflow trace src/lib/pricing/calculate.ts', colors.dim);
        log('  deca workflow tables', colors.dim);
        log('  deca field-impact products.price', colors.dim);
        break;
        
      default:
        logError(`Unknown workflow command: ${subCommand}`);
        log('Available: discover, trace, tables, help', colors.dim);
        log('Run "deca workflow help" for details', colors.dim);
        process.exit(1);
    }
  } catch (err: any) {
    logError(`Workflow command failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runFieldImpact(workspacePath: string, fieldSpec: string): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  
  try {
    log(`\n🔍 Analyzing impact of: ${fieldSpec}`, colors.cyan);
    const result = spawnSync('npx', ['ts-node', scriptPath, 'field-impact', fieldSpec], { 
      cwd: workspacePath, 
      stdio: 'inherit',
      shell: false
    });
    if (result.status !== 0) {
      throw new Error('Field impact analysis failed');
    }
  } catch (err: any) {
    logError(`Field impact analysis failed: ${err.message}`);
    process.exit(1);
  }
}

export async function runImpact(workspacePath: string, args: string[]): Promise<void> {
  const scriptPath = path.join(workspacePath, 'scripts', 'deca-workflow.ts');
  
  const reportMode = args.includes('--report');
  const fieldSpec = args.find(a => !a.startsWith('--'));
  
  log('\n╔════════════════════════════════════════════════════════════════╗', colors.cyan);
  log('║           DATABASE FIELD IMPACT ANALYSIS                       ║', colors.cyan);
  log('╚════════════════════════════════════════════════════════════════╝', colors.cyan);
  
  if (reportMode) {
    // Full database impact report
    log('\n📊 Generating full database impact report...', colors.bright);
    
    try {
      // First, get all tables
      const tablesResult = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
        cwd: workspacePath, 
        stdio: 'pipe',
        shell: false,
        encoding: 'utf-8'
      });
      
      if (tablesResult.status !== 0) {
        throw new Error('Could not scan for tables');
      }
      
      // Parse tables from output and run impact on each
      log('\n🔍 Scanning codebase for database queries...', colors.dim);
      
      const result = spawnSync('npx', ['ts-node', scriptPath, 'tables'], { 
        cwd: workspacePath, 
        stdio: 'inherit',
        shell: false
      });
      
      log('\n💡 TIP: Run "deca impact <table.field>" for detailed field analysis', colors.dim);
      log('    Example: deca impact users.email\n', colors.dim);
      
    } catch (err: any) {
      logError(`Impact report failed: ${err.message}`);
      process.exit(1);
    }
    
  } else if (fieldSpec) {
    // Single field or table.* analysis
    const isWildcard = fieldSpec.endsWith('.*');
    
    if (isWildcard) {
      const tableName = fieldSpec.replace('.*', '');
      log(`\n🔍 Analyzing all fields in table: ${tableName}`, colors.bright);
      log('─'.repeat(60), colors.dim);
    } else if (!fieldSpec.includes('.')) {
      logError('Invalid format. Use: deca impact <table.field> or deca impact <table>.*');
      log('Examples:', colors.dim);
      log('  deca impact users.email', colors.dim);
      log('  deca impact products.*', colors.dim);
      log('  deca impact --report', colors.dim);
      process.exit(1);
    }
    
    try {
      const result = spawnSync('npx', ['ts-node', scriptPath, 'field-impact', fieldSpec], { 
        cwd: workspacePath, 
        stdio: 'inherit',
        shell: false
      });
      
      if (result.status !== 0) {
        throw new Error('Field impact analysis failed');
      }
      
      // Show migration advice
      log('\n' + '─'.repeat(60), colors.dim);
      log('💡 MIGRATION ADVICE:', colors.bright);
      log('   If renaming/removing this field:', colors.dim);
      log('   1. Update all READ locations first', colors.dim);
      log('   2. Update all WRITE locations', colors.dim);
      log('   3. Run migration', colors.dim);
      log('   4. Deploy\n', colors.dim);
      
    } catch (err: any) {
      logError(`Field impact analysis failed: ${err.message}`);
      process.exit(1);
    }
    
  } else {
    // No args - show help
    log('\n📖 Usage:', colors.bright);
    log('  deca impact <table.field>   Analyze a specific field', colors.reset);
    log('  deca impact <table>.*       Analyze all fields in a table', colors.reset);
    log('  deca impact --report        Full database impact report', colors.reset);
    log('\n📌 Examples:', colors.bright);
    log('  deca impact users.email', colors.dim);
    log('  deca impact orders.total_amount', colors.dim);
    log('  deca impact products.*', colors.dim);
    log('  deca impact --report\n', colors.dim);
    log('🎯 Use Cases:', colors.bright);
    log('  • Before schema migrations', colors.dim);
    log('  • GDPR/compliance audits', colors.dim);
    log('  • Debugging data corruption', colors.dim);
    log('  • Assessing refactoring risk\n', colors.dim);
  }
}

