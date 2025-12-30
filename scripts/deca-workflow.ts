#!/usr/bin/env npx ts-node

/**
 * DECA Workflow & Data Lineage Generator (v1.0.0) - TRUE AUTO-DISCOVERY
 * 
 * Deterministic, script-based workflow tracing that DISCOVERS workflows from code:
 * 
 * DISCOVERY FLOW (Bottom-Up):
 *   Tables → Files that query them → Files that import those → Entry points
 * 
 * DISPLAY FLOW (Top-Down):
 *   User sees: Trigger → Step 1 → Step 2 → ... → Result
 * 
 * Detection Methods:
 *   - Supabase: .from('table').select('col1, col2')
 *   - Prisma: prisma.table.findMany({ select: { col1: true } })
 *   - SQL: SELECT col1, col2 FROM table
 *   - Madge: What files import this file (reverse dependency)
 * 
 * Usage:
 *   deca workflow discover            # Auto-discover all workflows
 *   deca workflow discover --from products  # Start from a specific table
 *   deca workflow trace <file>        # Trace upstream from a file
 *   deca workflow field-impact <table.column>  # Impact analysis
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

// Safe JSON parse helper to prevent crashes on malformed output
function safeJsonParse<T>(json: string, fallback: T, context: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.warn(`[WARN] Failed to parse JSON from ${context}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

// ============================================================================
// TYPES
// ============================================================================

interface FieldReference {
  table: string;
  columns: string[];
}

interface ReturnShape {
  type: string;
  fields: Record<string, string>;
}

interface DiscoveredFunction {
  name: string;
  file: string;
  line: number;
  reads: FieldReference[];
  writes: FieldReference[];
  returns?: ReturnShape;
  calls: string[];
  calledBy: string[];
  exports: string[];
}

interface DiscoveredWorkflow {
  id: string;
  name: string;
  entryPoint: {
    type: 'page' | 'api' | 'webhook' | 'job' | 'unknown';
    file: string;
    route?: string;
  };
  steps: WorkflowStep[];
  tables: {
    read: string[];
    written: string[];
  };
}

interface WorkflowStep {
  order: number;
  function: string;
  label: string;
  file: string;
  line?: number;
  isCritical?: boolean;
  receives?: string[];
  reads: FieldReference[];
  returns: ReturnShape;
  writes: FieldReference[];
  calls: string[];
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG = {
  sourceRoots: ['src', 'app', 'pages', 'lib', 'services'],
  extensions: ['.ts', '.tsx', '.js', '.jsx'],
  ignorePatterns: ['node_modules', '.next', 'dist', '__tests__', '.test.', '.spec.'],
  entryPatterns: {
    page: ['/pages/', '/app/', 'Page.tsx', 'page.tsx'],
    api: ['/api/', '/routes/', '.route.ts', '.controller.ts'],
    webhook: ['webhook', 'hook.ts'],
    job: ['job.ts', 'cron.ts', 'worker.ts']
  }
};

// ============================================================================
// FILE SYSTEM UTILITIES
// ============================================================================

function findSourceFiles(workspacePath: string): string[] {
  const files: string[] = [];
  
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    
    for (const ignore of CONFIG.ignorePatterns) {
      if (dir.includes(ignore)) return;
    }
    
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (CONFIG.extensions.some(ext => entry.name.endsWith(ext))) {
        const shouldIgnore = CONFIG.ignorePatterns.some(p => fullPath.includes(p));
        if (!shouldIgnore) {
          files.push(fullPath);
        }
      }
    }
  }
  
  for (const root of CONFIG.sourceRoots) {
    walk(path.join(workspacePath, root));
  }
  
  // Also check root-level files
  const rootFiles = fs.readdirSync(workspacePath, { withFileTypes: true });
  for (const entry of rootFiles) {
    if (entry.isFile() && CONFIG.extensions.some(ext => entry.name.endsWith(ext))) {
      files.push(path.join(workspacePath, entry.name));
    }
  }
  
  return files;
}

// ============================================================================
// TABLE QUERY DETECTION (The Core Discovery Logic)
// ============================================================================

interface TableQuery {
  table: string;
  columns: string[];
  operation: 'read' | 'write';
  file: string;
  line: number;
  functionName: string;
}

function detectTableQueries(filePath: string, workspacePath: string): TableQuery[] {
  const queries: TableQuery[] = [];
  
  if (!fs.existsSync(filePath)) return queries;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const relativePath = path.relative(workspacePath, filePath);
  
  // Skip comments
  const isCommentLine = (line: string) => {
    const trimmed = line.trim();
    return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
  };
  
  // Track current function context
  let currentFunction = 'module';
  
  // Track multi-line .from() calls
  let pendingFrom: { table: string; line: number } | null = null;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;
    
    // Skip comment lines
    if (isCommentLine(line)) continue;
    
    // Track function context (simple heuristic)
    const functionMatch = line.match(/(?:function|const|let|var)\s+(\w+)\s*(?:=\s*)?(?:async\s*)?\(/);
    const arrowMatch = line.match(/(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*(?:=>|:)/);
    const methodMatch = line.match(/^\s*(?:async\s+)?(\w+)\s*\([^)]*\)\s*[{:]/);
    
    if (functionMatch) currentFunction = functionMatch[1];
    else if (arrowMatch) currentFunction = arrowMatch[1];
    else if (methodMatch && !['if', 'for', 'while', 'switch', 'catch'].includes(methodMatch[1])) {
      currentFunction = methodMatch[1];
    }
    
    // ═══════════════════════════════════════════════════════════════════════
    // SUPABASE PATTERNS
    // ═══════════════════════════════════════════════════════════════════════
    
    // .from('table').select('col1, col2') on same line
    const supabaseSelectMatch = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.select\s*\(\s*['"`]([^'"`]+)['"`]/);
    if (supabaseSelectMatch) {
      const [, table, columnsStr] = supabaseSelectMatch;
      const columns = columnsStr.split(',').map(c => c.trim().split(':')[0].trim()).filter(Boolean);
      queries.push({
        table,
        columns: columns.length > 0 ? columns : ['*'],
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
      pendingFrom = null;
      continue;
    }
    
    // .from('table').insert/upsert/update/delete on same line
    const supabaseWriteSameLine = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.(insert|upsert|update|delete)\s*\(/);
    if (supabaseWriteSameLine) {
      const [, table] = supabaseWriteSameLine;
      const writeColumns = extractWriteColumns(lines, i);
      queries.push({
        table,
        columns: writeColumns.length > 0 ? writeColumns : ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
      pendingFrom = null;
      continue;
    }
    
    // .from('table') alone (start of multi-line query)
    const supabaseFromOnly = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\)/);
    if (supabaseFromOnly) {
      pendingFrom = { table: supabaseFromOnly[1], line: lineNum };
      continue;
    }
    
    // Check for chained operations if we have a pending .from()
    if (pendingFrom) {
      // .select() on its own line
      const selectChain = line.match(/\.select\s*\(\s*['"`]([^'"`]+)['"`]/);
      if (selectChain) {
        const columns = selectChain[1].split(',').map(c => c.trim().split(':')[0].trim()).filter(Boolean);
        queries.push({
          table: pendingFrom.table,
          columns: columns.length > 0 ? columns : ['*'],
          operation: 'read',
          file: relativePath,
          line: pendingFrom.line,
          functionName: currentFunction
        });
        pendingFrom = null;
        continue;
      }
      
      // .insert/upsert/update/delete on its own line
      const writeChain = line.match(/\.(insert|upsert|update|delete)\s*\(/);
      if (writeChain) {
        const writeColumns = extractWriteColumns(lines, i);
        queries.push({
          table: pendingFrom.table,
          columns: writeColumns.length > 0 ? writeColumns : ['*'],
          operation: 'write',
          file: relativePath,
          line: pendingFrom.line,
          functionName: currentFunction
        });
        pendingFrom = null;
        continue;
      }
      
      // Reset pending if we hit something that's clearly not a chain
      if (line.trim() && !line.match(/^\s*\./)) {
        // Single .from() without operations = read all
        queries.push({
          table: pendingFrom.table,
          columns: ['*'],
          operation: 'read',
          file: relativePath,
          line: pendingFrom.line,
          functionName: currentFunction
        });
        pendingFrom = null;
      }
    }
    
    // ═══════════════════════════════════════════════════════════════════════
    // PRISMA PATTERNS
    // ═══════════════════════════════════════════════════════════════════════
    
    // prisma.table.findMany/findUnique/findFirst
    const prismaReadMatch = line.match(/prisma\.(\w+)\.(findMany|findUnique|findFirst|count|aggregate)/);
    if (prismaReadMatch) {
      const [, table] = prismaReadMatch;
      const columns = extractPrismaSelect(lines, i);
      queries.push({
        table,
        columns: columns.length > 0 ? columns : ['*'],
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // prisma.table.create/update/upsert/delete
    const prismaWriteMatch = line.match(/prisma\.(\w+)\.(create|update|upsert|delete|deleteMany|updateMany)/);
    if (prismaWriteMatch) {
      const [, table] = prismaWriteMatch;
      const columns = extractPrismaData(lines, i);
      queries.push({
        table,
        columns: columns.length > 0 ? columns : ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // ═══════════════════════════════════════════════════════════════════════
    // RAW SQL PATTERNS
    // ═══════════════════════════════════════════════════════════════════════
    
    // SELECT ... FROM table
    const sqlSelectMatch = line.match(/SELECT\s+(.+?)\s+FROM\s+['"`]?(\w+)['"`]?/i);
    if (sqlSelectMatch) {
      const [, columnsStr, table] = sqlSelectMatch;
      const columns = columnsStr === '*' ? ['*'] : 
        columnsStr.split(',').map(c => c.trim().split(/\s+as\s+/i)[0].trim());
      queries.push({
        table,
        columns,
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // INSERT INTO table
    const sqlInsertMatch = line.match(/INSERT\s+INTO\s+['"`]?(\w+)['"`]?\s*\(([^)]+)\)/i);
    if (sqlInsertMatch) {
      const [, table, columnsStr] = sqlInsertMatch;
      const columns = columnsStr.split(',').map(c => c.trim().replace(/['"`]/g, ''));
      queries.push({
        table,
        columns,
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // UPDATE table SET
    const sqlUpdateMatch = line.match(/UPDATE\s+['"`]?(\w+)['"`]?\s+SET/i);
    if (sqlUpdateMatch) {
      const [, table] = sqlUpdateMatch;
      queries.push({
        table,
        columns: ['*'],  // Would need more parsing for specific columns
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
  }
  
  return queries;
}

function extractWriteColumns(lines: string[], startLine: number): string[] {
  const columns: string[] = [];
  let searchWindow = '';
  
  // Look at next few lines for the data object
  for (let i = startLine; i < Math.min(startLine + 10, lines.length); i++) {
    searchWindow += lines[i];
  }
  
  // Match object keys: { key1: value, key2: value }
  const objectMatch = searchWindow.match(/\{([^}]+)\}/);
  if (objectMatch) {
    const keys = objectMatch[1].match(/(\w+)\s*:/g);
    if (keys) {
      columns.push(...keys.map(k => k.replace(':', '').trim()));
    }
  }
  
  return columns;
}

function extractPrismaSelect(lines: string[], startLine: number): string[] {
  const columns: string[] = [];
  let searchWindow = '';
  
  for (let i = startLine; i < Math.min(startLine + 15, lines.length); i++) {
    searchWindow += lines[i] + '\n';
  }
  
  // Match select: { field1: true, field2: true }
  const selectMatch = searchWindow.match(/select\s*:\s*\{([^}]+)\}/);
  if (selectMatch) {
    const fields = selectMatch[1].match(/(\w+)\s*:/g);
    if (fields) {
      columns.push(...fields.map(f => f.replace(':', '').trim()));
    }
  }
  
  return columns;
}

function extractPrismaData(lines: string[], startLine: number): string[] {
  const columns: string[] = [];
  let searchWindow = '';
  
  for (let i = startLine; i < Math.min(startLine + 15, lines.length); i++) {
    searchWindow += lines[i] + '\n';
  }
  
  // Match data: { field1: value, field2: value }
  const dataMatch = searchWindow.match(/data\s*:\s*\{([^}]+)\}/);
  if (dataMatch) {
    const fields = dataMatch[1].match(/(\w+)\s*:/g);
    if (fields) {
      columns.push(...fields.map(f => f.replace(':', '').trim()));
    }
  }
  
  return columns;
}

// ============================================================================
// FUNCTION EXTRACTION (For Call Graph)
// ============================================================================

interface ExtractedFunction {
  name: string;
  line: number;
  isExported: boolean;
  isAsync: boolean;
}

function extractFunctions(filePath: string): ExtractedFunction[] {
  const functions: ExtractedFunction[] = [];
  
  if (!fs.existsSync(filePath)) return functions;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // export function name()
    const exportFuncMatch = line.match(/^export\s+(?:async\s+)?function\s+(\w+)/);
    if (exportFuncMatch) {
      functions.push({
        name: exportFuncMatch[1],
        line: i + 1,
        isExported: true,
        isAsync: line.includes('async')
      });
      continue;
    }
    
    // export const name = () =>
    const exportConstMatch = line.match(/^export\s+const\s+(\w+)\s*=\s*(?:async\s*)?\(/);
    if (exportConstMatch) {
      functions.push({
        name: exportConstMatch[1],
        line: i + 1,
        isExported: true,
        isAsync: line.includes('async')
      });
      continue;
    }
    
    // function name() (non-exported)
    const funcMatch = line.match(/^(?:async\s+)?function\s+(\w+)/);
    if (funcMatch) {
      functions.push({
        name: funcMatch[1],
        line: i + 1,
        isExported: false,
        isAsync: line.includes('async')
      });
      continue;
    }
    
    // const name = () => (non-exported)
    const constMatch = line.match(/^const\s+(\w+)\s*=\s*(?:async\s*)?\(/);
    if (constMatch) {
      functions.push({
        name: constMatch[1],
        line: i + 1,
        isExported: false,
        isAsync: line.includes('async')
      });
    }
  }
  
  return functions;
}

// ============================================================================
// MADGE INTEGRATION (Reverse Dependency Discovery)
// ============================================================================

function runMadge(workspacePath: string): { graph: Record<string, string[]>, available: boolean } {
  try {
    // Try scanning current directory (.) to get all source files
    const result = execSync(
      `npx madge --json .`,
      { cwd: workspacePath, stdio: 'pipe', timeout: 60000 }
    );
    return { graph: safeJsonParse<Record<string, string[]>>(result.toString(), {}, 'madge'), available: true };
  } catch (e) {
    // Fallback: try each source root
    for (const root of CONFIG.sourceRoots) {
      if (fs.existsSync(path.join(workspacePath, root))) {
        try {
          const result = execSync(
            `npx madge --json ${root}`,
            { cwd: workspacePath, stdio: 'pipe', timeout: 60000 }
          );
          return { graph: safeJsonParse<Record<string, string[]>>(result.toString(), {}, 'madge fallback'), available: true };
        } catch {
          continue;
        }
      }
    }
    console.warn('   ⚠️  madge not available or failed, using fallback import detection');
    return { graph: {}, available: false };
  }
}

function runMadgeDepends(filePath: string, workspacePath: string): string[] {
  try {
    let sourceRoot = 'src';
    for (const root of CONFIG.sourceRoots) {
      if (fs.existsSync(path.join(workspacePath, root))) {
        sourceRoot = root;
        break;
      }
    }
    
    const relativePath = path.relative(workspacePath, filePath);
    const result = execSync(
      `npx madge --depends "${relativePath}" --json ${sourceRoot}`,
      { cwd: workspacePath, stdio: 'pipe', timeout: 30000 }
    );
    return safeJsonParse<string[]>(result.toString(), [], 'madge depends');
  } catch {
    return [];
  }
}

// Fallback: Parse imports manually
function parseImports(filePath: string, workspacePath: string): string[] {
  const imports: string[] = [];
  
  if (!fs.existsSync(filePath)) return imports;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  
  for (const line of lines) {
    // import ... from './path'
    const importMatch = line.match(/import\s+.*\s+from\s+['"`]([^'"`]+)['"`]/);
    if (importMatch) {
      const importPath = importMatch[1];
      // Resolve relative imports
      if (importPath.startsWith('.')) {
        const dir = path.dirname(filePath);
        let resolved = path.resolve(dir, importPath);
        // Try with extensions
        for (const ext of CONFIG.extensions) {
          if (fs.existsSync(resolved + ext)) {
            imports.push(path.relative(workspacePath, resolved + ext));
            break;
          }
          if (fs.existsSync(path.join(resolved, 'index' + ext))) {
            imports.push(path.relative(workspacePath, path.join(resolved, 'index' + ext)));
            break;
          }
        }
      }
    }
    
    // require('./path')
    const requireMatch = line.match(/require\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/);
    if (requireMatch && requireMatch[1].startsWith('.')) {
      const dir = path.dirname(filePath);
      let resolved = path.resolve(dir, requireMatch[1]);
      for (const ext of CONFIG.extensions) {
        if (fs.existsSync(resolved + ext)) {
          imports.push(path.relative(workspacePath, resolved + ext));
          break;
        }
      }
    }
  }
  
  return imports;
}

// Build reverse dependency map (what imports each file)
function buildReverseDependencyMap(
  workspacePath: string,
  madgeGraph: Record<string, string[]>
): Map<string, string[]> {
  const reverseMap = new Map<string, string[]>();
  
  // From madge graph
  for (const [file, deps] of Object.entries(madgeGraph)) {
    for (const dep of deps) {
      // Normalize the dependency path
      const normalizedDep = dep.replace(/\\/g, '/');
      const existing = reverseMap.get(normalizedDep) || [];
      if (!existing.includes(file)) {
        existing.push(file);
      }
      reverseMap.set(normalizedDep, existing);
    }
  }
  
  // If madge didn't provide much, build from import parsing
  if (reverseMap.size < 5) {
    console.log('   Building import graph from source files...');
    const sourceFiles = findSourceFiles(workspacePath);
    
    for (const file of sourceFiles) {
      const relativePath = path.relative(workspacePath, file);
      const imports = parseImports(file, workspacePath);
      
      for (const imp of imports) {
        const normalizedImp = imp.replace(/\\/g, '/');
        const existing = reverseMap.get(normalizedImp) || [];
        if (!existing.includes(relativePath)) {
          existing.push(relativePath);
        }
        reverseMap.set(normalizedImp, existing);
      }
    }
  }
  
  return reverseMap;
}

// ============================================================================
// ENTRY POINT DETECTION
// ============================================================================

function detectEntryPointType(filePath: string): 'page' | 'api' | 'webhook' | 'job' | 'unknown' {
  for (const [type, patterns] of Object.entries(CONFIG.entryPatterns)) {
    for (const pattern of patterns) {
      if (filePath.includes(pattern)) {
        return type as 'page' | 'api' | 'webhook' | 'job';
      }
    }
  }
  return 'unknown';
}

function extractRouteFromFile(filePath: string): string | undefined {
  // Next.js style: pages/products/[id].tsx -> /products/[id]
  // App router: app/products/page.tsx -> /products
  
  if (filePath.includes('/pages/')) {
    const match = filePath.match(/pages\/(.+)\.(tsx?|jsx?)/);
    if (match) {
      let route = '/' + match[1].replace(/\/index$/, '').replace(/\[([^\]]+)\]/g, ':$1');
      return route || '/';
    }
  }
  
  if (filePath.includes('/app/')) {
    const match = filePath.match(/app\/(.+)\/page\.(tsx?|jsx?)/);
    if (match) {
      let route = '/' + match[1].replace(/\[([^\]]+)\]/g, ':$1');
      return route;
    }
  }
  
  // Express/API routes
  const content = fs.readFileSync(filePath, 'utf-8');
  const routeMatch = content.match(/(?:router|app)\.(get|post|put|delete|patch)\s*\(\s*['"`]([^'"`]+)['"`]/i);
  if (routeMatch) {
    return routeMatch[2];
  }
  
  return undefined;
}

// ============================================================================
// WORKFLOW DISCOVERY (The Main Algorithm)
// ============================================================================

interface DiscoveryResult {
  workflows: DiscoveredWorkflow[];
  allQueries: TableQuery[];
  filesByTable: Map<string, string[]>;
  entryPoints: Map<string, string>;
}

async function discoverWorkflows(workspacePath: string): Promise<DiscoveryResult> {
  console.log('\n🔍 PHASE 1: Scanning source files...');
  const sourceFiles = findSourceFiles(workspacePath);
  console.log(`   Found ${sourceFiles.length} source files`);
  
  console.log('\n📊 PHASE 2: Detecting table queries...');
  const allQueries: TableQuery[] = [];
  const filesByTable = new Map<string, string[]>();
  const queriesByFile = new Map<string, TableQuery[]>();
  
  for (const file of sourceFiles) {
    const queries = detectTableQueries(file, workspacePath);
    if (queries.length > 0) {
      allQueries.push(...queries);
      queriesByFile.set(path.relative(workspacePath, file), queries);
      
      for (const query of queries) {
        const files = filesByTable.get(query.table) || [];
        if (!files.includes(query.file)) {
          files.push(query.file);
        }
        filesByTable.set(query.table, files);
      }
    }
  }
  
  console.log(`   Found ${allQueries.length} table queries in ${queriesByFile.size} files`);
  console.log(`   Tables detected: ${[...filesByTable.keys()].join(', ') || '(none)'}`);
  
  console.log('\n🔗 PHASE 3: Building dependency graph...');
  const { graph: madgeGraph, available: madgeAvailable } = runMadge(workspacePath);
  const reverseDeps = buildReverseDependencyMap(workspacePath, madgeGraph);
  console.log(`   madge ${madgeAvailable ? '✓ available' : '✗ fallback mode'}`);
  console.log(`   Reverse dependencies mapped: ${reverseDeps.size} files`);
  
  console.log('\n🚀 PHASE 4: Tracing to entry points...');
  const workflows: DiscoveredWorkflow[] = [];
  const entryPoints = new Map<string, string>();
  
  // For each table, trace upward to find entry points
  for (const [table, files] of filesByTable) {
    console.log(`\n   📦 Table: ${table}`);
    
    for (const file of files) {
      // Trace upstream
      const chain = traceToEntryPoint(file, reverseDeps, workspacePath, new Set());
      
      if (chain.entryPoint) {
        console.log(`      └─ Entry: ${chain.entryPoint} (${chain.path.length} hops)`);
        
        // Build workflow from chain
        const workflow = buildWorkflowFromChain(
          table,
          chain,
          queriesByFile,
          workspacePath
        );
        
        if (workflow) {
          // Check for duplicates
          const existingIdx = workflows.findIndex(w => w.id === workflow.id);
          if (existingIdx >= 0) {
            // Merge tables
            const existing = workflows[existingIdx];
            existing.tables.read = [...new Set([...existing.tables.read, ...workflow.tables.read])];
            existing.tables.written = [...new Set([...existing.tables.written, ...workflow.tables.written])];
          } else {
            workflows.push(workflow);
            entryPoints.set(workflow.entryPoint.file, workflow.id);
          }
        }
      } else {
        console.log(`      └─ (no entry point found)`);
      }
    }
  }
  
  console.log(`\n✅ Discovered ${workflows.length} workflow(s)`);
  
  return { workflows, allQueries, filesByTable, entryPoints };
}

interface TraceResult {
  entryPoint: string | null;
  entryType: 'page' | 'api' | 'webhook' | 'job' | 'unknown';
  path: string[];
  route?: string;
}

function traceToEntryPoint(
  startFile: string,
  reverseDeps: Map<string, string[]>,
  workspacePath: string,
  visited: Set<string>
): TraceResult {
  if (visited.has(startFile)) {
    return { entryPoint: null, entryType: 'unknown', path: [] };
  }
  visited.add(startFile);
  
  // Check if this file is already an entry point
  const entryType = detectEntryPointType(startFile);
  if (entryType !== 'unknown') {
    const route = extractRouteFromFile(path.join(workspacePath, startFile));
    return {
      entryPoint: startFile,
      entryType,
      path: [startFile],
      route
    };
  }
  
  // Look for files that import this one
  const importers = reverseDeps.get(startFile) || [];
  
  // Try each importer
  for (const importer of importers) {
    const result = traceToEntryPoint(importer, reverseDeps, workspacePath, visited);
    if (result.entryPoint) {
      return {
        ...result,
        path: [startFile, ...result.path]
      };
    }
  }
  
  // If no entry point found via madge, check if file looks like an entry point
  const fullPath = path.join(workspacePath, startFile);
  if (fs.existsSync(fullPath)) {
    const content = fs.readFileSync(fullPath, 'utf-8');
    
    // React component with hooks?
    if (content.includes('useState') || content.includes('useEffect') || content.includes('export default function')) {
      const type = detectEntryPointType(startFile);
      if (type === 'unknown' && (startFile.endsWith('.tsx') || startFile.endsWith('.jsx'))) {
        return {
          entryPoint: startFile,
          entryType: 'page',
          path: [startFile]
        };
      }
    }
  }
  
  return { entryPoint: null, entryType: 'unknown', path: [] };
}

function buildWorkflowFromChain(
  originTable: string,
  chain: TraceResult,
  queriesByFile: Map<string, TableQuery[]>,
  workspacePath: string
): DiscoveredWorkflow | null {
  if (!chain.entryPoint) return null;
  
  // Generate workflow ID from entry point
  const id = chain.entryPoint
    .replace(/\.(tsx?|jsx?)$/, '')
    .replace(/[^a-zA-Z0-9]/g, '-')
    .replace(/-+/g, '-')
    .toLowerCase();
  
  // Generate name from entry point
  const name = chain.entryPoint
    .split('/').pop()!
    .replace(/\.(tsx?|jsx?)$/, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .trim();
  
  // Collect ALL files in the dependency tree from entry point
  const allFilesInWorkflow = new Set<string>();
  const entryImports = parseImports(path.join(workspacePath, chain.entryPoint), workspacePath);
  
  // BFS to find all transitive imports
  const queue = [chain.entryPoint, ...entryImports];
  while (queue.length > 0) {
    const file = queue.shift()!;
    if (allFilesInWorkflow.has(file)) continue;
    allFilesInWorkflow.add(file);
    
    const fullPath = path.join(workspacePath, file);
    if (fs.existsSync(fullPath)) {
      const imports = parseImports(fullPath, workspacePath);
      for (const imp of imports) {
        if (!allFilesInWorkflow.has(imp)) {
          queue.push(imp);
        }
      }
    }
  }
  
  // Build steps from ALL files with queries
  const steps: WorkflowStep[] = [];
  const tablesRead = new Set<string>();
  const tablesWritten = new Set<string>();
  const seenFunctions = new Set<string>();
  
  // Process files in order: entry point first, then imports in order found
  const orderedFiles = [...allFilesInWorkflow].filter(f => queriesByFile.has(f));
  
  for (const file of orderedFiles) {
    const queries = queriesByFile.get(file) || [];
    const functions = extractFunctions(path.join(workspacePath, file));
    
    // Group queries by function
    const queryMap = new Map<string, TableQuery[]>();
    for (const query of queries) {
      const fnQueries = queryMap.get(query.functionName) || [];
      fnQueries.push(query);
      queryMap.set(query.functionName, fnQueries);
    }
    
    // Create step for each function with queries
    for (const [fnName, fnQueries] of queryMap) {
      // Skip duplicate functions
      if (seenFunctions.has(fnName)) continue;
      seenFunctions.add(fnName);
      
      const reads: FieldReference[] = [];
      const writes: FieldReference[] = [];
      
      for (const q of fnQueries) {
        if (q.operation === 'read') {
          reads.push({ table: q.table, columns: q.columns });
          tablesRead.add(q.table);
        } else {
          writes.push({ table: q.table, columns: q.columns });
          tablesWritten.add(q.table);
        }
      }
      
      const fnInfo = functions.find(f => f.name === fnName);
      
      steps.push({
        order: steps.length + 1,
        function: fnName,
        label: fnName.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase()).trim(),
        file,
        line: fnInfo?.line,
        isCritical: writes.length > 0,
        reads,
        returns: { type: 'unknown', fields: {} },
        writes,
        calls: []
      });
    }
  }
  
  if (steps.length === 0) return null;
  
  return {
    id,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    entryPoint: {
      type: chain.entryType,
      file: chain.entryPoint,
      route: chain.route
    },
    steps,
    tables: {
      read: [...tablesRead],
      written: [...tablesWritten]
    }
  };
}

// ============================================================================
// OUTPUT GENERATION
// ============================================================================

function generateUserMarkdown(workflow: DiscoveredWorkflow): string {
  const lines: string[] = [];
  
  lines.push(`# 📦 ${workflow.name}`);
  lines.push('');
  
  if (workflow.entryPoint.route) {
    lines.push(`**Route:** \`${workflow.entryPoint.route}\``);
  }
  lines.push(`**Type:** ${workflow.entryPoint.type}`);
  lines.push('');
  
  lines.push('## Steps');
  lines.push('');
  lines.push('| # | Step | Uses | Produces |');
  lines.push('|---|------|------|----------|');
  
  for (const step of workflow.steps) {
    const reads = step.reads.flatMap(r => 
      r.columns[0] === '*' ? [`${r.table}.*`] : r.columns.map(c => `${r.table}.${c}`)
    );
    const usesStr = reads.length > 0 ? reads.slice(0, 3).join(', ') + (reads.length > 3 ? '...' : '') : '-';
    
    const writes = step.writes.flatMap(w =>
      w.columns[0] === '*' ? [`${w.table}.*`] : w.columns.map(c => `${w.table}.${c}`)
    );
    
    let producesStr = '-';
    if (writes.length > 0) {
      producesStr = `✏️ ${writes.slice(0, 2).join(', ')}${writes.length > 2 ? '...' : ''}`;
    } else if (step.returns.type !== 'unknown') {
      producesStr = `✓ ${step.returns.type}`;
    }
    
    const critical = step.isCritical ? '**🎯 ' : '';
    const criticalEnd = step.isCritical ? '**' : '';
    
    lines.push(`| ${step.order} | ${critical}${step.label}${criticalEnd} | ${usesStr} | ${producesStr} |`);
  }
  
  lines.push('');
  lines.push('## Tables');
  lines.push('');
  lines.push(`- **Reads:** ${workflow.tables.read.join(', ') || '(none)'}`);
  lines.push(`- **Writes:** ${workflow.tables.written.join(', ') || '(none)'}`);
  lines.push('');
  
  lines.push('## Data Flow');
  lines.push('');
  lines.push('```mermaid');
  lines.push(generateMermaid(workflow));
  lines.push('```');
  
  return lines.join('\n');
}

function generateMermaid(workflow: DiscoveredWorkflow): string {
  const lines: string[] = ['flowchart TD'];
  
  // Entry point
  const triggerId = 'entry';
  lines.push(`    ${triggerId}["🖱️ ${workflow.entryPoint.route || workflow.name}"]`);
  
  // Steps
  for (const step of workflow.steps) {
    const nodeId = `step${step.order}`;
    const critical = step.isCritical ? '🎯 ' : '';
    
    const reads = step.reads.flatMap(r => 
      r.columns[0] === '*' ? [r.table] : r.columns.slice(0, 2).map(c => `${r.table}.${c}`)
    );
    const readsStr = reads.length > 0 ? `<br/>📖 ${reads.join(', ')}` : '';
    
    const writes = step.writes.flatMap(w =>
      w.columns[0] === '*' ? [w.table] : w.columns.slice(0, 2).map(c => `${w.table}.${c}`)
    );
    const writesStr = writes.length > 0 ? `<br/>✏️ ${writes.join(', ')}` : '';
    
    lines.push(`    ${nodeId}["${critical}<b>${step.label}</b>${readsStr}${writesStr}"]`);
  }
  
  // Result
  lines.push(`    result["✅ Complete"]`);
  lines.push('');
  
  // Edges
  if (workflow.steps.length > 0) {
    lines.push(`    ${triggerId} --> step1`);
    
    for (let i = 1; i < workflow.steps.length; i++) {
      lines.push(`    step${i} --> step${i + 1}`);
    }
    
    lines.push(`    step${workflow.steps.length} --> result`);
  } else {
    lines.push(`    ${triggerId} --> result`);
  }
  
  lines.push('');
  
  // Styling
  for (const step of workflow.steps) {
    if (step.isCritical) {
      lines.push(`    style step${step.order} fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px`);
    }
  }
  lines.push(`    style result fill:#2ecc71,stroke:#27ae60`);
  
  return lines.join('\n');
}

function generateAgentYaml(workflow: DiscoveredWorkflow): string {
  const output = {
    workflow: {
      id: workflow.id,
      name: workflow.name,
      entry_point: {
        type: workflow.entryPoint.type,
        file: workflow.entryPoint.file,
        route: workflow.entryPoint.route
      },
      execution_graph: workflow.steps.map(step => ({
        step: step.order,
        function: step.function,
        file: step.file,
        line: step.line,
        is_critical: step.isCritical || false,
        reads: step.reads.map(r => ({
          table: r.table,
          columns: r.columns
        })),
        writes: step.writes.map(w => ({
          table: w.table,
          columns: w.columns
        })),
        returns: step.returns
      })),
      tables: workflow.tables
    }
  };
  
  return stringifyYaml(output);
}

function stringifyYaml(obj: any, indent: number = 0): string {
  const spaces = '  '.repeat(indent);
  let result = '';
  
  if (Array.isArray(obj)) {
    if (obj.length === 0) {
      result += '[]\n';
    } else {
      for (const item of obj) {
        if (typeof item === 'object' && item !== null) {
          result += `${spaces}- `;
          const keys = Object.keys(item);
          if (keys.length > 0) {
            result += `${keys[0]}: ${formatValue(item[keys[0]])}\n`;
            for (let i = 1; i < keys.length; i++) {
              if (typeof item[keys[i]] === 'object' && item[keys[i]] !== null) {
                result += `${spaces}  ${keys[i]}:\n`;
                result += stringifyYaml(item[keys[i]], indent + 2);
              } else {
                result += `${spaces}  ${keys[i]}: ${formatValue(item[keys[i]])}\n`;
              }
            }
          }
        } else {
          result += `${spaces}- ${formatValue(item)}\n`;
        }
      }
    }
  } else if (typeof obj === 'object' && obj !== null) {
    for (const [key, value] of Object.entries(obj)) {
      if (Array.isArray(value)) {
        result += `${spaces}${key}:\n`;
        result += stringifyYaml(value, indent + 1);
      } else if (typeof value === 'object' && value !== null) {
        result += `${spaces}${key}:\n`;
        result += stringifyYaml(value, indent + 1);
      } else {
        result += `${spaces}${key}: ${formatValue(value)}\n`;
      }
    }
  }
  
  return result;
}

function formatValue(value: any): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return value.includes(':') || value.includes('#') ? `"${value}"` : value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

// ============================================================================
// FIELD IMPACT ANALYSIS
// ============================================================================

function analyzeFieldImpact(
  fieldSpec: string,
  allQueries: TableQuery[]
): {
  field: string;
  readBy: Array<{ function: string; file: string; line: number }>;
  writtenBy: Array<{ function: string; file: string; line: number }>;
  affectedFiles: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
} {
  const [table, column] = fieldSpec.split('.');
  const readBy: Array<{ function: string; file: string; line: number }> = [];
  const writtenBy: Array<{ function: string; file: string; line: number }> = [];
  const affectedFiles = new Set<string>();
  
  for (const query of allQueries) {
    if (query.table !== table) continue;
    
    const columnMatches = column === '*' || 
      query.columns.includes('*') || 
      query.columns.includes(column);
    
    if (!columnMatches) continue;
    
    affectedFiles.add(query.file);
    
    if (query.operation === 'read') {
      readBy.push({
        function: query.functionName,
        file: query.file,
        line: query.line
      });
    } else {
      writtenBy.push({
        function: query.functionName,
        file: query.file,
        line: query.line
      });
    }
  }
  
  // Calculate risk
  let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
  const totalUsage = readBy.length + writtenBy.length;
  if (totalUsage >= 10) riskLevel = 'critical';
  else if (totalUsage >= 5) riskLevel = 'high';
  else if (totalUsage >= 2) riskLevel = 'medium';
  
  return {
    field: fieldSpec,
    readBy,
    writtenBy,
    affectedFiles: [...affectedFiles],
    riskLevel
  };
}

// ============================================================================
// FILE OUTPUT
// ============================================================================

function saveWorkflowFiles(
  workflows: DiscoveredWorkflow[],
  allQueries: TableQuery[],
  outputDir: string
): void {
  // Create output directory
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  // Generate index
  const indexContent = stringifyYaml({
    meta: {
      generated_at: new Date().toISOString(),
      discovery_mode: 'auto',
      workflow_count: workflows.length,
      total_queries: allQueries.length
    },
    tables_detected: [...new Set(allQueries.map(q => q.table))],
    workflows: workflows.map(w => ({
      id: w.id,
      name: w.name,
      type: w.entryPoint.type,
      route: w.entryPoint.route,
      steps: w.steps.length,
      tables_read: w.tables.read,
      tables_written: w.tables.written
    }))
  });
  fs.writeFileSync(path.join(outputDir, 'DISCOVERY_INDEX.yaml'), indexContent);
  
  // Per-workflow files
  for (const workflow of workflows) {
    const workflowDir = path.join(outputDir, workflow.id);
    if (!fs.existsSync(workflowDir)) {
      fs.mkdirSync(workflowDir, { recursive: true });
    }
    
    fs.writeFileSync(path.join(workflowDir, 'USER.md'), generateUserMarkdown(workflow));
    fs.writeFileSync(path.join(workflowDir, 'AGENT.yaml'), generateAgentYaml(workflow));
    fs.writeFileSync(path.join(workflowDir, 'diagram.mmd'), generateMermaid(workflow));
  }
  
  // Table usage report
  const tableUsage: Record<string, { reads: number; writes: number; files: string[] }> = {};
  for (const query of allQueries) {
    if (!tableUsage[query.table]) {
      tableUsage[query.table] = { reads: 0, writes: 0, files: [] };
    }
    if (query.operation === 'read') tableUsage[query.table].reads++;
    else tableUsage[query.table].writes++;
    if (!tableUsage[query.table].files.includes(query.file)) {
      tableUsage[query.table].files.push(query.file);
    }
  }
  
  fs.writeFileSync(
    path.join(outputDir, 'TABLE_USAGE.yaml'),
    stringifyYaml({ tables: tableUsage })
  );
}

// ============================================================================
// CLI
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  
  const workspacePath = process.cwd();
  const outputDir = path.join(workspacePath, 'deca-workflows');
  
  console.log('\n🔄 DECA Workflow Discovery v1.0.0 (AUTO-DISCOVERY)');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  switch (command) {
    case 'discover':
    case 'generate': {
      const result = await discoverWorkflows(workspacePath);
      
      console.log('\n📝 PHASE 5: Generating output files...');
      saveWorkflowFiles(result.workflows, result.allQueries, outputDir);
      
      console.log(`\n✅ Output saved to ${outputDir}/`);
      console.log(`   • DISCOVERY_INDEX.yaml`);
      console.log(`   • TABLE_USAGE.yaml`);
      for (const w of result.workflows) {
        console.log(`   • ${w.id}/USER.md`);
        console.log(`   • ${w.id}/AGENT.yaml`);
        console.log(`   • ${w.id}/diagram.mmd`);
      }
      break;
    }
    
    case 'trace': {
      const filePath = args[1];
      if (!filePath) {
        console.log('Usage: deca workflow trace <file>');
        process.exit(1);
      }
      
      console.log(`🔍 Tracing upstream from: ${filePath}`);
      
      const { graph, available } = runMadge(workspacePath);
      const reverseDeps = buildReverseDependencyMap(workspacePath, graph);
      
      const result = traceToEntryPoint(filePath, reverseDeps, workspacePath, new Set());
      
      if (result.entryPoint) {
        console.log(`\n✅ Entry point found: ${result.entryPoint}`);
        console.log(`   Type: ${result.entryType}`);
        if (result.route) console.log(`   Route: ${result.route}`);
        console.log(`\n   Path (${result.path.length} hops):`);
        for (let i = 0; i < result.path.length; i++) {
          const prefix = i === result.path.length - 1 ? '   └─' : '   ├─';
          console.log(`${prefix} ${result.path[i]}`);
        }
      } else {
        console.log(`\n❌ No entry point found`);
      }
      break;
    }
    
    case 'field-impact': {
      const fieldSpec = args[1];
      if (!fieldSpec || !fieldSpec.includes('.')) {
        console.log('Usage: deca workflow field-impact <table.column>');
        console.log('Example: deca workflow field-impact products.price');
        process.exit(1);
      }
      
      console.log('📖 Scanning for table queries...');
      const sourceFiles = findSourceFiles(workspacePath);
      const allQueries: TableQuery[] = [];
      
      for (const file of sourceFiles) {
        allQueries.push(...detectTableQueries(file, workspacePath));
      }
      
      console.log(`   Found ${allQueries.length} queries\n`);
      
      const impact = analyzeFieldImpact(fieldSpec, allQueries);
      
      console.log(`🔍 Impact analysis for: ${fieldSpec}\n`);
      
      console.log(`📖 READ BY (${impact.readBy.length} locations):`);
      for (const r of impact.readBy) {
        console.log(`   ├── ${r.function}() in ${r.file}:${r.line}`);
      }
      
      console.log(`\n✏️  WRITTEN BY (${impact.writtenBy.length} locations):`);
      for (const w of impact.writtenBy) {
        console.log(`   ├── ${w.function}() in ${w.file}:${w.line}`);
      }
      
      console.log(`\n📁 AFFECTED FILES (${impact.affectedFiles.length}):`);
      for (const f of impact.affectedFiles) {
        console.log(`   ├── ${f}`);
      }
      
      const riskColors: Record<string, string> = {
        low: '\x1b[32m',
        medium: '\x1b[33m',
        high: '\x1b[31m',
        critical: '\x1b[35m'
      };
      console.log(`\n🚨 RISK LEVEL: ${riskColors[impact.riskLevel]}${impact.riskLevel.toUpperCase()}\x1b[0m`);
      break;
    }
    
    case 'tables': {
      console.log('📖 Scanning for table queries...');
      const sourceFiles = findSourceFiles(workspacePath);
      const allQueries: TableQuery[] = [];
      
      for (const file of sourceFiles) {
        allQueries.push(...detectTableQueries(file, workspacePath));
      }
      
      console.log(`\n📊 TABLE USAGE SUMMARY\n`);
      
      const byTable = new Map<string, TableQuery[]>();
      for (const q of allQueries) {
        const queries = byTable.get(q.table) || [];
        queries.push(q);
        byTable.set(q.table, queries);
      }
      
      for (const [table, queries] of byTable) {
        const reads = queries.filter(q => q.operation === 'read').length;
        const writes = queries.filter(q => q.operation === 'write').length;
        const files = [...new Set(queries.map(q => q.file))];
        
        console.log(`📦 ${table}`);
        console.log(`   Reads: ${reads} | Writes: ${writes}`);
        console.log(`   Files: ${files.slice(0, 3).join(', ')}${files.length > 3 ? ` (+${files.length - 3} more)` : ''}`);
        
        // List columns
        const columns = new Set<string>();
        for (const q of queries) {
          for (const col of q.columns) {
            if (col !== '*') columns.add(col);
          }
        }
        if (columns.size > 0) {
          console.log(`   Columns: ${[...columns].slice(0, 5).join(', ')}${columns.size > 5 ? '...' : ''}`);
        }
        console.log('');
      }
      break;
    }
    
    case 'help':
    default: {
      console.log('DECA Workflow Discovery - Auto-detects workflows from code\n');
      console.log('Commands:');
      console.log('  discover              Auto-discover all workflows from code');
      console.log('  trace <file>          Trace a file to its entry point');
      console.log('  field-impact <field>  Analyze impact of a table.column');
      console.log('  tables                List all detected tables and usage');
      console.log('  help                  Show this help message');
      console.log('');
      console.log('Detection Methods:');
      console.log('  • Supabase: .from("table").select("col1, col2")');
      console.log('  • Prisma:   prisma.table.findMany({ select: { ... } })');
      console.log('  • SQL:      SELECT col1, col2 FROM table');
      console.log('  • madge:    Reverse dependency tracing');
      console.log('');
      console.log('Examples:');
      console.log('  deca workflow discover');
      console.log('  deca workflow trace src/lib/pricing/calculate.ts');
      console.log('  deca workflow field-impact products.price');
      console.log('  deca workflow tables');
    }
  }
  
  console.log('\n✨ Done!\n');
}

main().catch(console.error);
