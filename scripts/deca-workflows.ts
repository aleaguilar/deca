#!/usr/bin/env npx ts-node

/**
 * DECA Workflow Diagram Generator
 * 
 * SOURCE OF TRUTH: CODEBASE_INDEX.yaml (master ledger)
 * 
 * Generates visual workflow diagrams showing:
 * - Pages → APIs → RPC/Edge → Tables
 * - Full context at each node
 * - Navigation and action edges
 * 
 * Usage:
 *   npx ts-node scripts/deca-workflows.ts [options]
 * 
 * Options:
 *   --index <path>     Path to CODEBASE_INDEX.yaml (default: ./CODEBASE_INDEX.yaml)
 *   --output <format>  Output format: mermaid|html|pdf (default: mermaid)
 *   --start <route>    Starting route (default: auto-detect)
 *   --depth <n>        Max depth to traverse (default: 10)
 *   --interactive      Launch interactive mode to select starting point
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

// ============================================================================
// TYPES
// ============================================================================

interface PageContext {
  route: string;
  module: string;
  modulePath: string;
  type: 'page' | 'api';
  description?: string;
  
  // Data Layer
  tables: { reads: string[]; writes: string[] };
  api_routes: { consumes: string[]; provides: string[] };
  rpc_functions: string[];
  edge_functions: string[];
  
  // Logic
  stores: { uses: string[]; defines: string[] };
  query_keys: { uses: string[]; defines: string[] };
  
  // Navigation
  navigates_to: string[];
  permissions: { requires: string[]; defines: string[] };
}

interface WorkflowEdge {
  from: string;
  to: string;
  label: string;
  type: 'navigation' | 'action';
}

interface WorkflowGraph {
  nodes: Map<string, PageContext>;
  edges: WorkflowEdge[];
  startRoute: string;
}

// ============================================================================
// SECURITY UTILITIES
// ============================================================================

/**
 * Escape HTML special characters to prevent XSS in generated HTML.
 * Used for defense-in-depth when inserting dynamic content.
 */
function escapeHtml(str: string): string {
  const htmlEscapes: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };
  return str.replace(/[&<>"']/g, char => htmlEscapes[char]);
}

function sanitizePath(value: string): string {
  if (!value) return value;
  const normalized = value.replace(/\\/g, '/');
  const workspaceRoot = process.cwd().replace(/\\/g, '/');
  if (normalized.startsWith(workspaceRoot)) {
    const suffix = normalized.slice(workspaceRoot.length);
    return `<LOCAL_PATH>${suffix || ''}`;
  }
  const redactedUsers = normalized.replace(/\/Users\/[^/]+/g, '/Users/<REDACTED_USER>');
  return redactedUsers.replace(/Users-[^-]+-/g, 'Users-<REDACTED_USER>-');
}

// CODEBASE_INDEX.yaml structure
interface CodebaseIndex {
  meta?: {
    project?: string;
    type?: string;
    generated_at?: string;
  };
  pages?: Array<{
    route: string;
    file?: string;
    files?: string[];
    manifest?: string;
    description?: string;
    navigates_to?: string[];
    api_consumes?: string[];
    stores_uses?: string[];
    permissions?: string[];
    tables_reads?: string[];
    tables_writes?: string[];
    rpc_functions?: string[];
    edge_functions?: string[];
  }>;
  api_endpoints?: Record<string, {
    called_from?: string[];
    tables_reads?: string[];
    tables_writes?: string[];
    rpc_functions?: string[];
    edge_functions?: string[];
    permissions?: string[];
    description?: string;
  }>;
  stores?: Array<{
    path: string;
    type?: string;
    exports?: string[];
    state?: string[];
    actions?: string[];
  }>;
  store_usage?: Record<string, {
    used_by?: string[];
  }>;
  // Module-based structure (alternative format)
  modules?: Record<string, {
    data_layer?: {
      tables?: { reads?: string[]; writes?: string[] };
      api_routes?: { consumes?: string[]; provides?: string[] };
      rpc_functions?: string[];
      edge_functions?: string[];
    };
    logic?: {
      stores?: { uses?: string[]; defines?: string[] };
      query_keys?: { uses?: string[]; defines?: string[] };
    };
    navigation?: {
      page_routes?: { defines?: string[]; navigates_to?: string[] };
      permissions?: { requires?: string[]; defines?: string[] };
    };
  }>;
}

// ============================================================================
// YAML PARSER (simple, no external deps)
// ============================================================================

function parseYaml(content: string): any {
  const lines = content.split('\n');
  const result: any = {};
  const stack: { obj: any; indent: number; key: string }[] = [{ obj: result, indent: -1, key: '' }];
  
  // First pass: identify which keys have array children
  const arrayKeys = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('- ') && i > 0) {
      const currentIndent = line.search(/\S/);
      for (let j = i - 1; j >= 0; j--) {
        const prevLine = lines[j];
        const prevTrimmed = prevLine.trim();
        if (prevTrimmed && !prevTrimmed.startsWith('#')) {
          const prevIndent = prevLine.search(/\S/);
          if (prevIndent < currentIndent && prevTrimmed.endsWith(':')) {
            arrayKeys.add(`${j}:${prevTrimmed.slice(0, -1)}`);
            break;
          }
        }
      }
    }
  }
  
  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const line = lines[lineNum];
    const trimmed = line.trim();
    
    if (!trimmed || trimmed.startsWith('#')) continue;
    
    const indent = line.search(/\S/);
    
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    
    const parent = stack[stack.length - 1].obj;
    
    // Array item
    if (trimmed.startsWith('- ')) {
      const itemContent = trimmed.slice(2).trim();
      const parentKey = stack[stack.length - 1].key;
      
      if (!Array.isArray(parent[parentKey])) {
        parent[parentKey] = [];
      }
      
      if (itemContent.includes(':')) {
        const obj: any = {};
        const [key, ...valueParts] = itemContent.split(':');
        const value = valueParts.join(':').trim();
        if (value) {
          obj[key.trim()] = parseValue(value);
        } else {
          obj[key.trim()] = {};
        }
        parent[parentKey].push(obj);
        stack.push({ obj: obj, indent: indent, key: key.trim() });
      } else {
        parent[parentKey].push(parseValue(itemContent));
      }
      continue;
    }
    
    // Key-value pair
    const colonIndex = trimmed.indexOf(':');
    if (colonIndex > 0) {
      const key = trimmed.slice(0, colonIndex).trim();
      const value = trimmed.slice(colonIndex + 1).trim();
      const isArrayKey = arrayKeys.has(`${lineNum}:${key}`);
      
      if (value === '' || value === '|' || value === '>') {
        if (isArrayKey) {
          parent[key] = [];
        } else {
          parent[key] = {};
        }
        stack.push({ obj: parent, indent: indent, key: key });
      } else {
        parent[key] = parseValue(value);
      }
    }
  }
  
  return result;
}

