/**
 * FDM Drift Detector / Validation Script
 * 
 * Validates the FILE_DEPENDENCY_MATRIX.json against the actual filesystem
 * to detect drift between documented and actual codebase state.
 * 
 * Run: npx tsx scripts/validate-fdm.ts [--strict] [--json]
 * 
 * Exit codes:
 *   0 = pass (no issues, or warnings in non-strict mode)
 *   1 = fail (critical issues found)
 *   2 = warnings in strict mode
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// CONFIGURATION
// ============================================================================

const PROJECT_ROOT = path.resolve(__dirname, '..');
const FDM_PATH = path.join(PROJECT_ROOT, 'docs', 'registries', 'FILE_DEPENDENCY_MATRIX.json');

// Directories to scan and validate
const SCAN_DIRS = ['src/pages', 'src/components', 'src/hooks', 'supabase/functions'];

// Valid file extensions
const VALID_EXTENSIONS = ['.ts', '.tsx'];

// Directories to ignore during scan
const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '_shared', '_cron'];

// Files to ignore (system/generated files only, not source code)
// Note: Barrel files (index.ts) and type definitions (*.d.ts) in build output 
// are excluded via IGNORE_DIRS. Source index.ts and types.ts files are validated.
const IGNORE_FILES = ['.DS_Store'];

// Maximum age in hours before warning
const MAX_AGE_HOURS = 24;

// ============================================================================
// TYPES
// ============================================================================

interface FDMFile {
  path: string;
  imports?: string[];
  imported_by?: string[];
}

interface FDMData {
  generated_at: string;
  session_id?: string;
  total_files: number;
  pages?: FDMFile[];
  components?: FDMFile[];
  hooks?: FDMFile[];
  edge_functions?: FDMFile[];
  orphaned?: string[];
}

interface ValidationResult {
  status: 'pass' | 'warn' | 'fail';
  fdmExists: boolean;
  fdmAge: number;
  staleEntries: string[];
  untrackedFiles: string[];
  brokenReferences: { file: string; brokenImport: string }[];
  summary: {
    fdmFiles: number;
    diskFiles: number;
    stale: number;
    untracked: number;
    broken: number;
  };
}

// ============================================================================
// CLI ARGS
// ============================================================================

const args = process.argv.slice(2);
const strictMode = args.includes('--strict');
const jsonOutput = args.includes('--json');
const showHelp = args.includes('--help') || args.includes('-h');

if (showHelp) {
  console.log(`
FDM Validation Script

Usage: npx tsx scripts/validate-fdm.ts [options]

Options:
  --strict    Treat warnings as errors (exit code 2)
  --json      Output results as JSON
  --help, -h  Show this help message

Exit Codes:
  0 = Pass (all good)
  1 = Fail (critical issues)
  2 = Warnings in strict mode
`);
  process.exit(0);
}

// ============================================================================
// FILE SYSTEM TRAVERSAL
// ============================================================================

function getAllFiles(dir: string): string[] {
  const absoluteDir = path.join(PROJECT_ROOT, dir);
  if (!fs.existsSync(absoluteDir)) return [];
  
  const files: string[] = [];
  
  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(PROJECT_ROOT, fullPath);
      
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.includes(entry.name) && !entry.name.startsWith('_')) {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        if (!IGNORE_FILES.includes(entry.name) && VALID_EXTENSIONS.some(ext => entry.name.endsWith(ext))) {
          files.push(relativePath.replace(/\\/g, '/'));
        }
      }
    }
  }
  
  walk(absoluteDir);
  return files;
}

// ============================================================================
// FDM LOADING
// ============================================================================

function loadFDM(): FDMData | null {
  if (!fs.existsSync(FDM_PATH)) {
    return null;
  }
  
  try {
    const content = fs.readFileSync(FDM_PATH, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    console.error('Failed to parse FDM JSON:', e);
    return null;
  }
}

function calculateAge(generatedAt: string): number {
  const generated = new Date(generatedAt);
  const now = new Date();
  return (now.getTime() - generated.getTime()) / (1000 * 60 * 60);
}

// ============================================================================
// VALIDATION
// ============================================================================

function validate(): ValidationResult {
  const result: ValidationResult = {
    status: 'pass',
    fdmExists: false,
    fdmAge: 0,
    staleEntries: [],
    untrackedFiles: [],
    brokenReferences: [],
    summary: {
      fdmFiles: 0,
      diskFiles: 0,
      stale: 0,
      untracked: 0,
      broken: 0,
    },
  };
  
  // Load FDM
  const fdm = loadFDM();
  if (!fdm) {
    result.status = 'fail';
    return result;
  }
  
  result.fdmExists = true;
  result.fdmAge = calculateAge(fdm.generated_at);
  
  // Collect all files from FDM
  const fdmFiles = new Set<string>();
  
  const addFiles = (files?: FDMFile[]) => {
    if (files) {
      files.forEach(f => fdmFiles.add(f.path));
    }
  };
  
  addFiles(fdm.pages);
  addFiles(fdm.components);
  addFiles(fdm.hooks);
  addFiles(fdm.edge_functions);
  
  result.summary.fdmFiles = fdmFiles.size;
  
  // Collect all files from disk
  const diskFiles = new Set<string>();
  for (const dir of SCAN_DIRS) {
    const files = getAllFiles(dir);
    files.forEach(f => diskFiles.add(f));
  }
  
  result.summary.diskFiles = diskFiles.size;
  
  // Find stale entries (in FDM but not on disk)
  for (const fdmFile of fdmFiles) {
    if (!diskFiles.has(fdmFile)) {
      result.staleEntries.push(fdmFile);
    }
  }
  result.summary.stale = result.staleEntries.length;
  
  // Find untracked files (on disk but not in FDM)
  for (const diskFile of diskFiles) {
    if (!fdmFiles.has(diskFile)) {
      result.untrackedFiles.push(diskFile);
    }
  }
  result.summary.untracked = result.untrackedFiles.length;
  
  // Check for broken import references
  const allEntries = [
    ...(fdm.pages || []),
    ...(fdm.components || []),
    ...(fdm.hooks || []),
    ...(fdm.edge_functions || []),
  ];
  
  for (const entry of allEntries) {
    if (entry.imports) {
      for (const imp of entry.imports) {
        // Only check local imports
        if (imp.startsWith('@/') || imp.startsWith('./') || imp.startsWith('../')) {
          // Resolve the import path
          let resolvedPath: string;
          if (imp.startsWith('@/')) {
            resolvedPath = 'src/' + imp.slice(2);
          } else {
            const entryDir = path.dirname(entry.path);
            resolvedPath = path.normalize(path.join(entryDir, imp)).replace(/\\/g, '/');
          }
          
          // Check if target exists (with possible extensions)
          const possiblePaths = [
            resolvedPath,
            resolvedPath + '.ts',
            resolvedPath + '.tsx',
            resolvedPath + '/index.ts',
            resolvedPath + '/index.tsx',
          ];
          
          const exists = possiblePaths.some(p => 
            diskFiles.has(p) || fs.existsSync(path.join(PROJECT_ROOT, p))
          );
          
          if (!exists) {
            result.brokenReferences.push({
              file: entry.path,
              brokenImport: imp,
            });
          }
        }
      }
    }
  }
  result.summary.broken = result.brokenReferences.length;
  
  // Determine status
  if (result.staleEntries.length > 0 || result.brokenReferences.length > 0) {
    result.status = 'fail';
  } else if (result.untrackedFiles.length > 0 || result.fdmAge > MAX_AGE_HOURS) {
    result.status = strictMode ? 'fail' : 'warn';
  }
  
  return result;
}

// ============================================================================
// REPORTING
// ============================================================================

function printResult(result: ValidationResult): void {
  if (jsonOutput) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  
  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('                    FDM VALIDATION REPORT                      ');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');
  
  if (!result.fdmExists) {
    console.log('❌ FAIL: FILE_DEPENDENCY_MATRIX.json not found');
    console.log('');
    console.log('   Run: npx tsx scripts/generate-fdm.ts');
    console.log('');
    return;
  }
  
  // Age warning
  if (result.fdmAge > MAX_AGE_HOURS) {
    console.log(`⚠️  FDM is ${result.fdmAge.toFixed(1)} hours old (threshold: ${MAX_AGE_HOURS}h)`);
    console.log('');
  }
  
  // Summary stats
  console.log('📊 Summary:');
  console.log(`   FDM files:     ${result.summary.fdmFiles}`);
  console.log(`   Disk files:    ${result.summary.diskFiles}`);
  console.log(`   Stale:         ${result.summary.stale}`);
  console.log(`   Untracked:     ${result.summary.untracked}`);
  console.log(`   Broken refs:   ${result.summary.broken}`);
  console.log('');
  
  // Stale entries
  if (result.staleEntries.length > 0) {
    console.log('🗑️  STALE ENTRIES (in FDM but not on disk):');
    result.staleEntries.slice(0, 10).forEach(f => console.log(`   - ${f}`));
    if (result.staleEntries.length > 10) {
      console.log(`   ... and ${result.staleEntries.length - 10} more`);
    }
    console.log('');
  }
  
  // Untracked files
  if (result.untrackedFiles.length > 0) {
    console.log('📁 UNTRACKED FILES (on disk but not in FDM):');
    result.untrackedFiles.slice(0, 10).forEach(f => console.log(`   - ${f}`));
    if (result.untrackedFiles.length > 10) {
      console.log(`   ... and ${result.untrackedFiles.length - 10} more`);
    }
    console.log('');
  }
  
  // Broken references
  if (result.brokenReferences.length > 0) {
    console.log('🔗 BROKEN IMPORT REFERENCES:');
    result.brokenReferences.slice(0, 10).forEach(r => {
      console.log(`   ${r.file}`);
      console.log(`     → ${r.brokenImport}`);
    });
    if (result.brokenReferences.length > 10) {
      console.log(`   ... and ${result.brokenReferences.length - 10} more`);
    }
    console.log('');
  }
  
  // Final status
  console.log('═══════════════════════════════════════════════════════════════');
  switch (result.status) {
    case 'pass':
      console.log('✅ PASS: FDM is in sync with codebase');
      break;
    case 'warn':
      console.log('⚠️  WARN: Minor drift detected (regenerate FDM recommended)');
      break;
    case 'fail':
      console.log('❌ FAIL: FDM has significant drift from codebase');
      break;
  }
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');
}

// ============================================================================
// MAIN
// ============================================================================

const result = validate();
printResult(result);

// Exit with appropriate code
if (result.status === 'fail') {
  process.exit(1);
} else if (result.status === 'warn' && strictMode) {
  process.exit(2);
} else {
  process.exit(0);
}
