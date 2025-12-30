#!/usr/bin/env node

/**
 * DECA Migration Watcher MCP Server
 * 
 * A Model Context Protocol server that watches for database migrations
 * and provides real-time notifications and impact analysis.
 * 
 * Features:
 * - File system watching for migration patterns
 * - Real-time migration detection
 * - Impact analysis via tools
 * - Pending migration tracking
 * 
 * Usage with Cursor:
 * Add to ~/.cursor/mcp.json:
 * {
 *   "mcpServers": {
 *     "deca-watcher": {
 *       "command": "node",
 *       "args": ["/path/to/mcp-servers/deca-watcher/dist/index.js"],
 *       "env": {
 *         "DECA_WORKSPACE": "/path/to/your/project"
 *       }
 *     }
 *   }
 * }
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import * as chokidar from 'chokidar';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================================
// TYPES
// ============================================================================

interface MigrationInfo {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  tables: string[];
  timestamp: Date;
  impactAnalyzed: boolean;
}

interface TableQuery {
  table: string;
  columns: string[];
  operation: 'read' | 'write';
  file: string;
  line: number;
  functionName: string;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const WATCH_PATTERNS = [
  '**/migrations/**/*.{ts,js,sql}',
  '**/db/migrate/**/*.{ts,js,sql,rb}',
  '**/supabase/migrations/**/*.sql',
  '**/prisma/migrations/**/*.sql',
  '**/schema.prisma'
];

const MIGRATION_KEYWORDS = [
  /ALTER\s+TABLE/i,
  /ADD\s+COLUMN/i,
  /DROP\s+COLUMN/i,
  /RENAME\s+COLUMN/i,
  /CREATE\s+TABLE/i,
  /DROP\s+TABLE/i,
  /createTable/,
  /dropTable/,
  /addColumn/,
  /removeColumn/
];

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const SOURCE_ROOTS = ['src', 'app', 'pages', 'lib', 'services'];
const IGNORE_PATTERNS = ['node_modules', '.next', 'dist', '__tests__', '.test.', '.spec.'];

// ============================================================================
// MIGRATION WATCHER CLASS
// ============================================================================

class MigrationWatcher {
  private watcher: chokidar.FSWatcher | null = null;
  private pendingMigrations: Map<string, MigrationInfo> = new Map();
  private workspacePath: string;
  private onMigrationCallback: ((info: MigrationInfo) => void) | null = null;

  constructor(workspacePath: string) {
    this.workspacePath = workspacePath;
  }

  start(callback?: (info: MigrationInfo) => void): void {
    this.onMigrationCallback = callback || null;
    
    this.watcher = chokidar.watch(WATCH_PATTERNS, {
      cwd: this.workspacePath,
      ignoreInitial: true,
      persistent: true,
      ignored: IGNORE_PATTERNS
    });

    this.watcher.on('add', (path) => this.onMigrationDetected(path, 'created'));
    this.watcher.on('change', (path) => this.onMigrationDetected(path, 'modified'));
    this.watcher.on('unlink', (path) => this.onMigrationDetected(path, 'deleted'));
    
    console.error(`[DECA Watcher] Watching for migrations in ${this.workspacePath}`);
  }