function parseValue(value: string): any {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+$/.test(value)) return parseInt(value, 10);
  if (/^-?\d+\.\d+$/.test(value)) return parseFloat(value);
  
  // Handle inline arrays [a, b, c]
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1);
    if (!inner.trim()) return [];
    return inner.split(',').map(s => {
      const trimmed = s.trim();
      if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
          (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1);
      }
      return parseValue(trimmed);
    });
  }
  
  // Remove quotes
  if ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  
  return value;
}

// ============================================================================
// INDEX LOADING
// ============================================================================

function loadCodebaseIndex(indexPath: string): CodebaseIndex {
  if (!fs.existsSync(indexPath)) {
    console.error(`   ❌ CODEBASE_INDEX.yaml not found at: ${sanitizePath(indexPath)}`);
    console.error(`   Run 'npm run deca:reconcile' first to generate it.`);
    process.exit(1);
  }
  
  const content = fs.readFileSync(indexPath, 'utf-8');
  return parseYaml(content) as CodebaseIndex;
}

// ============================================================================
// CONTEXT EXTRACTION FROM INDEX
// ============================================================================

function extractContextsFromIndex(index: CodebaseIndex): PageContext[] {
  const contexts: PageContext[] = [];
  
  // Extract from pages section
  if (index.pages) {
    for (const page of index.pages) {
      const pageFile = page.file || '';
      const pageFiles = page.files || [];
      const consumedApis: string[] = page.api_consumes || [];
      
      // Check api_endpoints for reverse mapping
      if (index.api_endpoints) {
        for (const [endpoint, info] of Object.entries(index.api_endpoints)) {
          if (info.called_from?.some(f => 
            pageFile.includes(f) || 
            pageFiles.some(pf => f.includes(path.basename(pf)))
          )) {
            if (!consumedApis.includes(endpoint)) {
              consumedApis.push(endpoint);
            }
          }
        }
      }
      
      // Build store usage
      const storesUsed: string[] = page.stores_uses || [];
      if (index.store_usage) {
        for (const [storePath, usage] of Object.entries(index.store_usage)) {
          const storeName = path.basename(storePath, '.ts').replace('Store', '');
          if (usage.used_by?.some(f => 
            pageFile.includes(f) || 
            pageFiles.some(pf => f.includes(path.basename(pf)))
          )) {
            if (!storesUsed.includes(storeName)) {
              storesUsed.push(storeName);
            }
          }
        }
      }
      
      contexts.push({
        route: page.route,
        module: sanitizePath(page.file || page.files?.[0] || page.route),
        modulePath: sanitizePath(page.file || ''),
        type: 'page',
        description: page.description,
        tables: {
          reads: page.tables_reads || [],
          writes: page.tables_writes || []
        },
        api_routes: {
          consumes: consumedApis,
          provides: []
        },
        rpc_functions: page.rpc_functions || [],
        edge_functions: page.edge_functions || [],
        stores: {
          uses: storesUsed,
          defines: []
        },
        query_keys: { uses: [], defines: [] },
        navigates_to: page.navigates_to || [],
        permissions: {
          requires: page.permissions || [],
          defines: []
        }
      });
    }
  }
  
  // Extract from api_endpoints section
  if (index.api_endpoints) {
    for (const [endpoint, info] of Object.entries(index.api_endpoints)) {
      contexts.push({
        route: endpoint,
        module: 'api',
        modulePath: '',
        type: 'api',
        description: info.description,
        tables: {
          reads: info.tables_reads || [],
          writes: info.tables_writes || []
        },
        api_routes: {
          consumes: [],
          provides: [endpoint]
        },
        rpc_functions: info.rpc_functions || [],
        edge_functions: info.edge_functions || [],
        stores: { uses: [], defines: [] },
        query_keys: { uses: [], defines: [] },
        navigates_to: [],
        permissions: {
          requires: info.permissions || [],
          defines: []
        }
      });
    }
  }
  
  // Extract from modules section (alternative format)
  if (index.modules) {
    for (const [moduleName, moduleData] of Object.entries(index.modules)) {
      const safeModuleName = sanitizePath(moduleName);
      const routes = moduleData.navigation?.page_routes?.defines || [];
      const providedApis = moduleData.data_layer?.api_routes?.provides || [];
      
      for (const route of routes) {
        // Check if already exists from pages section
        if (contexts.find(c => c.route === route)) continue;
        
        contexts.push({
          route,
          module: safeModuleName,
          modulePath: '',
          type: 'page',
          tables: {
            reads: moduleData.data_layer?.tables?.reads || [],
            writes: moduleData.data_layer?.tables?.writes || []
          },
          api_routes: {
            consumes: moduleData.data_layer?.api_routes?.consumes || [],
            provides: providedApis
          },
          rpc_functions: moduleData.data_layer?.rpc_functions || [],
          edge_functions: moduleData.data_layer?.edge_functions || [],
          stores: {
            uses: moduleData.logic?.stores?.uses || [],
            defines: moduleData.logic?.stores?.defines || []
          },
          query_keys: {
            uses: moduleData.logic?.query_keys?.uses || [],
            defines: moduleData.logic?.query_keys?.defines || []
          },
          navigates_to: moduleData.navigation?.page_routes?.navigates_to || [],
          permissions: {
            requires: moduleData.navigation?.permissions?.requires || [],
            defines: moduleData.navigation?.permissions?.defines || []
          }
        });
      }
      
      // Create API contexts from provided APIs
      for (const api of providedApis) {
        if (!contexts.find(c => c.route === api)) {
          contexts.push({
            route: api,
            module: safeModuleName,
            modulePath: '',
            type: 'api',
            tables: {
              reads: moduleData.data_layer?.tables?.reads || [],
              writes: moduleData.data_layer?.tables?.writes || []
            },
            api_routes: {
              consumes: [],
              provides: [api]
            },
            rpc_functions: moduleData.data_layer?.rpc_functions || [],
            edge_functions: moduleData.data_layer?.edge_functions || [],
            stores: { uses: [], defines: [] },
            query_keys: { uses: [], defines: [] },
            navigates_to: [],
            permissions: {
              requires: moduleData.navigation?.permissions?.requires || [],
              defines: []
            }
          });
        }
      }
    }
  }
  
  return contexts;
}

