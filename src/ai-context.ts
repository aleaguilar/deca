/**
 * AI Context Extractor
 * 
 * This is the key tool for AI agent integration.
 * Given a page or feature, it extracts EXACTLY the context needed
 * and outputs it in a format optimized for LLM consumption.
 * 
 * Usage:
 *   npx ts-node ai-context.ts --page /checkout
 *   npx ts-node ai-context.ts --file src/app/checkout/page.tsx
 *   npx ts-node ai-context.ts --manifest src/app/checkout/CONTEXT.yaml
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { CodebaseAnalyzer, PageManifest, AnalyzerConfig } from './analyzer';

export interface AIContext {
  // Metadata
  generatedAt: string;
  targetPage: string;
  route: string;
  
  // The actual files to include in context
  files: AIContextFile[];
  
  // Database schema relevant to this page
  databaseSchema?: DatabaseTableSchema[];
  
  // Edge function signatures
  edgeFunctions?: EdgeFunctionContext[];
  
  // Summary for the AI
  summary: string;
  
  // Constraints/instructions for the AI
  instructions: string[];
}

export interface AIContextFile {
  path: string;
  type: 'page' | 'component' | 'hook' | 'util' | 'api' | 'type' | 'config';
  content: string;
  dependencies: string[];  // Other files this depends on
}

export interface DatabaseTableSchema {
  name: string;
  columns: { name: string; type: string; nullable: boolean }[];
  relationships?: string[];
}

export interface EdgeFunctionContext {
  name: string;
  path: string;
  signature?: string;
  description?: string;
}

export interface ExtractorConfig {
  analyzerConfig: Partial<AnalyzerConfig>;
  includeFileContents: boolean;
  maxFileSize: number;         // Skip files larger than this (bytes)
  maxTotalTokens: number;      // Approximate token limit for output
  includeTests: boolean;
  includeTypes: boolean;
  supabaseTypesPath?: string;
}

const DEFAULT_CONFIG: ExtractorConfig = {
  analyzerConfig: {},
  includeFileContents: true,
  maxFileSize: 50000,          // 50KB
  maxTotalTokens: 100000,      // ~100k tokens
  includeTests: false,
  includeTypes: true,
  supabaseTypesPath: 'src/types/supabase.ts'
};

export class AIContextExtractor {
  private analyzer: CodebaseAnalyzer;
  private config: ExtractorConfig;
  private initialized = false;

  constructor(config: Partial<ExtractorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.analyzer = new CodebaseAnalyzer(this.config.analyzerConfig);
  }

  async initialize(): Promise<void> {
    if (!this.initialized) {
      await this.analyzer.initialize();
      this.initialized = true;
    }
  }

  /**
   * Extract context for a specific page/route
   */
  async extractForPage(pageOrRoute: string): Promise<AIContext> {
    await this.initialize();
    
    // Find the page file
    const pagePath = this.resolvePagePath(pageOrRoute);
    if (!pagePath || !fs.existsSync(pagePath)) {
      throw new Error(`Could not find page: ${pageOrRoute}`);
    }

    // Analyze the page
    const manifest = await this.analyzer.analyzeFile(pagePath);
    
    return this.buildContext(manifest);
  }

  /**
   * Extract context from an existing CONTEXT.yaml manifest
   */
  async extractFromManifest(manifestPath: string): Promise<AIContext> {
    await this.initialize();
    
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Manifest not found: ${manifestPath}`);
    }

    const content = fs.readFileSync(manifestPath, 'utf-8');
    const manifestData = yaml.parse(content);
    
    // Re-analyze to get fresh data
    const pagePath = path.join(
      this.config.analyzerConfig.rootDir || process.cwd(),
      manifestData.page
    );
    
    const manifest = await this.analyzer.analyzeFile(pagePath);
    
    return this.buildContext(manifest);
  }

  private resolvePagePath(pageOrRoute: string): string | null {
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    const pagesDir = this.config.analyzerConfig.pagesDir || 'src/app';
    
    // If it's already a file path
    if (pageOrRoute.endsWith('.tsx') || pageOrRoute.endsWith('.ts')) {
      return path.join(rootDir, pageOrRoute);
    }
    
    // Convert route to file path
    // /checkout -> src/app/checkout/page.tsx
    const route = pageOrRoute.startsWith('/') ? pageOrRoute.slice(1) : pageOrRoute;
    const candidates = [
      path.join(rootDir, pagesDir, route, 'page.tsx'),
      path.join(rootDir, pagesDir, route, 'page.ts'),
      path.join(rootDir, pagesDir, route, 'page.jsx'),
      path.join(rootDir, pagesDir, route, 'page.js'),
      path.join(rootDir, 'pages', `${route}.tsx`),
      path.join(rootDir, 'pages', `${route}.ts`),
    ];
    
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    
    return null;
  }

  private async buildContext(manifest: PageManifest): Promise<AIContext> {
    const files: AIContextFile[] = [];
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    const tableNames = this.getDatabaseTableNames(manifest.databaseTables);
    
    // Add the main page file
    const pageFullPath = path.join(rootDir, manifest.page);
    files.push(this.createContextFile(pageFullPath, 'page', manifest));
    
    // Add components
    for (const comp of manifest.components) {
      const fullPath = path.join(rootDir, comp.path);
      if (fs.existsSync(fullPath)) {
        files.push(this.createContextFile(fullPath, 'component', manifest));
      }
    }
    
    // Add hooks
    for (const hook of manifest.hooks) {
      const fullPath = path.join(rootDir, hook.path);
      if (fs.existsSync(fullPath)) {
        files.push(this.createContextFile(fullPath, 'hook', manifest));
      }
    }
    
    // Add utils
    for (const util of manifest.utils) {
      const fullPath = path.join(rootDir, util.path);
      if (fs.existsSync(fullPath)) {
        files.push(this.createContextFile(fullPath, 'util', manifest));
      }
    }
    
    // Add relevant type definitions
    const typeFiles = await this.extractRelevantTypes(manifest, tableNames);
    files.push(...typeFiles);
    
    // Extract database schema for relevant tables
    const dbSchema = await this.extractDatabaseSchema(tableNames);
    
    // Extract edge function context
    const edgeFunctions = await this.extractEdgeFunctionContext(manifest.edgeFunctions);
    
    // Build summary
    const summary = this.buildSummary(manifest, files, tableNames);
    
    // Build instructions
    const instructions = this.buildInstructions(manifest, tableNames);
    
    return {
      generatedAt: new Date().toISOString(),
      targetPage: manifest.page,
      route: manifest.route,
      files,
      databaseSchema: dbSchema.length > 0 ? dbSchema : undefined,
      edgeFunctions: edgeFunctions.length > 0 ? edgeFunctions : undefined,
      summary,
      instructions
    };
  }

  private createContextFile(
    fullPath: string, 
    type: AIContextFile['type'],
    manifest: PageManifest
  ): AIContextFile {
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    const relativePath = path.relative(rootDir, fullPath);
    
    let content = '';
    if (this.config.includeFileContents) {
      const stat = fs.statSync(fullPath);
      if (stat.size <= this.config.maxFileSize) {
        content = fs.readFileSync(fullPath, 'utf-8');
      } else {
        content = `// File too large (${stat.size} bytes). Read directly from: ${relativePath}`;
      }
    }
    
    // Find dependencies for this specific file
    const deps = manifest.internalImports.filter(imp => {
      // This is a simplified check - in reality you'd trace the import graph
      return content.includes(imp) || content.includes(path.basename(imp));
    });
    
    return {
      path: relativePath,
      type,
      content,
      dependencies: deps
    };
  }

  private async extractRelevantTypes(
    manifest: PageManifest,
    tableNames: string[]
  ): Promise<AIContextFile[]> {
    if (!this.config.includeTypes) return [];
    
    const files: AIContextFile[] = [];
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    
    // If using Supabase, extract relevant table types
    if (this.config.supabaseTypesPath && tableNames.length > 0) {
      const typesPath = path.join(rootDir, this.config.supabaseTypesPath);
      
      if (fs.existsSync(typesPath)) {
        const fullContent = fs.readFileSync(typesPath, 'utf-8');
        
        // Extract only the types for tables used by this page
        let extractedTypes = '// Extracted database types for this page\n\n';
        
        for (const table of tableNames) {
          // Find the type definition for this table
          const tableRegex = new RegExp(
            `["']?${table}["']?\\s*:\\s*\\{[^}]*Row\\s*:\\s*\\{([^}]+)\\}`,
            'gs'
          );
          const match = fullContent.match(tableRegex);
          
          if (match) {
            extractedTypes += `// Table: ${table}\n`;
            extractedTypes += `export type ${this.pascalCase(table)}Row = {\n`;
            extractedTypes += match[1];
            extractedTypes += '\n}\n\n';
          }
        }
        
        files.push({
          path: 'types/database.extracted.ts',
          type: 'type',
          content: extractedTypes,
          dependencies: []
        });
      }
    }
    
    return files;
  }

  private async extractDatabaseSchema(tables: string[]): Promise<DatabaseTableSchema[]> {
    const schemas: DatabaseTableSchema[] = [];
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    const typesPath = path.join(rootDir, this.config.supabaseTypesPath || '');
    
    if (!fs.existsSync(typesPath)) return schemas;
    
    const content = fs.readFileSync(typesPath, 'utf-8');
    
    for (const table of tables) {
      // Parse the Row type for this table
      const rowRegex = new RegExp(
        `["']?${table}["']?\\s*:\\s*\\{[^}]*Row\\s*:\\s*\\{([^}]+)\\}`,
        's'
      );
      const match = content.match(rowRegex);
      
      if (match) {
        const columns: DatabaseTableSchema['columns'] = [];
        const columnDefs = match[1].split('\n').filter(line => line.includes(':'));
        
        for (const def of columnDefs) {
          const colMatch = def.match(/(\w+)\s*:\s*(.+)/);
          if (colMatch) {
            const name = colMatch[1].trim();
            let type = colMatch[2].trim().replace(/[,;]$/, '');
            const nullable = type.includes('| null');
            type = type.replace(/\s*\|\s*null/g, '').trim();
            
            columns.push({ name, type, nullable });
          }
        }
        
        schemas.push({ name: table, columns });
      }
    }
    
    return schemas;
  }

  private async extractEdgeFunctionContext(functions: string[]): Promise<EdgeFunctionContext[]> {
    const contexts: EdgeFunctionContext[] = [];
    const rootDir = this.config.analyzerConfig.rootDir || process.cwd();
    const edgeFunctionsDir = this.config.analyzerConfig.edgeFunctionsDir || 'supabase/functions';
    
    for (const func of functions) {
      const funcPath = path.join(rootDir, edgeFunctionsDir, func, 'index.ts');
      
      if (fs.existsSync(funcPath)) {
        const content = fs.readFileSync(funcPath, 'utf-8');
        
        // Extract the function signature/handler
        const handlerMatch = content.match(
          /Deno\.serve\s*\(\s*(?:async\s*)?\(\s*(\w+)(?:\s*:\s*[^)]+)?\s*\)\s*=>/
        );
        
        // Extract JSDoc comment if present
        const jsdocMatch = content.match(/\/\*\*[\s\S]*?\*\/\s*(?=Deno\.serve)/);
        
        contexts.push({
          name: func,
          path: path.relative(rootDir, funcPath),
          signature: handlerMatch ? handlerMatch[0] : undefined,
          description: jsdocMatch ? jsdocMatch[0].replace(/\/\*\*|\*\/|\*/g, '').trim() : undefined
        });
      }
    }
    
    return contexts;
  }

  private buildSummary(
    manifest: PageManifest,
    files: AIContextFile[],
    tableNames: string[]
  ): string {
    const lines = [
      `Page: ${manifest.route}`,
      `File: ${manifest.page}`,
      '',
      'Dependencies:',
      `  - ${manifest.components.length} components`,
      `  - ${manifest.hooks.length} hooks`,
      `  - ${manifest.utils.length} utilities`,
      `  - ${tableNames.length} database tables: ${tableNames.join(', ') || 'none'}`,
      `  - ${manifest.edgeFunctions.length} edge functions: ${manifest.edgeFunctions.join(', ') || 'none'}`,
      '',
      `Total files in context: ${files.length}`,
    ];
    
    if (manifest.issues.length > 0) {
      lines.push('');
      lines.push(`⚠️ Known issues: ${manifest.issues.length}`);
      for (const issue of manifest.issues) {
        lines.push(`  - ${issue.message}`);
      }
    }
    
    return lines.join('\n');
  }

  private buildInstructions(manifest: PageManifest, tableNames: string[]): string[] {
    return [
      `You are working on the ${manifest.route} page.`,
      `ONLY modify files listed in this context. Do not create new files without explicit permission.`,
      `Database tables available: ${tableNames.join(', ') || 'none'}`,
      `Edge functions available: ${manifest.edgeFunctions.join(', ') || 'none'}`,
      `If you need to import something not in this context, ASK FIRST.`,
      `After making changes, the manifest must be regenerated to stay in sync.`
    ];
  }

  private getDatabaseTableNames(tables: PageManifest['databaseTables']): string[] {
    return tables.map(table => table.name);
  }

  private pascalCase(str: string): string {
    return str
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join('');
  }

  /**
   * Output the context in a format ready for LLM consumption
   */
  formatForLLM(context: AIContext): string {
    const sections: string[] = [];
    
    // Header
    sections.push('='.repeat(60));
    sections.push('AI CONTEXT - AUDITED CODEBASE SNAPSHOT');
    sections.push('='.repeat(60));
    sections.push('');
    
    // Summary
    sections.push('## SUMMARY');
    sections.push(context.summary);
    sections.push('');
    
    // Instructions
    sections.push('## INSTRUCTIONS');
    for (const instruction of context.instructions) {
      sections.push(`- ${instruction}`);
    }
    sections.push('');
    
    // Database Schema
    if (context.databaseSchema && context.databaseSchema.length > 0) {
      sections.push('## DATABASE SCHEMA');
      for (const table of context.databaseSchema) {
        sections.push(`\n### Table: ${table.name}`);
        sections.push('| Column | Type | Nullable |');
        sections.push('|--------|------|----------|');
        for (const col of table.columns) {
          sections.push(`| ${col.name} | ${col.type} | ${col.nullable ? 'Yes' : 'No'} |`);
        }
      }
      sections.push('');
    }
    
    // Edge Functions
    if (context.edgeFunctions && context.edgeFunctions.length > 0) {
      sections.push('## EDGE FUNCTIONS');
      for (const func of context.edgeFunctions) {
        sections.push(`\n### ${func.name}`);
        sections.push(`Path: ${func.path}`);
        if (func.description) {
          sections.push(`Description: ${func.description}`);
        }
      }
      sections.push('');
    }
    
    // Files
    sections.push('## FILES');
    sections.push('');
    
    for (const file of context.files) {
      sections.push('---');
      sections.push(`### ${file.path} (${file.type})`);
      if (file.dependencies.length > 0) {
        sections.push(`Dependencies: ${file.dependencies.join(', ')}`);
      }
      sections.push('```' + this.getLanguage(file.path));
      sections.push(file.content);
      sections.push('```');
      sections.push('');
    }
    
    return sections.join('\n');
  }

  private getLanguage(filePath: string): string {
    const ext = path.extname(filePath);
    const langMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'tsx',
      '.js': 'javascript',
      '.jsx': 'jsx',
      '.json': 'json',
      '.yaml': 'yaml',
      '.yml': 'yaml',
      '.css': 'css',
      '.scss': 'scss',
    };
    return langMap[ext] || '';
  }
}

