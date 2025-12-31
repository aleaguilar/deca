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

// Domain modules
import { MIGRATION_KEYWORDS, MigrationInfo } from './types.js';
import { MigrationWatcher } from './watcher.js';
import { findSourceFiles } from './io.js';
import { collectAllQueries } from './table-detection.js';
import { 
  analyzeFieldImpact, 
  getTableUsageStats, 
  formatImpactAnalysis, 
  formatTableUsage 
} from './impact-analysis.js';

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
  
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'check_pending_migrations',
        description: 'Check if there are pending migrations that need impact analysis.',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'analyze_field_impact',
        description: 'Analyze the impact of changing a database field. Use format: table.field',
        inputSchema: {
          type: 'object',
          properties: {
            fieldSpec: { type: 'string', description: 'Field specification (e.g., users.email)' }
          },
          required: ['fieldSpec']
        }
      },
      {
        name: 'list_tables',
        description: 'List all database tables detected in the codebase.',
        inputSchema: { type: 'object', properties: {} }
      },
      {
        name: 'mark_migration_analyzed',
        description: 'Mark a migration file as having been impact analyzed.',
        inputSchema: {
          type: 'object',
          properties: {
            filePath: { type: 'string', description: 'Path to the migration file' }
          },
          required: ['filePath']
        }
      },
      {
        name: 'migration_check',
        description: 'Check if text contains migration keywords.',
        inputSchema: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'Text to check for migration keywords' }
          },
          required: ['text']
        }
      }
    ]
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    
    switch (name) {
      case 'check_pending_migrations':
        return handleCheckPendingMigrations(watcher);
      
      case 'analyze_field_impact':
        return handleAnalyzeFieldImpact(args as { fieldSpec: string }, workspacePath);
      
      case 'list_tables':
        return handleListTables(workspacePath);
      
      case 'mark_migration_analyzed':
        return handleMarkMigrationAnalyzed(args as { filePath: string }, watcher);
      
      case 'migration_check':
        return handleMigrationCheck(args as { text: string });
      
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  });

  // -------------------------------------------------------------------------
  // RESOURCES
  // -------------------------------------------------------------------------
  
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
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
        description: 'Database table usage statistics',
        mimeType: 'application/json'
      }
    ]
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;
    
    switch (uri) {
      case 'deca://migrations/pending':
        return handlePendingMigrationsResource(watcher, uri);
      
      case 'deca://tables/usage':
        return handleTableUsageResource(workspacePath, uri);
      
      default:
        throw new Error(`Unknown resource: ${uri}`);
    }
  });

  // -------------------------------------------------------------------------
  // START SERVER
  // -------------------------------------------------------------------------
  
  watcher.start((info: MigrationInfo) => {
    console.error(`[DECA Watcher] Migration detected: ${info.path} (${info.action})`);
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('[DECA MCP Server] Server started and listening');
  
  process.on('SIGINT', () => {
    console.error('[DECA MCP Server] Shutting down...');
    watcher.stop();
    process.exit(0);
  });
}

// ============================================================================
// TOOL HANDLERS
// ============================================================================

function handleCheckPendingMigrations(watcher: MigrationWatcher) {
  const pending = watcher.getPendingMigrations();
  
  if (pending.length === 0) {
    return { content: [{ type: 'text', text: '✅ No pending migrations. Safe to proceed.' }] };
  }
  
  const details = pending.map((m: MigrationInfo) => 
    `- ${m.path} (${m.action})\n  Tables: ${m.tables.join(', ') || 'unknown'}\n  Impact analyzed: ${m.impactAnalyzed ? 'Yes' : 'No'}`
  ).join('\n');
  
  const unanalyzed = pending.filter((m: MigrationInfo) => !m.impactAnalyzed);
  const statusMsg = unanalyzed.length > 0 
    ? `🚨 ${unanalyzed.length} migration(s) need impact analysis!`
    : '✅ All migrations have been analyzed.';
  
  return {
    content: [{
      type: 'text',
      text: `⚠️ ${pending.length} pending migration(s):\n\n${details}\n\n${statusMsg}`
    }]
  };
}

function handleAnalyzeFieldImpact(args: { fieldSpec: string }, workspacePath: string) {
  const { fieldSpec } = args;
  
  if (!fieldSpec || !fieldSpec.includes('.')) {
    return {
      content: [{ type: 'text', text: '❌ Invalid field specification. Use format: table.field' }]
    };
  }
  
  const sourceFiles = findSourceFiles(workspacePath);
  const allQueries = collectAllQueries(sourceFiles, workspacePath);
  const impact = analyzeFieldImpact(fieldSpec, allQueries);
  
  return { content: [{ type: 'text', text: formatImpactAnalysis(impact) }] };
}

function handleListTables(workspacePath: string) {
  const sourceFiles = findSourceFiles(workspacePath);
  const allQueries = collectAllQueries(sourceFiles, workspacePath);
  const byTable = getTableUsageStats(allQueries);
  
  return { content: [{ type: 'text', text: formatTableUsage(byTable) }] };
}

function handleMarkMigrationAnalyzed(args: { filePath: string }, watcher: MigrationWatcher) {
  const success = watcher.markAsAnalyzed(args.filePath);
  
  return {
    content: [{
      type: 'text',
      text: success 
        ? `✅ Migration ${args.filePath} marked as analyzed.`
        : `❌ Migration ${args.filePath} not found in pending list.`
    }]
  };
}

function handleMigrationCheck(args: { text: string }) {
  const triggers: string[] = [];
  
  // Check migration keywords
  for (const pattern of MIGRATION_KEYWORDS) {
    if (pattern.test(args.text)) {
      const match = args.text.match(pattern);
      if (match) triggers.push(match[0]);
    }
  }
  
  // Check trigger words
  const triggerWords = [
    'rename', 'change field', 'update column', 'add field', 'new column',
    'extend schema', 'remove', 'delete field', 'drop column', 'migrate',
    'migration', 'schema change'
  ];
  
  for (const word of triggerWords) {
    if (args.text.toLowerCase().includes(word)) {
      triggers.push(word);
    }
  }
  
  if (triggers.length === 0) {
    return { content: [{ type: 'text', text: '✅ No migration keywords detected.' }] };
  }
  
  return {
    content: [{
      type: 'text',
      text: `🚨 MIGRATION ALERT!\n\nDetected: ${triggers.join(', ')}\n\n⚠️ Run: analyze_field_impact <table>.<field>`
    }]
  };
}

// ============================================================================
// RESOURCE HANDLERS
// ============================================================================

function handlePendingMigrationsResource(watcher: MigrationWatcher, uri: string) {
  const pending = watcher.getPendingMigrations();
  return {
    contents: [{
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(pending, null, 2)
    }]
  };
}

function handleTableUsageResource(workspacePath: string, uri: string) {
  const sourceFiles = findSourceFiles(workspacePath);
  const allQueries = collectAllQueries(sourceFiles, workspacePath);
  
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
    contents: [{
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(byTable, null, 2)
    }]
  };
}

// ============================================================================
// ENTRY POINT
// ============================================================================

main().catch(console.error);