// ============================================================================
// GRAPH BUILDING
// ============================================================================

function normalizeRoute(route: string): string {
  return route.replace(/\/+$/, '').replace(/^\/+/, '/') || '/';
}

function buildWorkflowGraph(contexts: PageContext[], startRoute: string): WorkflowGraph {
  const nodes = new Map<string, PageContext>();
  const edges: WorkflowEdge[] = [];
  const visited = new Set<string>();
  
  const pageContexts = contexts.filter(c => c.type === 'page');
  const apiContexts = contexts.filter(c => c.type === 'api');
  
  const routeIndex = new Map<string, PageContext>();
  for (const ctx of pageContexts) {
    routeIndex.set(ctx.route, ctx);
    routeIndex.set(normalizeRoute(ctx.route), ctx);
  }
  
  const apiIndex = new Map<string, PageContext>();
  for (const ctx of apiContexts) {
    apiIndex.set(ctx.route, ctx);
  }
  
  function findBestMatch(target: string): PageContext | undefined {
    if (routeIndex.has(target)) return routeIndex.get(target);
    const normalized = normalizeRoute(target);
    if (routeIndex.has(normalized)) return routeIndex.get(normalized);
    
    for (const [route, ctx] of routeIndex) {
      if (target.startsWith(route) || route.startsWith(target)) {
        return ctx;
      }
      const targetPattern = target.replace(/\{[^}]+\}/g, '[^/]+').replace(/:[^/]+/g, '[^/]+');
      const routePattern = route.replace(/\{[^}]+\}/g, '[^/]+').replace(/:[^/]+/g, '[^/]+');
      try {
        if (new RegExp(`^${targetPattern}$`).test(route) || 
            new RegExp(`^${routePattern}$`).test(target)) {
          return ctx;
        }
      } catch {
        // Invalid regex pattern - skip this route match attempt
      }
    }
    return undefined;
  }
  
  function findApiMatch(apiRoute: string): PageContext | undefined {
    if (typeof apiRoute !== 'string') return undefined;
    if (apiIndex.has(apiRoute)) return apiIndex.get(apiRoute);
    
    const normalized = apiRoute.replace(/\{[^}]+\}/g, '{param}').replace(/:[^/]+/g, ':param');
    for (const [route, ctx] of apiIndex) {
      const routeNorm = route.replace(/\{[^}]+\}/g, '{param}').replace(/:[^/]+/g, ':param');
      if (routeNorm === normalized) return ctx;
    }
    return undefined;
  }
  
  function createExternalApiContext(apiRoute: string): PageContext {
    const parts = apiRoute.split(' ');
    const method = parts[0];
    const endpoint = parts.slice(1).join(' ');
    
    const pathParts = endpoint.split('/').filter(p => p && !p.startsWith('{') && !p.startsWith(':') && p !== 'api' && p !== 'v1');
    const resource = pathParts[pathParts.length - 1] || 'data';
    
    let reads: string[] = [];
    let writes: string[] = [];
    
    if (method === 'GET') reads = [resource];
    else if (method === 'POST') { reads = [resource]; writes = [resource]; }
    else if (method === 'PUT' || method === 'PATCH') { reads = [resource]; writes = [resource]; }
    else if (method === 'DELETE') writes = [resource];
    
    return {
      route: apiRoute,
      module: 'external',
      modulePath: '',
      type: 'api',
      tables: { reads, writes },
      api_routes: { consumes: [], provides: [apiRoute] },
      rpc_functions: [],
      edge_functions: [],
      stores: { uses: [], defines: [] },
      query_keys: { uses: [], defines: [] },
      navigates_to: [],
      permissions: { requires: [], defines: [] }
    };
  }
  
  const startCtx = findBestMatch(startRoute);
  if (!startCtx) {
    console.log(`   ⚠️  Starting route "${startRoute}" not found`);
    console.log(`   Available: ${Array.from(routeIndex.keys()).slice(0, 10).join(', ')}...`);
    if (pageContexts.length > 0) {
      nodes.set(pageContexts[0].route, pageContexts[0]);
    }
    return { nodes, edges, startRoute };
  }
  
  const queue: string[] = [startCtx.route];
  
  while (queue.length > 0) {
    const currentRoute = queue.shift()!;
    if (visited.has(currentRoute)) continue;
    visited.add(currentRoute);
    
    let ctx = routeIndex.get(currentRoute) || apiIndex.get(currentRoute) || nodes.get(currentRoute);
    if (!ctx) continue;
    
    nodes.set(currentRoute, ctx);
    
    // Navigation edges
    for (const targetRoute of ctx.navigates_to) {
      const targetCtx = findBestMatch(targetRoute);
      if (targetCtx) {
        edges.push({ from: currentRoute, to: targetCtx.route, label: `Go to ${targetRoute}`, type: 'navigation' });
        if (!visited.has(targetCtx.route)) queue.push(targetCtx.route);
      }
    }
    
    // API edges
    for (const apiRoute of ctx.api_routes.consumes) {
      if (typeof apiRoute !== 'string') continue;
      let apiCtx = findApiMatch(apiRoute);
      if (!apiCtx) {
        apiCtx = createExternalApiContext(apiRoute);
        apiIndex.set(apiRoute, apiCtx);
      }
      if (!nodes.has(apiCtx.route)) nodes.set(apiCtx.route, apiCtx);
      
      const method = apiRoute.split(' ')[0];
      let label = apiRoute;
      if (method === 'GET') label = `📥 Fetch`;
      else if (method === 'POST') label = `📤 Create`;
      else if (method === 'PUT' || method === 'PATCH') label = `✏️ Update`;
      else if (method === 'DELETE') label = `🗑️ Delete`;
      
      edges.push({ from: currentRoute, to: apiCtx.route, label, type: 'action' });
      if (!visited.has(apiCtx.route)) queue.push(apiCtx.route);
    }
    
    // RPC nodes
    for (const rpc of ctx.rpc_functions) {
      const rpcNode = `[RPC] ${rpc}`;
      if (!nodes.has(rpcNode)) {
        nodes.set(rpcNode, {
          route: rpcNode, module: 'supabase', modulePath: '', type: 'api',
          tables: { reads: [], writes: [] }, api_routes: { consumes: [], provides: [] },
          rpc_functions: [rpc], edge_functions: [], stores: { uses: [], defines: [] },
          query_keys: { uses: [], defines: [] }, navigates_to: [], permissions: { requires: [], defines: [] }
        });
      }
      edges.push({ from: currentRoute, to: rpcNode, label: `⚙️ RPC`, type: 'action' });
    }
    
    // Edge function nodes
    for (const edgeFn of ctx.edge_functions) {
      const edgeNode = `[Edge] ${edgeFn}`;
      if (!nodes.has(edgeNode)) {
        nodes.set(edgeNode, {
          route: edgeNode, module: 'supabase', modulePath: '', type: 'api',
          tables: { reads: [], writes: [] }, api_routes: { consumes: [], provides: [] },
          rpc_functions: [], edge_functions: [edgeFn], stores: { uses: [], defines: [] },
          query_keys: { uses: [], defines: [] }, navigates_to: [], permissions: { requires: [], defines: [] }
        });
      }
      edges.push({ from: currentRoute, to: edgeNode, label: `☁️ Edge`, type: 'action' });
    }
    
    // Table nodes (from APIs only)
    if (ctx.type === 'api') {
      for (const table of ctx.tables.reads) {
        const tableNode = `[Table] ${table}`;
        if (!nodes.has(tableNode)) {
          nodes.set(tableNode, {
            route: tableNode, module: 'database', modulePath: '', type: 'api',
            tables: { reads: [table], writes: [] }, api_routes: { consumes: [], provides: [] },
            rpc_functions: [], edge_functions: [], stores: { uses: [], defines: [] },
            query_keys: { uses: [], defines: [] }, navigates_to: [], permissions: { requires: [], defines: [] }
          });
        }
        edges.push({ from: currentRoute, to: tableNode, label: `📖 Read`, type: 'action' });
      }
      
      for (const table of ctx.tables.writes) {
        const tableNode = `[Table] ${table}`;
        if (!nodes.has(tableNode)) {
          nodes.set(tableNode, {
            route: tableNode, module: 'database', modulePath: '', type: 'api',
            tables: { reads: [], writes: [table] }, api_routes: { consumes: [], provides: [] },
            rpc_functions: [], edge_functions: [], stores: { uses: [], defines: [] },
            query_keys: { uses: [], defines: [] }, navigates_to: [], permissions: { requires: [], defines: [] }
          });
        }
        edges.push({ from: currentRoute, to: tableNode, label: `✏️ Write`, type: 'action' });
      }
    }
  }
  
  return { nodes, edges, startRoute };
}

