/**
 * Codebase Dependency Analyzer
 * 
 * Uses static analysis (AST parsing) to deterministically map:
 * - Component dependencies
 * - Hook usage
 * - API/Edge function calls
 * - Database table references
 * 
 * NO AI, NO HALLUCINATION - just AST parsing
 */

import * as fs from 'fs';
import * as path from 'path';
import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/types';

const parser = require('@typescript-eslint/parser') as {
  parse: (
    code: string,
    options: {
      sourceType: 'module';
      ecmaVersion: 'latest' | number;
      ecmaFeatures: { jsx: boolean };
      range: boolean;
      loc: boolean;
    }
  ) => TSESTree.Program;
};

export interface PageManifest {
  page: string;
  route: string;
  lastAnalyzed: string;
  hash?: string;  // Deterministic content hash for drift detection
  components: DependencyEntry[];
  hooks: DependencyEntry[];
  utils: DependencyEntry[];
  apiRoutes: DependencyEntry[];
  edgeFunctions: string[];
  databaseTables: DatabaseTableUsage[];
  externalPackages: string[];
  internalImports: string[];
  exports: string[];
  permissions: ManifestPermissions;
  constraints: ManifestConstraints;
  issues: AnalysisIssue[];
}

export interface DatabaseTableUsage {
  name: string;
  operations: ('select' | 'insert' | 'update' | 'delete')[];
}

export interface ManifestPermissions {
  allowedToModify: string[];      // Glob patterns AI can modify
  allowedToRead: string[];        // Glob patterns AI can read only
  forbidden: string[];            // Glob patterns AI must never touch
  allowedNewImports: string[];    // Where AI can add new imports from
}

export interface ManifestConstraints {
  maxNewFiles: number;
  requireHumanReview: string[];   // Patterns that need human approval
  forbiddenImports: ForbiddenImport[];
}

export interface ForbiddenImport {
  pattern: string;
  reason: string;
}

export interface DependencyEntry {
  name: string;
  path: string;
  importedAs?: string;
  usageCount: number;
}

export interface AnalysisIssue {
  type: 'orphan' | 'circular' | 'missing' | 'unused_import';
  message: string;
  severity: 'error' | 'warning' | 'info';
}

export interface AnalyzerConfig {
  rootDir: string;
  pagesDir: string;        // e.g., 'src/app' or 'pages'
  componentsDir: string;   // e.g., 'src/components'
  hooksDir: string;        // e.g., 'src/hooks'
  utilsDir: string;        // e.g., 'src/utils' or 'src/lib'
  apiDir: string;          // e.g., 'src/app/api' or 'pages/api'
  edgeFunctionsDir: string; // e.g., 'supabase/functions'
  supabaseTypesPath?: string; // Path to generated Supabase types
  ignorePatterns: string[];
}

const DEFAULT_CONFIG: AnalyzerConfig = {
  rootDir: process.cwd(),
  pagesDir: 'src/app',
  componentsDir: 'src/components',
  hooksDir: 'src/hooks',
  utilsDir: 'src/lib',
  apiDir: 'src/app/api',
  edgeFunctionsDir: 'supabase/functions',
  supabaseTypesPath: 'src/types/supabase.ts',
  ignorePatterns: ['node_modules', '.next', 'dist', '.git', '*.test.*', '*.spec.*']
};

export class CodebaseAnalyzer {
  private config: AnalyzerConfig;
  private fileCache: Map<string, string> = new Map();
  private astCache: Map<string, TSESTree.Program> = new Map();
  private allFiles: string[] = [];
  private importGraph: Map<string, Set<string>> = new Map();
  private knownTables: Set<string> = new Set();