// CLI execution
if (require.main === module) {
  const args = process.argv.slice(2);
  
  let target: string | null = null;
  let mode: 'page' | 'file' | 'manifest' = 'page';
  let outputFormat: 'json' | 'llm' = 'llm';
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--page' && args[i + 1]) {
      mode = 'page';
      target = args[++i];
    } else if (args[i] === '--file' && args[i + 1]) {
      mode = 'file';
      target = args[++i];
    } else if (args[i] === '--manifest' && args[i + 1]) {
      mode = 'manifest';
      target = args[++i];
    } else if (args[i] === '--json') {
      outputFormat = 'json';
    }
  }
  
  if (!target) {
    console.log('Usage:');
    console.log('  npx ts-node ai-context.ts --page /checkout');
    console.log('  npx ts-node ai-context.ts --file src/app/checkout/page.tsx');
    console.log('  npx ts-node ai-context.ts --manifest src/app/checkout/CONTEXT.yaml');
    console.log('');
    console.log('Options:');
    console.log('  --json    Output as JSON instead of LLM-formatted text');
    process.exit(1);
  }
  
  const extractor = new AIContextExtractor();
  
  (async () => {
    let context: AIContext;
    
    if (mode === 'manifest') {
      context = await extractor.extractFromManifest(target!);
    } else {
      context = await extractor.extractForPage(target!);
    }
    
    if (outputFormat === 'json') {
      console.log(JSON.stringify(context, null, 2));
    } else {
      console.log(extractor.formatForLLM(context));
    }
  })().catch(error => {
    console.error('Error:', error.message);
    process.exit(1);
  });
}