// ============================================================================
// DIAGRAM GENERATION
// ============================================================================

function getRouteIcon(route: string, ctx: PageContext): string {
  if (ctx.type === 'api') {
    if (route.startsWith('GET ')) return '📥';
    if (route.startsWith('POST ')) return '📤';
    if (route.startsWith('PUT ') || route.startsWith('PATCH ')) return '✏️';
    if (route.startsWith('DELETE ')) return '🗑️';
    if (route.startsWith('[RPC]')) return '⚙️';
    if (route.startsWith('[Edge]')) return '☁️';
    if (route.startsWith('[Table]')) return '🗄️';
    return '🔌';
  }
  
  if (route === '/' || route === '/home') return '🏠';
  if (route.includes('login') || route.includes('auth')) return '🔐';
  if (route.includes('dashboard')) return '📊';
  if (route.includes('settings')) return '⚙️';
  if (route.includes('user')) return '👤';
  if (route.includes('order')) return '📦';
  if (route.includes('product')) return '🛍️';
  if (route.includes('report')) return '📈';
  if (route.includes('admin')) return '👑';
  if (route.includes('customer')) return '👥';
  if (route.includes('shipment')) return '🚚';
  if (route.includes('pricing')) return '💰';
  if (route.includes('analytics')) return '📊';
  if (ctx.permissions.requires.length > 0) return '🔒';
  return '📄';
}