  constructor(config: Partial<AnalyzerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async initialize(): Promise<void> {
    console.log('🔍 Scanning codebase...');
    this.allFiles = this.getAllFiles(this.config.rootDir);
    console.log(`   Found ${this.allFiles.length} source files`);

    // Extract known tables from Supabase types if available
    await this.extractSupabaseTables();
    
    // Build the import graph
    console.log('📊 Building import graph...');
    await this.buildImportGraph();
    console.log(`   Mapped ${this.importGraph.size} files with imports`);
  }

  private getAllFiles(dir: string, files: string[] = []): string[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(this.config.rootDir, fullPath);
      
      // Check ignore patterns
      if (this.config.ignorePatterns.some(pattern => {
        if (pattern.includes('*')) {
          const regex = new RegExp(pattern.replace('*', '.*'));
          return regex.test(relativePath);
        }
        return relativePath.includes(pattern);
      })) {
        continue;
      }

      if (entry.isDirectory()) {
        this.getAllFiles(fullPath, files);
      } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
        files.push(fullPath);
      }
    }
    
    return files;
  }

  private async extractSupabaseTables(): Promise<void> {
    const typesPath = path.join(this.config.rootDir, this.config.supabaseTypesPath || '');
    
    if (!fs.existsSync(typesPath)) {
      console.log('   ⚠️  No Supabase types file found, table detection will use heuristics');
      return;
    }

    const content = fs.readFileSync(typesPath, 'utf-8');
    
    // Parse the Database type to extract table names
    // Supabase generates types like: Tables: { users: {...}, orders: {...} }
    const tableMatches = content.matchAll(/["']?(\w+)["']?\s*:\s*\{\s*Row\s*:/g);
    
    for (const match of tableMatches) {
      this.knownTables.add(match[1]);
    }
    
    console.log(`   Found ${this.knownTables.size} database tables: ${[...this.knownTables].join(', ')}`);
  }

  private parseFile(filePath: string): TSESTree.Program | null {
    if (this.astCache.has(filePath)) {
      return this.astCache.get(filePath)!;
    }

    try {
      const content = this.getFileContent(filePath);
      const ast = parser.parse(content, {
        sourceType: 'module',
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        range: true,
        loc: true,
      });
      
      this.astCache.set(filePath, ast);
      return ast;
    } catch (error) {
      console.warn(`   ⚠️  Could not parse ${filePath}: ${(error as Error).message}`);
      return null;
    }
  }

  private getFileContent(filePath: string): string {
    if (this.fileCache.has(filePath)) {
      return this.fileCache.get(filePath)!;
    }
    
    const content = fs.readFileSync(filePath, 'utf-8');
    this.fileCache.set(filePath, content);
    return content;
  }

  private async buildImportGraph(): Promise<void> {
    for (const file of this.allFiles) {
      const ast = this.parseFile(file);
      if (!ast) continue;

      const imports = new Set<string>();
      
      for (const node of ast.body) {
        if (node.type === AST_NODE_TYPES.ImportDeclaration) {
          const source = node.source.value as string;
          const resolved = this.resolveImport(source, file);
          if (resolved) {
            imports.add(resolved);
          }
        }
      }
      
      this.importGraph.set(file, imports);
    }
  }

  private resolveImport(importPath: string, fromFile: string): string | null {
    // Skip external packages
    if (!importPath.startsWith('.') && !importPath.startsWith('@/') && !importPath.startsWith('~/')) {
      return null;
    }

    let resolvedPath: string;
    
    if (importPath.startsWith('@/') || importPath.startsWith('~/')) {
      // Alias imports - assume @/ maps to src/
      resolvedPath = path.join(this.config.rootDir, 'src', importPath.slice(2));
    } else {
      // Relative imports
      resolvedPath = path.resolve(path.dirname(fromFile), importPath);
    }

    // Try common extensions
    const extensions = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'];
    
    for (const ext of extensions) {
      const fullPath = resolvedPath + ext;
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        return fullPath;
      }
    }
    
    return null;
  }

  async analyzeFile(filePath: string): Promise<PageManifest> {
    const ast = this.parseFile(filePath);
    const content = this.getFileContent(filePath);
    const relativePath = path.relative(this.config.rootDir, filePath);
    
    const manifest: PageManifest = {
      page: relativePath,
      route: this.extractRoute(relativePath),
      lastAnalyzed: new Date().toISOString(),
      components: [],
      hooks: [],
      utils: [],
      apiRoutes: [],
      edgeFunctions: [],
      databaseTables: [],
      externalPackages: [],
      internalImports: [],
      exports: [],
      permissions: {
        allowedToModify: [],
        allowedToRead: [],
        forbidden: [],
        allowedNewImports: [],
      },
      constraints: {
        maxNewFiles: 0,
        requireHumanReview: [],
        forbiddenImports: [],
      },
      issues: [],
    };

    if (!ast) {
      manifest.issues.push({
        type: 'missing',
        message: 'Could not parse file',
        severity: 'error'
      });
      return manifest;
    }

    // Analyze imports
    this.analyzeImports(ast, filePath, manifest);
    
    // Analyze database usage
    this.analyzeDatabaseUsage(content, manifest);
    
    // Analyze edge function calls
    this.analyzeEdgeFunctionCalls(content, manifest);
    
    // Analyze exports
    this.analyzeExports(ast, manifest);
    
    // Count actual usage of imports
    this.analyzeUsage(ast, content, manifest);
    
    // Detect issues
    this.detectIssues(filePath, manifest);

    return manifest;
  }

  private extractRoute(relativePath: string): string {
    // Convert file path to Next.js route
    // src/app/checkout/page.tsx -> /checkout
    // src/app/api/orders/route.ts -> /api/orders
    
    let route = relativePath
      .replace(/^src\/app/, '')
      .replace(/^pages/, '')
      .replace(/\/page\.(tsx?|jsx?)$/, '')
      .replace(/\/route\.(tsx?|jsx?)$/, '')
      .replace(/\/index\.(tsx?|jsx?)$/, '')
      .replace(/\.(tsx?|jsx?)$/, '');
    
    if (!route) route = '/';
    return route;
  }

  private analyzeImports(ast: TSESTree.Program, filePath: string, manifest: PageManifest): void {
    for (const node of ast.body) {
      if (node.type !== AST_NODE_TYPES.ImportDeclaration) continue;
      
      const { source, specifiers } = node;
      const importSource = source.value as string;
      
      // External package
      if (!importSource.startsWith('.') && !importSource.startsWith('@/') && !importSource.startsWith('~/')) {
        manifest.externalPackages.push(importSource);
        continue;
      }

      const resolved = this.resolveImport(importSource, filePath);
      if (!resolved) continue;

      const relativeResolved = path.relative(this.config.rootDir, resolved);
      manifest.internalImports.push(relativeResolved);

      // Categorize the import
      for (const spec of specifiers) {
        const importedName = this.getImportedName(spec);
        const entry: DependencyEntry = {
          name: importedName,
          path: relativeResolved,
          usageCount: 0
        };

        if (relativeResolved.includes(this.config.componentsDir.replace(this.config.rootDir + '/', ''))) {
          manifest.components.push(entry);
        } else if (relativeResolved.includes(this.config.hooksDir.replace(this.config.rootDir + '/', ''))) {
          manifest.hooks.push(entry);
        } else if (relativeResolved.includes(this.config.utilsDir.replace(this.config.rootDir + '/', ''))) {
          manifest.utils.push(entry);
        } else if (relativeResolved.includes(this.config.apiDir.replace(this.config.rootDir + '/', ''))) {
          manifest.apiRoutes.push(entry);
        }
      }
    }
  }

  private getImportedName(spec: TSESTree.ImportClause): string {
    switch (spec.type) {
      case AST_NODE_TYPES.ImportDefaultSpecifier:
        return spec.local.name;
      case AST_NODE_TYPES.ImportSpecifier:
        return spec.imported.name;
      case AST_NODE_TYPES.ImportNamespaceSpecifier:
        return `* as ${spec.local.name}`;
      default:
        return 'unknown';
    }
  }

  private analyzeDatabaseUsage(content: string, manifest: PageManifest): void {
    // Look for Supabase table references
    // Patterns: .from('tablename'), .from("tablename"), from('tablename')
    const fromMatches = content.matchAll(/\.from\s*\(\s*['"](\w+)['"]\s*\)/g);
    
    for (const match of fromMatches) {
      const tableName = match[1];
      this.recordTableUsage(manifest, tableName, 'select');
    }

    // Also check for raw SQL references if using postgres.js or similar
    for (const table of this.knownTables) {
      // Look for table name in SQL-like contexts
      const sqlPatterns: Array<{
        regex: RegExp;
        operation: DatabaseTableUsage['operations'][number];
      }> = [
        { regex: new RegExp(`FROM\\s+["'\`]?${table}["'\`]?`, 'gi'), operation: 'select' },
        { regex: new RegExp(`INTO\\s+["'\`]?${table}["'\`]?`, 'gi'), operation: 'insert' },
        { regex: new RegExp(`UPDATE\\s+["'\`]?${table}["'\`]?`, 'gi'), operation: 'update' },
        { regex: new RegExp(`JOIN\\s+["'\`]?${table}["'\`]?`, 'gi'), operation: 'select' },
      ];
      
      for (const pattern of sqlPatterns) {
        if (pattern.regex.test(content)) {
          this.recordTableUsage(manifest, table, pattern.operation);
        }
      }
    }
  }

  private recordTableUsage(
    manifest: PageManifest,
    tableName: string,
    operation: DatabaseTableUsage['operations'][number]
  ): void {
    const existing = manifest.databaseTables.find(table => table.name === tableName);
    if (existing) {
      if (!existing.operations.includes(operation)) {
        existing.operations.push(operation);
      }
      return;
    }

    manifest.databaseTables.push({ name: tableName, operations: [operation] });
  }

  private analyzeEdgeFunctionCalls(content: string, manifest: PageManifest): void {
    // Look for Supabase function invocations
    // Pattern: .invoke('function-name'), functions.invoke('name')
    const invokeMatches = content.matchAll(/\.invoke\s*\(\s*['"]([a-zA-Z0-9-_]+)['"]/g);
    
    for (const match of invokeMatches) {
      const funcName = match[1];
      if (!manifest.edgeFunctions.includes(funcName)) {
        manifest.edgeFunctions.push(funcName);
      }
    }

    // Also look for fetch calls to edge functions
    const fetchMatches = content.matchAll(/fetch\s*\(\s*[`'"].*?\/functions\/v1\/([a-zA-Z0-9-_]+)/g);
    
    for (const match of fetchMatches) {
      const funcName = match[1];
      if (!manifest.edgeFunctions.includes(funcName)) {
        manifest.edgeFunctions.push(funcName);
      }
    }
  }

  private analyzeExports(ast: TSESTree.Program, manifest: PageManifest): void {
    for (const node of ast.body) {
      if (node.type === AST_NODE_TYPES.ExportDefaultDeclaration) {
        manifest.exports.push('default');
      } else if (node.type === AST_NODE_TYPES.ExportNamedDeclaration) {
        if (node.declaration) {
          if (node.declaration.type === AST_NODE_TYPES.FunctionDeclaration && node.declaration.id) {
            manifest.exports.push(node.declaration.id.name);
          } else if (node.declaration.type === AST_NODE_TYPES.VariableDeclaration) {
            for (const decl of node.declaration.declarations) {
              if (decl.id.type === AST_NODE_TYPES.Identifier) {
                manifest.exports.push(decl.id.name);
              }
            }
          }
        }
        if (node.specifiers) {
          for (const spec of node.specifiers) {
            if (spec.exported.type === AST_NODE_TYPES.Identifier) {
              manifest.exports.push(spec.exported.name);
            }
          }
        }
      }
    }
  }

  private analyzeUsage(ast: TSESTree.Program, content: string, manifest: PageManifest): void {
    // Count usage of each imported item
    const allDeps = [
      ...manifest.components,
      ...manifest.hooks,
      ...manifest.utils,
    ];

    for (const dep of allDeps) {
      // Simple regex-based usage counting
      // This counts references to the imported name
      const pattern = new RegExp(`\\b${dep.name}\\b`, 'g');
      const matches = content.match(pattern);
      // Subtract 1 for the import statement itself
      dep.usageCount = matches ? Math.max(0, matches.length - 1) : 0;
    }
  }

  private detectIssues(filePath: string, manifest: PageManifest): void {
    // Check for unused imports
    for (const dep of [...manifest.components, ...manifest.hooks, ...manifest.utils]) {
      if (dep.usageCount === 0) {
        manifest.issues.push({
          type: 'unused_import',
          message: `Unused import: ${dep.name} from ${dep.path}`,
          severity: 'warning'
        });
      }
    }

    // Check for circular dependencies
    const visited = new Set<string>();
    const stack = new Set<string>();
    
    const hasCircular = this.detectCircular(filePath, visited, stack);
    if (hasCircular) {
      manifest.issues.push({
        type: 'circular',
        message: 'Circular dependency detected',
        severity: 'error'
      });
    }
  }

  private detectCircular(file: string, visited: Set<string>, stack: Set<string>): boolean {
    if (stack.has(file)) return true;
    if (visited.has(file)) return false;
    
    visited.add(file);
    stack.add(file);
    
    const imports = this.importGraph.get(file);
    if (imports) {
      for (const imp of imports) {
        if (this.detectCircular(imp, visited, stack)) {
          return true;
        }
      }
    }
    
    stack.delete(file);
    return false;
  }

  async analyzeDirectory(dir: string): Promise<PageManifest[]> {
    const fullDir = path.join(this.config.rootDir, dir);
    const files = this.allFiles.filter(f => f.startsWith(fullDir));
    
    const manifests: PageManifest[] = [];
    
    for (const file of files) {
      const manifest = await this.analyzeFile(file);
      manifests.push(manifest);
    }
    
    return manifests;
  }

  findOrphanedFiles(): string[] {
    const orphans: string[] = [];
    const allImported = new Set<string>();
    
    // Collect all imported files
    for (const imports of this.importGraph.values()) {
      for (const imp of imports) {
        allImported.add(imp);
      }
    }
    
    // Find files that are never imported (excluding entry points)
    for (const file of this.allFiles) {
      const relativePath = path.relative(this.config.rootDir, file);
      
      // Skip entry points (pages, API routes, etc.)
      if (relativePath.includes('/page.') || 
          relativePath.includes('/route.') ||
          relativePath.includes('/layout.') ||
          relativePath.includes('/loading.') ||
          relativePath.includes('/error.') ||
          relativePath.endsWith('index.ts') ||
          relativePath.endsWith('index.tsx')) {
        continue;
      }
      
      if (!allImported.has(file)) {
        orphans.push(relativePath);
      }
    }
    
    return orphans;
  }

  getImportGraph(): Map<string, Set<string>> {
    return this.importGraph;
  }
}

// CLI execution
if (require.main === module) {
  const analyzer = new CodebaseAnalyzer();
  
  analyzer.initialize().then(async () => {
    console.log('\n📝 Analyzing pages...\n');
    const manifests = await analyzer.analyzeDirectory('src/app');
    
    for (const manifest of manifests) {
      console.log(`\n📄 ${manifest.page}`);
      console.log(`   Route: ${manifest.route}`);
      console.log(`   Components: ${manifest.components.map(c => c.name).join(', ') || 'none'}`);
      console.log(`   Hooks: ${manifest.hooks.map(h => h.name).join(', ') || 'none'}`);
      console.log(`   Tables: ${manifest.databaseTables.join(', ') || 'none'}`);
      console.log(`   Edge Functions: ${manifest.edgeFunctions.join(', ') || 'none'}`);
      if (manifest.issues.length > 0) {
        console.log(`   ⚠️  Issues: ${manifest.issues.length}`);
      }
    }
    
    console.log('\n🔍 Checking for orphaned files...');
    const orphans = analyzer.findOrphanedFiles();
    if (orphans.length > 0) {
      console.log(`   Found ${orphans.length} orphaned files:`);
      orphans.forEach(f => console.log(`   - ${f}`));
    } else {
      console.log('   ✅ No orphaned files found');
    }
  });
}
