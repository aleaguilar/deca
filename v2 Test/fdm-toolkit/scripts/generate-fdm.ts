/**
 * File Dependency Matrix (FDM) Generator Script
 * 
 * This script scans the codebase and generates a complete dependency matrix
 * showing imports, RPC calls, table queries, and edge function invocations.
 * 
 * Run: npx tsx scripts/generate-fdm.ts
 * 
 * CONFIGURATION: See docs/fdm-toolkit/CONFIGURATION.md for customization options
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

// ESM compatibility
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// TYPES
// ============================================================================

interface FDMEntry {
  path: string;
  route?: string;
  imports: string[];
  hooks_used: string[];
  components_used: string[];
  rpc_calls: string[];
  table_queries: string[];
  edge_function_calls: string[];
  internal_api_calls: string[];
  called_by_internal: string[];
  imported_by: string[];
  contexts_used: string[];
}

interface FDMOutput {
  generated_at: string;
  session_id: string;
  total_files: number;
  summary: {
    pages: number;
    components: number;
    hooks: number;
    edge_functions: number;
    orphaned_files: number;
    hot_files: number;
  };
  pages: FDMEntry[];
  components: FDMEntry[];
  hooks: FDMEntry[];
  edge_functions: FDMEntry[];
  orphaned: string[];
  hot_files: { path: string; imported_by_count: number }[];
}

// ============================================================================
// CONFIGURATION - Customize these for your project
// ============================================================================

const PROJECT_ROOT = path.resolve(__dirname, '..');
const REGISTRIES_DIR = path.join(PROJECT_ROOT, 'docs', 'registries');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const EDGE_FUNCTIONS_DIR = path.join(PROJECT_ROOT, 'supabase', 'functions');

// Session ID for data provenance tracking
const SESSION_ID = process.env.GITHUB_SESSION_ID || 
  `LOCAL-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

// ============================================================================
// FILE SCANNING
// ============================================================================

function getAllFiles(dir: string, pattern: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  
  const files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    
    if (entry.isDirectory() && !entry.name.startsWith('_') && entry.name !== 'node_modules') {
      files.push(...getAllFiles(fullPath, pattern));
    } else if (entry.isFile() && pattern.test(entry.name)) {
      files.push(fullPath);
    }
  }
  
  return files;
}

// ============================================================================
// EXTRACTION FUNCTIONS
// ============================================================================

function extractImports(content: string): string[] {
  const imports: string[] = [];
  const importPattern = /import\s+(?:type\s+)?(?:(?:\{[^}]+\}|\*\s+as\s+\w+|\w+)(?:\s*,\s*\{[^}]+\})?\s+from\s+)?['"]([^'"]+)['"]/g;
  
  let match;
  while ((match = importPattern.exec(content)) !== null) {
    const importPath = match[1];
    if (importPath.startsWith('@/') || importPath.startsWith('./') || importPath.startsWith('../')) {
      imports.push(importPath);
    }
  }
  
  return [...new Set(imports)];
}

function extractHooksUsed(content: string): string[] {
  const hooks: string[] = [];
  const hookPattern = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"]@\/hooks\/([^'"]+)['"]/g;
  
  let match;
  while ((match = hookPattern.exec(content)) !== null) {
    const hookNames = match[1].split(',').map(h => h.trim().replace(/^type\s+/, '').split(' as ')[0]);
    hooks.push(...hookNames);
  }
  
  return [...new Set(hooks)];
}

function extractComponentsUsed(content: string): string[] {
  const components: string[] = [];
  const componentPattern = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"]@\/components\/([^'"]+)['"]/g;
  
  let match;
  while ((match = componentPattern.exec(content)) !== null) {
    const componentNames = match[1].split(',').map(c => c.trim().replace(/^type\s+/, '').split(' as ')[0]);
    components.push(...componentNames);
  }
  
  return [...new Set(components)];
}

function extractRPCCalls(content: string): string[] {
  const rpcs: string[] = [];
  const rpcPattern = /\.rpc\(['"`]([^'"`]+)['"`]/g;
  
  let match;
  while ((match = rpcPattern.exec(content)) !== null) {
    rpcs.push(match[1]);
  }
  
  return [...new Set(rpcs)];
}

function extractTableQueries(content: string): string[] {
  const tables: string[] = [];
  const tablePattern = /\.from\(['"`]([^'"`]+)['"`]/g;
  
  let match;
  while ((match = tablePattern.exec(content)) !== null) {
    tables.push(match[1]);
  }
  
  return [...new Set(tables)];
}

function extractEdgeFunctionCalls(content: string): string[] {
  const functions: string[] = [];
  const invokePattern = /\.invoke\(['"`]([^'"`]+)['"`]/g;
  
  let match;
  while ((match = invokePattern.exec(content)) !== null) {
    functions.push(match[1]);
  }
  
  return [...new Set(functions)];
}

function extractInternalAPICalls(content: string): string[] {
  const calls: string[] = [];
  
  const pattern1 = /fetch\(`\$\{[^}]+\}\/functions\/v1\/([^`"'\/]+)/g;
  let match;
  while ((match = pattern1.exec(content)) !== null) {
    if (!calls.includes(match[1])) calls.push(match[1]);
  }
  
  const pattern2 = /\.functions\.invoke\(['"]([^'"]+)['"]/g;
  while ((match = pattern2.exec(content)) !== null) {
    if (!calls.includes(match[1])) calls.push(match[1]);
  }
  
  const pattern3 = /\/functions\/v1\/([a-z0-9-]+)/g;
  while ((match = pattern3.exec(content)) !== null) {
    if (!calls.includes(match[1])) calls.push(match[1]);
  }
  
  return calls;
}

function extractContextsUsed(content: string): string[] {
  const contexts: string[] = [];
  const contextPattern = /use(\w+Context)\s*\(/g;
  
  let match;
  while ((match = contextPattern.exec(content)) !== null) {
    contexts.push(match[1]);
  }
  
  return [...new Set(contexts)];
}

// ============================================================================
// FILE PARSING
// ============================================================================

function parseFile(filePath: string): FDMEntry {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(PROJECT_ROOT, filePath);
  
  return {
    path: relativePath,
    imports: extractImports(content),
    hooks_used: extractHooksUsed(content),
    components_used: extractComponentsUsed(content),
    rpc_calls: extractRPCCalls(content),
    table_queries: extractTableQueries(content),
    edge_function_calls: extractEdgeFunctionCalls(content),
    internal_api_calls: extractInternalAPICalls(content),
    called_by_internal: [],
    imported_by: [],
    contexts_used: extractContextsUsed(content),
  };
}

// ============================================================================
// IMPORT RESOLUTION
// ============================================================================

function resolveImportPath(importerPath: string, importPath: string): string {
  if (importPath.startsWith('@/')) {
    return 'src/' + importPath.slice(2);
  }
  
  if (importPath.startsWith('./') || importPath.startsWith('../')) {
    const importerDir = path.dirname(importerPath);
    const resolved = path.normalize(path.join(importerDir, importPath));
    return resolved.replace(/\\/g, '/');
  }
  
  return importPath;
}

function findActualFilePath(basePath: string): string | null {
  const possibleExtensions = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
  
  for (const ext of possibleExtensions) {
    const fullPath = path.join(PROJECT_ROOT, basePath + ext);
    if (fs.existsSync(fullPath)) {
      return basePath + ext;
    }
  }
  
  const directPath = path.join(PROJECT_ROOT, basePath);
  if (fs.existsSync(directPath)) {
    return basePath;
  }
  
  return null;
}

function buildImportedByMap(entries: FDMEntry[]): Map<string, string[]> {
  const importedByMap = new Map<string, string[]>();
  
  for (const entry of entries) {
    for (const imp of entry.imports) {
      const resolvedPath = resolveImportPath(entry.path, imp);
      const actualFilePath = findActualFilePath(resolvedPath);
      
      if (actualFilePath) {
        const existing = importedByMap.get(actualFilePath) || [];
        if (!existing.includes(entry.path)) {
          existing.push(entry.path);
          importedByMap.set(actualFilePath, existing);
        }
      }
    }
  }
  
  return importedByMap;
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

function main(): void {
  console.log('🔍 FDM Generation Starting...\n');
  
  // Ensure output directory exists
  if (!fs.existsSync(REGISTRIES_DIR)) {
    fs.mkdirSync(REGISTRIES_DIR, { recursive: true });
  }
  
  // Collect all files
  console.log('📁 Scanning files...');
  
  const pagesDir = path.join(SRC_DIR, 'pages');
  const componentsDir = path.join(SRC_DIR, 'components');
  const hooksDir = path.join(SRC_DIR, 'hooks');
  const contextsDir = path.join(SRC_DIR, 'contexts');
  const libDir = path.join(SRC_DIR, 'lib');
  
  const entryFiles = [
    path.join(SRC_DIR, 'App.tsx'),
    path.join(SRC_DIR, 'main.tsx'),
  ].filter(f => fs.existsSync(f));
  
  const pageFiles = getAllFiles(pagesDir, /\.(ts|tsx)$/);
  const componentFiles = getAllFiles(componentsDir, /\.(ts|tsx)$/);
  const hookFiles = getAllFiles(hooksDir, /\.(ts|tsx)$/);
  const contextFiles = getAllFiles(contextsDir, /\.(ts|tsx)$/);
  const libFiles = getAllFiles(libDir, /\.(ts|tsx)$/);
  const edgeFunctionDirs = fs.existsSync(EDGE_FUNCTIONS_DIR) 
    ? fs.readdirSync(EDGE_FUNCTIONS_DIR, { withFileTypes: true })
        .filter(d => d.isDirectory() && !d.name.startsWith('_'))
        .map(d => path.join(EDGE_FUNCTIONS_DIR, d.name, 'index.ts'))
        .filter(f => fs.existsSync(f))
    : [];
  
  console.log(`  - Entry files: ${entryFiles.length}`);
  console.log(`  - Pages: ${pageFiles.length}`);
  console.log(`  - Components: ${componentFiles.length}`);
  console.log(`  - Hooks: ${hookFiles.length}`);
  console.log(`  - Contexts: ${contextFiles.length}`);
  console.log(`  - Lib: ${libFiles.length}`);
  console.log(`  - Edge Functions: ${edgeFunctionDirs.length}`);
  console.log('');
  
  // Parse all files
  console.log('🔄 Parsing files...');
  
  const entries: FDMEntry[] = entryFiles.map(parseFile);
  const pages: FDMEntry[] = pageFiles.map(parseFile);
  const components: FDMEntry[] = componentFiles.map(parseFile);
  const hooks: FDMEntry[] = hookFiles.map(parseFile);
  const contexts: FDMEntry[] = contextFiles.map(parseFile);
  const libs: FDMEntry[] = libFiles.map(parseFile);
  const edgeFunctions: FDMEntry[] = edgeFunctionDirs.map(parseFile);
  
  const allEntries = [...entries, ...pages, ...components, ...hooks, ...contexts, ...libs, ...edgeFunctions];
  
  // Build imported_by map
  console.log('🔗 Building import graph...');
  const importedByMap = buildImportedByMap(allEntries);
  
  for (const entry of allEntries) {
    entry.imported_by = importedByMap.get(entry.path) || [];
  }
  
  // Build internal API call map
  console.log('🔗 Building internal API call graph...');
  const internalCallMap = new Map<string, string[]>();
  
  for (const entry of edgeFunctions) {
    const callerName = entry.path.split('/')[2];
    for (const calledFn of entry.internal_api_calls) {
      if (!internalCallMap.has(calledFn)) {
        internalCallMap.set(calledFn, []);
      }
      const callers = internalCallMap.get(calledFn)!;
      if (!callers.includes(callerName)) {
        callers.push(callerName);
      }
    }
  }
  
  for (const entry of edgeFunctions) {
    const fnName = entry.path.split('/')[2];
    entry.called_by_internal = internalCallMap.get(fnName) || [];
  }
  
  // Find orphaned files
  const orphaned = allEntries
    .filter(e => 
      e.imported_by.length === 0 && 
      !e.path.includes('/pages/') &&
      !e.path.startsWith('supabase/functions/')
    )
    .map(e => e.path);
  
  // Find hot files
  const hotFiles = allEntries
    .filter(e => e.imported_by.length >= 5)
    .map(e => ({ path: e.path, imported_by_count: e.imported_by.length }))
    .sort((a, b) => b.imported_by_count - a.imported_by_count);
  
  // Build output
  const output: FDMOutput = {
    generated_at: new Date().toISOString(),
    session_id: SESSION_ID,
    total_files: allEntries.length,
    summary: {
      pages: pages.length,
      components: components.length,
      hooks: hooks.length,
      edge_functions: edgeFunctions.length,
      orphaned_files: orphaned.length,
      hot_files: hotFiles.length,
    },
    pages,
    components,
    hooks,
    edge_functions: edgeFunctions,
    orphaned,
    hot_files: hotFiles,
  };
  
  // Write output
  const outputPath = path.join(REGISTRIES_DIR, 'FILE_DEPENDENCY_MATRIX.json');
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
  
  console.log('');
  console.log('📊 Summary:');
  console.log(`  - Total files analyzed: ${allEntries.length}`);
  console.log(`  - Orphaned files: ${orphaned.length}`);
  console.log(`  - Hot files (5+ imports): ${hotFiles.length}`);
  console.log('');
  console.log('✅ FDM generated: docs/registries/FILE_DEPENDENCY_MATRIX.json');
}

main();