function formatContextBox(ctx: PageContext): string {
  const lines: string[] = ['───────────────────'];
  
  if (ctx.route.startsWith('[Table]')) {
    const tableName = ctx.route.replace('[Table] ', '');
    lines.push(`🗄️ ${tableName}`);
    lines.push(`📁 database`);
    lines.push('───────────────────');
    return lines.join('\\n');
  }
  
  if (ctx.type === 'api') {
    if (ctx.tables.reads.length > 0) lines.push(`📖 reads: [${ctx.tables.reads.slice(0, 3).join(', ')}${ctx.tables.reads.length > 3 ? '...' : ''}]`);
    if (ctx.tables.writes.length > 0) lines.push(`✏️ writes: [${ctx.tables.writes.slice(0, 3).join(', ')}${ctx.tables.writes.length > 3 ? '...' : ''}]`);
    if (ctx.rpc_functions.length > 0) lines.push(`⚙️ rpc: [${ctx.rpc_functions.join(', ')}]`);
    if (ctx.edge_functions.length > 0) lines.push(`☁️ edge: [${ctx.edge_functions.join(', ')}]`);
    if (ctx.permissions.requires.length > 0) lines.push(`🛡️ auth: [${ctx.permissions.requires.join(', ')}]`);
    if (ctx.module && !['external', 'supabase', 'database', 'api'].includes(ctx.module)) lines.push(`📁 ${ctx.module}`);
    else if (ctx.module === 'external') lines.push(`🌐 external`);
  } else {
    if (ctx.tables.reads.length > 0) lines.push(`📖 reads: [${ctx.tables.reads.slice(0, 3).join(', ')}${ctx.tables.reads.length > 3 ? '...' : ''}]`);
    if (ctx.tables.writes.length > 0) lines.push(`✏️ writes: [${ctx.tables.writes.slice(0, 3).join(', ')}${ctx.tables.writes.length > 3 ? '...' : ''}]`);
    if (ctx.api_routes.consumes.length > 0) lines.push(`🔌 api: [${ctx.api_routes.consumes.length} endpoints]`);
    if (ctx.rpc_functions.length > 0) lines.push(`⚙️ rpc: [${ctx.rpc_functions.join(', ')}]`);
    if (ctx.edge_functions.length > 0) lines.push(`☁️ edge: [${ctx.edge_functions.join(', ')}]`);
    if (ctx.stores.uses.length > 0) lines.push(`🏪 stores: [${ctx.stores.uses.join(', ')}]`);
    if (ctx.query_keys.uses.length > 0) lines.push(`🔑 queries: [${ctx.query_keys.uses.slice(0, 3).join(', ')}${ctx.query_keys.uses.length > 3 ? '...' : ''}]`);
    if (ctx.permissions.requires.length > 0) lines.push(`🛡️ perms: [${ctx.permissions.requires.join(', ')}]`);
    if (ctx.description) lines.push(`📝 ${ctx.description}`);
  }
  
  lines.push('───────────────────');
  return lines.join('\\n');
}