  stop(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  private onMigrationDetected(filePath: string, action: 'created' | 'modified' | 'deleted'): void {
    const tables = this.extractTablesFromFile(filePath);
    
    const info: MigrationInfo = {
      path: filePath,
      action,
      tables,
      timestamp: new Date(),
      impactAnalyzed: false
    };
    
    if (action !== 'deleted') {
      this.pendingMigrations.set(filePath, info);
    } else {
      this.pendingMigrations.delete(filePath);
    }

    if (this.onMigrationCallback) {
      this.onMigrationCallback(info);
    }
    
    console.error(`[DECA Watcher] Migration ${action}: ${filePath}`);
    if (tables.length > 0) {
      console.error(`[DECA Watcher] Tables affected: ${tables.join(', ')}`);
    }
  }

  private extractTablesFromFile(filePath: string): string[] {
    const tables: string[] = [];
    const fullPath = path.join(this.workspacePath, filePath);
    
    if (!fs.existsSync(fullPath)) return tables;
    
    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      
      // Extract table names from various patterns
      const patterns = [
        /\.from\s*\(\s*['"`](\w+)['"`]\s*\)/g,           // Supabase .from('table')
        /prisma\.(\w+)\./g,                               // Prisma prisma.table.
        /ALTER\s+TABLE\s+['"`]?(\w+)['"`]?/gi,           // ALTER TABLE table
        /CREATE\s+TABLE\s+['"`]?(\w+)['"`]?/gi,          // CREATE TABLE table
        /DROP\s+TABLE\s+['"`]?(\w+)['"`]?/gi,            // DROP TABLE table
        /INSERT\s+INTO\s+['"`]?(\w+)['"`]?/gi,           // INSERT INTO table
        /UPDATE\s+['"`]?(\w+)['"`]?\s+SET/gi,            // UPDATE table SET
        /createTable\s*\(\s*['"`](\w+)['"`]/g,           // createTable('table')
        /dropTable\s*\(\s*['"`](\w+)['"`]/g,             // dropTable('table')
        /model\s+(\w+)\s*\{/g                             // Prisma model
      ];
      
      for (const pattern of patterns) {
        let match;
        while ((match = pattern.exec(content)) !== null) {
          const table = match[1];
          if (!tables.includes(table)) {
            tables.push(table);
          }
        }
      }
    } catch (err) {
      console.error(`[DECA Watcher] Error reading file ${filePath}:`, err);
    }
    
    return tables;
  }

  getPendingMigrations(): MigrationInfo[] {
    return Array.from(this.pendingMigrations.values());
  }

  markAsAnalyzed(filePath: string): boolean {
    const info = this.pendingMigrations.get(filePath);
    if (info) {
      info.impactAnalyzed = true;
      return true;
    }
    return false;
  }

  clearPending(): void {
    this.pendingMigrations.clear();
  }
}

// ============================================================================
// IMPACT ANALYSIS
// ============================================================================

function findSourceFiles(workspacePath: string): string[] {
  const files: string[] = [];
  
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    
    for (const ignore of IGNORE_PATTERNS) {
      if (dir.includes(ignore)) return;
    }
    
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (SOURCE_EXTENSIONS.some(ext => entry.name.endsWith(ext))) {
        const shouldIgnore = IGNORE_PATTERNS.some(p => fullPath.includes(p));
        if (!shouldIgnore) {
          files.push(fullPath);
        }
      }
    }
  }
  
  for (const root of SOURCE_ROOTS) {
    walk(path.join(workspacePath, root));
  }
  
  return files;
}

function detectTableQueries(filePath: string, workspacePath: string): TableQuery[] {
  const queries: TableQuery[] = [];
  
  if (!fs.existsSync(filePath)) return queries;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  const relativePath = path.relative(workspacePath, filePath);
  
  let currentFunction = 'module';
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;
    
    // Track function context
    const functionMatch = line.match(/(?:function|const|let|var)\s+(\w+)\s*(?:=\s*)?(?:async\s*)?\(/);
    if (functionMatch) currentFunction = functionMatch[1];
    
    // Supabase .from('table').select()
    const supabaseSelect = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.select\s*\(\s*['"`]([^'"`]+)['"`]/);
    if (supabaseSelect) {
      const [, table, columnsStr] = supabaseSelect;
      const columns = columnsStr.split(',').map(c => c.trim().split(':')[0].trim()).filter(Boolean);
      queries.push({
        table,
        columns: columns.length > 0 ? columns : ['*'],
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // Supabase write operations
    const supabaseWrite = line.match(/\.from\s*\(\s*['"`](\w+)['"`]\s*\).*\.(insert|upsert|update|delete)\s*\(/);
    if (supabaseWrite) {
      const [, table] = supabaseWrite;
      queries.push({
        table,
        columns: ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // Prisma read operations
    const prismaRead = line.match(/prisma\.(\w+)\.(findMany|findUnique|findFirst|count|aggregate)/);
    if (prismaRead) {
      const [, table] = prismaRead;
      queries.push({
        table,
        columns: ['*'],
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // Prisma write operations
    const prismaWrite = line.match(/prisma\.(\w+)\.(create|update|upsert|delete|deleteMany|updateMany)/);
    if (prismaWrite) {
      const [, table] = prismaWrite;
      queries.push({
        table,
        columns: ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // SQL SELECT
    const sqlSelect = line.match(/SELECT\s+(.+?)\s+FROM\s+['"`]?(\w+)['"`]?/i);
    if (sqlSelect) {
      const [, columnsStr, table] = sqlSelect;
      const columns = columnsStr === '*' ? ['*'] : columnsStr.split(',').map(c => c.trim());
      queries.push({
        table,
        columns,
        operation: 'read',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // SQL INSERT
    const sqlInsert = line.match(/INSERT\s+INTO\s+['"`]?(\w+)['"`]?/i);
    if (sqlInsert) {
      const [, table] = sqlInsert;
      queries.push({
        table,
        columns: ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
    
    // SQL UPDATE
    const sqlUpdate = line.match(/UPDATE\s+['"`]?(\w+)['"`]?\s+SET/i);
    if (sqlUpdate) {
      const [, table] = sqlUpdate;
      queries.push({
        table,
        columns: ['*'],
        operation: 'write',
        file: relativePath,
        line: lineNum,
        functionName: currentFunction
      });
    }
  }
  
  return queries;
}

function analyzeFieldImpact(fieldSpec: string, allQueries: TableQuery[]): {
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
// MCP SERVER
// ============================================================================

async function main() {
  const workspacePath = process.env.DECA_WORKSPACE || process.cwd();
  
  console.error(`[DECA MCP Server] Starting in ${workspacePath}`);
  
  const watcher = new MigrationWatcher(workspacePath);
  
  const server = new Server(
    {
      name: 'deca-migration-watcher',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {}
      }
    }
  );

  // -------------------------------------------------------------------------
  // TOOLS
  // -------------------------------------------------------------------------
  
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'check_pending_migrations',
          description: 'Check if there are pending migrations that need impact analysis. Call this before making database schema changes.',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        },
        {
          name: 'analyze_field_impact',
          description: 'Analyze the impact of changing a database field. Use format: table.field or table.* for all fields.',
          inputSchema: {
            type: 'object',
            properties: {
              fieldSpec: {
                type: 'string',
                description: 'Field specification (e.g., users.email or users.*)'
              }
            },
            required: ['fieldSpec']
          }
        },
        {
          name: 'list_tables',
          description: 'List all database tables detected in the codebase with their usage statistics.',
          inputSchema: {
            type: 'object',
            properties: {}
          }
        },
        {
          name: 'mark_migration_analyzed',
          description: 'Mark a migration file as having been impact analyzed.',
          inputSchema: {
            type: 'object',
            properties: {
              filePath: {
                type: 'string',
                description: 'Path to the migration file'
              }
            },
            required: ['filePath']
          }
        },
        {
          name: 'migration_check',
          description: 'Check if text contains migration keywords that require impact analysis.',
          inputSchema: {
            type: 'object',
            properties: {
              text: {
                type: 'string',
                description: 'Text to check for migration keywords'
              }
            },
            required: ['text']
          }
        }
      ]
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    
    switch (name) {
      case 'check_pending_migrations': {
        const pending = watcher.getPendingMigrations();
        
        if (pending.length === 0) {
          return {
            content: [
              {
                type: 'text',
                text: '✅ No pending migrations. Safe to proceed.'
              }
            ]
          };
        }
        
        const details = pending.map(m => 
          `- ${m.path} (${m.action})\n  Tables: ${m.tables.join(', ') || 'unknown'}\n  Impact analyzed: ${m.impactAnalyzed ? 'Yes' : 'No'}`
        ).join('\n');
        
        const unanalyzed = pending.filter(m => !m.impactAnalyzed);
        
        return {
          content: [
            {
              type: 'text',
              text: `⚠️ ${pending.length} pending migration(s):\n\n${details}\n\n${
                unanalyzed.length > 0 
                  ? `🚨 ${unanalyzed.length} migration(s) need impact analysis!\nRun: analyze_field_impact for each affected table.` 
                  : '✅ All migrations have been analyzed.'
              }`
            }
          ]
        };
      }
      
      case 'analyze_field_impact': {
        const fieldSpec = (args as { fieldSpec: string }).fieldSpec;
        
        if (!fieldSpec || !fieldSpec.includes('.')) {
          return {
            content: [
              {
                type: 'text',
                text: '❌ Invalid field specification. Use format: table.field or table.*'
              }
            ]
          };
        }
        
        // Scan codebase
        const sourceFiles = findSourceFiles(workspacePath);
        const allQueries: TableQuery[] = [];
        
        for (const file of sourceFiles) {
          allQueries.push(...detectTableQueries(file, workspacePath));
        }
        
        const impact = analyzeFieldImpact(fieldSpec, allQueries);
        
        const riskEmoji: Record<string, string> = {
          low: '🟢',
          medium: '🟡',
          high: '🟠',
          critical: '🔴'
        };
        
        let output = `🗄️ Impact Analysis: ${fieldSpec}\n\n`;
        output += `${riskEmoji[impact.riskLevel]} Risk Level: ${impact.riskLevel.toUpperCase()}\n\n`;
        
        output += `📖 READ BY (${impact.readBy.length} locations):\n`;
        for (const r of impact.readBy.slice(0, 10)) {
          output += `   ├── ${r.function}() in ${r.file}:${r.line}\n`;
        }
        if (impact.readBy.length > 10) {
          output += `   └── ... and ${impact.readBy.length - 10} more\n`;
        }
        
        output += `\n✏️ WRITTEN BY (${impact.writtenBy.length} locations):\n`;
        for (const w of impact.writtenBy.slice(0, 10)) {
          output += `   ├── ${w.function}() in ${w.file}:${w.line}\n`;
        }
        if (impact.writtenBy.length > 10) {
          output += `   └── ... and ${impact.writtenBy.length - 10} more\n`;
        }
        
        output += `\n📁 AFFECTED FILES (${impact.affectedFiles.length}):\n`;
        for (const f of impact.affectedFiles.slice(0, 10)) {
          output += `   ├── ${f}\n`;
        }
        if (impact.affectedFiles.length > 10) {
          output += `   └── ... and ${impact.affectedFiles.length - 10} more\n`;
        }
        
        if (impact.riskLevel === 'high' || impact.riskLevel === 'critical') {
          output += `\n⚠️ MIGRATION ADVICE:\n`;
          output += `   This is a ${impact.riskLevel}-risk change. Consider:\n`;
          output += `   1. Add new field, dual-write to both\n`;
          output += `   2. Update all reads to use new field\n`;
          output += `   3. Remove old field\n`;
        }
        
        return {
          content: [
            {
              type: 'text',
              text: output
            }
          ]
        };
      }
      
      case 'list_tables': {
        const sourceFiles = findSourceFiles(workspacePath);
        const allQueries: TableQuery[] = [];
        
        for (const file of sourceFiles) {
          allQueries.push(...detectTableQueries(file, workspacePath));
        }
        
        const byTable = new Map<string, { reads: number; writes: number; files: Set<string> }>();
        
        for (const q of allQueries) {
          if (!byTable.has(q.table)) {
            byTable.set(q.table, { reads: 0, writes: 0, files: new Set() });
          }
          const stats = byTable.get(q.table)!;
          if (q.operation === 'read') stats.reads++;
          else stats.writes++;
          stats.files.add(q.file);
        }
        
        let output = `📊 Database Tables Detected\n\n`;
        output += `Found ${byTable.size} tables:\n\n`;
        
        for (const [table, stats] of byTable) {
          output += `📦 ${table}\n`;
          output += `   Reads: ${stats.reads} | Writes: ${stats.writes}\n`;
          output += `   Files: ${[...stats.files].slice(0, 3).join(', ')}${stats.files.size > 3 ? ` (+${stats.files.size - 3} more)` : ''}\n\n`;
        }
        
        return {
          content: [
            {
              type: 'text',
              text: output
            }
          ]
        };
      }
      
      case 'mark_migration_analyzed': {
        const filePath = (args as { filePath: string }).filePath;
        const success = watcher.markAsAnalyzed(filePath);
        
        return {
          content: [
            {
              type: 'text',
              text: success 
                ? `✅ Migration ${filePath} marked as analyzed.`
                : `❌ Migration ${filePath} not found in pending list.`
            }
          ]
        };
      }
      
      case 'migration_check': {
        const text = (args as { text: string }).text;
        
        const triggers: string[] = [];
        
        // Check for migration keywords
        for (const pattern of MIGRATION_KEYWORDS) {
          if (pattern.test(text)) {
            const match = text.match(pattern);
            if (match) triggers.push(match[0]);
          }
        }
        
        // Check for trigger words
        const triggerWords = ['rename', 'change field', 'update column', 'add field', 'new column', 
                            'extend schema', 'remove', 'delete field', 'drop column', 'migrate', 
                            'migration', 'schema change'];
        
        for (const word of triggerWords) {
          if (text.toLowerCase().includes(word)) {
            triggers.push(word);
          }
        }
        
        if (triggers.length === 0) {
          return {
            content: [
              {
                type: 'text',
                text: '✅ No migration keywords detected. Safe to proceed.'
              }
            ]
          };
        }
        
        return {
          content: [
            {
              type: 'text',
              text: `🚨 MIGRATION ALERT!\n\nDetected keywords: ${triggers.join(', ')}\n\n⚠️ Before proceeding, run:\n   analyze_field_impact <table>.<field>\n\nThis will show you all locations that read/write this field and the risk level of the change.`
            }
          ]
        };
      }
      
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  });

  // -------------------------------------------------------------------------
  // RESOURCES
  // -------------------------------------------------------------------------
  
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return {
      resources: [
        {
          uri: 'deca://migrations/pending',
          name: 'Pending Migrations',
          description: 'List of migration files that need impact analysis',
          mimeType: 'application/json'
        },
        {
          uri: 'deca://tables/usage',
          name: 'Table Usage',
          description: 'Database table usage statistics from codebase analysis',
          mimeType: 'application/json'
        }
      ]
    };
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;
    
    switch (uri) {
      case 'deca://migrations/pending': {
        const pending = watcher.getPendingMigrations();
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(pending, null, 2)
            }
          ]
        };
      }
      
      case 'deca://tables/usage': {
        const sourceFiles = findSourceFiles(workspacePath);
        const allQueries: TableQuery[] = [];
        
        for (const file of sourceFiles) {
          allQueries.push(...detectTableQueries(file, workspacePath));
        }
        
        const byTable: Record<string, { reads: number; writes: number; files: string[] }> = {};
        
        for (const q of allQueries) {
          if (!byTable[q.table]) {
            byTable[q.table] = { reads: 0, writes: 0, files: [] };
          }
          if (q.operation === 'read') byTable[q.table].reads++;
          else byTable[q.table].writes++;
          if (!byTable[q.table].files.includes(q.file)) {
            byTable[q.table].files.push(q.file);
          }
        }
        
        return {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(byTable, null, 2)
            }
          ]
        };
      }
      
      default:
        throw new Error(`Unknown resource: ${uri}`);
    }
  });

  // -------------------------------------------------------------------------
  // START SERVER
  // -------------------------------------------------------------------------
  
  // Start the file watcher
  watcher.start((info) => {
    console.error(`[DECA Watcher] Migration detected: ${info.path} (${info.action})`);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('[DECA MCP Server] Server started and listening');
  
  // Handle shutdown
  process.on('SIGINT', () => {
    console.error('[DECA MCP Server] Shutting down...');
    watcher.stop();
    process.exit(0);
  });
}

main().catch(console.error);