function generateMermaidDiagram(graph: WorkflowGraph): string {
  const lines: string[] = ['flowchart TD'];
  lines.push('');
  
  const nodeIds = new Map<string, string>();
  let nodeIndex = 0;
  
  for (const [route, ctx] of graph.nodes) {
    const nodeId = `N${nodeIndex++}`;
    nodeIds.set(route, nodeId);
    
    const icon = getRouteIcon(route, ctx);
    const safeName = route.replace(/[^a-zA-Z0-9]/g, '_');
    const contextBox = formatContextBox(ctx);
    
    lines.push(`    subgraph ${safeName}["${icon} ${route}"]`);
    lines.push(`        direction TB`);
    lines.push(`        ${nodeId}_route["${route}"]`);
    lines.push(`        ${nodeId}_ctx["${contextBox}"]`);
    lines.push(`    end`);
    lines.push('');
  }
  
  lines.push('    %% Navigation flows');
  for (const edge of graph.edges) {
    const fromSubgraph = edge.from.replace(/[^a-zA-Z0-9]/g, '_');
    const toSubgraph = edge.to.replace(/[^a-zA-Z0-9]/g, '_');
    
    if (edge.type === 'navigation') {
      if (nodeIds.has(edge.to)) lines.push(`    ${fromSubgraph} -->|"🖱️ ${edge.label}"| ${toSubgraph}`);
    } else {
      if (nodeIds.has(edge.to)) lines.push(`    ${fromSubgraph} -.->|"${edge.label}"| ${toSubgraph}`);
    }
  }
  
  lines.push('');
  lines.push('    %% Styling');
  
  const pageColors = ['#e8f5e9', '#e3f2fd', '#fce4ec', '#fff3e0', '#f3e5f5', '#e0f2f1', '#fff8e1', '#ede7f6'];
  const apiColors: Record<string, string> = {
    GET: '#e3f2fd', POST: '#e8f5e9', PUT: '#fff3e0', PATCH: '#fff3e0',
    DELETE: '#ffebee', RPC: '#f3e5f5', Edge: '#e0f7fa', Table: '#fafafa', default: '#f5f5f5'
  };
  
  let colorIndex = 0;
  for (const [route, ctx] of graph.nodes) {
    const safeName = route.replace(/[^a-zA-Z0-9]/g, '_');
    
    if (ctx.type === 'api') {
      let method = route.split(' ')[0] || 'default';
      if (route.startsWith('[RPC]')) method = 'RPC';
      if (route.startsWith('[Edge]')) method = 'Edge';
      if (route.startsWith('[Table]')) method = 'Table';
      
      const color = apiColors[method] || apiColors.default;
      const stroke = method === 'DELETE' ? '#f44336' : method === 'POST' ? '#4caf50' :
                     method === 'GET' ? '#2196f3' : method === 'PUT' || method === 'PATCH' ? '#ff9800' :
                     method === 'RPC' ? '#9c27b0' : method === 'Edge' ? '#00bcd4' :
                     method === 'Table' ? '#607d8b' : '#9e9e9e';
      lines.push(`    style ${safeName} fill:${color},stroke:${stroke},stroke-width:2px`);
    } else {
      const color = pageColors[colorIndex % pageColors.length];
      lines.push(`    style ${safeName} fill:${color}`);
      colorIndex++;
    }
  }
  
  return lines.join('\n');
}

function generateHtmlExplorer(graph: WorkflowGraph, index: CodebaseIndex): string {
  const mermaidCode = generateMermaidDiagram(graph);
  const projectName = index.meta?.project || 'DECA Workflow';
  
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName} - Workflow Explorer</title>
  <script src="https://cdn.jsdelivr.net/npm/mermaid/dist/mermaid.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
    .container { display: flex; height: 100vh; }
    .diagram-panel { flex: 1; overflow: auto; padding: 20px; background: white; }
    .sidebar { width: 350px; background: #1a1a2e; color: white; overflow-y: auto; }
    .sidebar-header { padding: 20px; background: #16213e; border-bottom: 1px solid #0f3460; }
    .sidebar-header h1 { font-size: 18px; margin-bottom: 5px; }
    .sidebar-header p { font-size: 12px; opacity: 0.7; }
    .source-info { padding: 10px 20px; background: #0f3460; font-size: 11px; color: #e94560; }
    .node-info { padding: 20px; }
    .node-info h2 { font-size: 16px; margin-bottom: 15px; color: #e94560; }
    .info-section { margin-bottom: 15px; }
    .info-section h3 { font-size: 12px; text-transform: uppercase; opacity: 0.6; margin-bottom: 8px; }
    .info-section ul { list-style: none; }
    .info-section li { padding: 4px 0; font-size: 13px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; margin: 2px; }
    .badge-read { background: #e3f2fd; color: #1565c0; }
    .badge-write { background: #fff3e0; color: #ef6c00; }
    .badge-api { background: #f3e5f5; color: #7b1fa2; }
    .badge-store { background: #e8f5e9; color: #2e7d32; }
    .badge-perm { background: #ffebee; color: #c62828; }
    #mermaid-diagram { min-height: 400px; }
    .controls { padding: 15px 20px; background: #0f3460; display: flex; gap: 10px; }
    .controls button { padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
    .btn-primary { background: #e94560; color: white; }
    .btn-secondary { background: #16213e; color: white; border: 1px solid #e94560; }
  </style>
</head>
<body>
  <div class="container">
    <div class="diagram-panel">
      <div id="mermaid-diagram"></div>
    </div>
    <div class="sidebar">
      <div class="sidebar-header">
        <h1>📊 ${projectName}</h1>
        <p>Workflow Explorer</p>
      </div>
      <div class="source-info">
        📖 Source: CODEBASE_INDEX.yaml (master ledger)
      </div>
      <div class="controls">
        <button class="btn-primary" onclick="exportPNG()">📷 PNG</button>
        <button class="btn-secondary" onclick="exportSVG()">📄 SVG</button>
      </div>
      <div class="node-info" id="node-details">
        <h2>Click a node to see details</h2>
        <p style="opacity: 0.6; font-size: 13px;">Pages → APIs → RPC/Edge → Tables</p>
      </div>
    </div>
  </div>

  <script>
    const nodeContexts = ${JSON.stringify(Object.fromEntries(graph.nodes))};
    
    // XSS prevention: escape HTML special characters
    function escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }
    
    mermaid.initialize({ startOnLoad: false, theme: 'default', flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis' } });
    
    async function renderDiagram() {
      const { svg } = await mermaid.render('diagram', \`${mermaidCode.replace(/`/g, '\\`')}\`);
      // Note: Mermaid SVG is trusted output from the library, not user input
      document.getElementById('mermaid-diagram').innerHTML = svg;
      document.querySelectorAll('.node').forEach(node => {
        node.style.cursor = 'pointer';
        node.addEventListener('click', () => showNodeDetails(node.textContent || ''));
      });
    }
    
    function showNodeDetails(nodeText) {
      const route = Object.keys(nodeContexts).find(r => nodeText.includes(r.replace(/[^a-zA-Z0-9/]/g, '')));
      if (!route) return;
      const ctx = nodeContexts[route];
      if (!ctx) return;
      
      // Use escapeHtml for all dynamic content to prevent XSS
      let html = \`<h2>\${escapeHtml(route)}</h2>\`;
      if (ctx.description) html += \`<p style="opacity: 0.7; margin-bottom: 15px;">\${escapeHtml(ctx.description)}</p>\`;
      
      if (ctx.type === 'page' && ctx.api_routes?.consumes?.length) {
        html += \`<div class="info-section"><h3>🔌 APIs</h3><ul>\`;
        ctx.api_routes.consumes.forEach(api => html += \`<li><span class="badge badge-api">\${escapeHtml(api)}</span></li>\`);
        html += \`</ul></div>\`;
      }
      if (ctx.stores?.uses?.length) {
        html += \`<div class="info-section"><h3>🏪 Stores</h3><ul>\`;
        ctx.stores.uses.forEach(s => html += \`<li><span class="badge badge-store">\${escapeHtml(s)}</span></li>\`);
        html += \`</ul></div>\`;
      }
      if (ctx.tables?.reads?.length) {
        html += \`<div class="info-section"><h3>📖 Tables Read</h3><ul>\`;
        ctx.tables.reads.forEach(t => html += \`<li><span class="badge badge-read">\${escapeHtml(t)}</span></li>\`);
        html += \`</ul></div>\`;
      }
      if (ctx.tables?.writes?.length) {
        html += \`<div class="info-section"><h3>✏️ Tables Written</h3><ul>\`;
        ctx.tables.writes.forEach(t => html += \`<li><span class="badge badge-write">\${escapeHtml(t)}</span></li>\`);
        html += \`</ul></div>\`;
      }
      if (ctx.permissions?.requires?.length) {
        html += \`<div class="info-section"><h3>🛡️ Permissions</h3><ul>\`;
        ctx.permissions.requires.forEach(p => html += \`<li><span class="badge badge-perm">\${escapeHtml(p)}</span></li>\`);
        html += \`</ul></div>\`;
      }
      
      document.getElementById('node-details').innerHTML = html;
    }
    
    function exportPNG() {
      const svg = document.querySelector('#mermaid-diagram svg');
      const svgData = new XMLSerializer().serializeToString(svg);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      img.onload = () => {
        canvas.width = img.width * 2; canvas.height = img.height * 2;
        ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const a = document.createElement('a'); a.download = 'workflow.png';
        a.href = canvas.toDataURL('image/png'); a.click();
      };
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
    }
    
    function exportSVG() {
      const svg = document.querySelector('#mermaid-diagram svg');
      const svgData = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([svgData], { type: 'image/svg+xml' });
      const a = document.createElement('a'); a.download = 'workflow.svg';
      a.href = URL.createObjectURL(blob); a.click();
    }
    
    renderDiagram();
  </script>
</body>
</html>`;
}

// ============================================================================
// AUTO-DETECT STARTING POINT
// ============================================================================

function detectStartingPoint(contexts: PageContext[]): string {
  const pageContexts = contexts.filter(c => c.type === 'page');
  const priorities = ['/', '/home', '/index', '/dashboard', '/login'];
  
  for (const route of priorities) {
    if (pageContexts.find(c => c.route === route)) return route;
  }
  
  return pageContexts[0]?.route || '/';
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  
  let indexPath = './CODEBASE_INDEX.yaml';
  let startRoute: string | undefined;
  let outputFormat = 'mermaid';
  let interactive = false;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--index' && args[i + 1]) indexPath = args[++i];
    else if (args[i] === '--start' && args[i + 1]) startRoute = args[++i];
    else if (args[i] === '--output' && args[i + 1]) outputFormat = args[++i];
    else if (args[i] === '--interactive') interactive = true;
  }
  
  console.log('\n🔄 DECA Workflow Generator');
  console.log('══════════════════════════════════════════════════\n');
  console.log(`📖 Source: CODEBASE_INDEX.yaml (master ledger)\n`);
  
  console.log(`📂 Loading ${sanitizePath(indexPath)}...`);
  const index = loadCodebaseIndex(indexPath);
  console.log(`   Project: ${index.meta?.project || 'Unknown'}`);
  
  console.log('\n📊 Extracting contexts...');
  const contexts = extractContextsFromIndex(index);
  const pageCount = contexts.filter(c => c.type === 'page').length;
  const apiCount = contexts.filter(c => c.type === 'api').length;
  console.log(`   Pages: ${pageCount}, APIs: ${apiCount}`);
  
  if (!startRoute) startRoute = detectStartingPoint(contexts);
  
  if (interactive) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const pageRoutes = contexts.filter(c => c.type === 'page').map(c => c.route);
    console.log('\n📍 Available starting points:');
    pageRoutes.forEach((r, i) => console.log(`   ${i + 1}. ${r}`));
    
    const answer = await new Promise<string>(resolve => {
      rl.question(`\nSelect starting point [default: ${startRoute}]: `, resolve);
    });
    rl.close();
    
    if (answer.trim()) {
      const idx = parseInt(answer) - 1;
      if (idx >= 0 && idx < pageRoutes.length) startRoute = pageRoutes[idx];
      else startRoute = answer.trim();
    }
  }
  
  console.log(`\n🏠 Starting from: ${startRoute}`);
  
  console.log('\n🔗 Building workflow graph...');
  const graph = buildWorkflowGraph(contexts, startRoute);
  console.log(`   Nodes: ${graph.nodes.size}`);
  console.log(`   Edges: ${graph.edges.length}`);
  
  const outputDir = 'deca-workflows';
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  
  console.log(`\n📝 Generating ${outputFormat} output...`);
  
  if (outputFormat === 'mermaid') {
    const mermaid = generateMermaidDiagram(graph);
    const outputPath = path.join(outputDir, 'workflow.mmd');
    fs.writeFileSync(outputPath, mermaid);
    console.log(`   ✅ Created: ${sanitizePath(outputPath)}`);
    console.log('\n' + '─'.repeat(50));
    console.log(mermaid);
    console.log('─'.repeat(50));
  } else if (outputFormat === 'html') {
    const html = generateHtmlExplorer(graph, index);
    const outputPath = path.join(outputDir, 'workflow-explorer.html');
    fs.writeFileSync(outputPath, html);
    console.log(`   ✅ Created: ${sanitizePath(outputPath)}`);
  }
  
  console.log('\n✨ Done!\n');
}

main().catch(console.error);
