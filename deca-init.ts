#!/usr/bin/env node

/**
 * DECA Auto-Initialize
 * 
 * Fully automated setup - NO agent involvement, NO configuration needed.
 * 
 * Usage:
 *   npx ts-node deca-init.ts
 *   npx ts-node deca-init.ts --src ./src
 *   npx ts-node deca-init.ts --dry-run
 * 
 * What it does:
 *   1. Detects project architecture (layered, feature-based, etc.)
 *   2. Generates accurate manifests from actual code
 *   3. Creates baseline of existing violations
 *   4. Sets up DECA infrastructure
 *   5. Generates session prompt for AI coding sessions
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

// ANSI colors
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const MAGENTA = '\x1b[35m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

function log(msg: string, color = RESET) {
  console.log(`${color}${msg}${RESET}`);
}

function header(title: string) {
  console.log('\n' + '═'.repeat(70));
  log(` ${title}`, BOLD);
  console.log('═'.repeat(70));
}

function step(num: number, total: number, msg: string) {
  log(`\n[${num}/${total}] ${msg}`, CYAN);
}

// ============================================================================
// SOURCE OF TRUTH EXTRACTION
// ============================================================================

/**
 * Comprehensive tracking of all sources of truth in a codebase:
 * 
 * DATA LAYER:
 *   - api_routes: REST endpoints consumed/provided
 *   - tables: Database tables accessed
 *   - rpc_functions: Supabase RPC calls
 *   - edge_functions: Edge/serverless function calls
 *   - db_types: Database type imports
 * 
 * LOGIC:
 *   - stores: Zustand/Redux state stores used
 *   - query_keys: React Query cache keys
 * 
 * NAVIGATION:
 *   - page_routes: Frontend routes/URLs
 *   - permissions: Access control references
 */

interface SourcesOfTruth {
  // Data Layer
  api_routes: {
    consumes: Array<{ method: string; path: string }>;
    provides: Array<{ method: string; path: string }>;
  };
  tables: {
    reads: string[];
    writes: string[];
  };
  rpc_functions: string[];
  edge_functions: string[];
  db_types: string[];
  
  // Logic
  stores: {
    uses: string[];
    defines: string[];
  };
  query_keys: {
    uses: string[];
    defines: string[];
  };
  
  // Navigation
  page_routes: {
    defines: string[];
    navigates_to: string[];
  };
  permissions: {
    requires: string[];
    defines: string[];
  };
}

function createEmptySources(): SourcesOfTruth {
  return {
    api_routes: { consumes: [], provides: [] },
    tables: { reads: [], writes: [] },
    rpc_functions: [],
    edge_functions: [],
    db_types: [],
    stores: { uses: [], defines: [] },
    query_keys: { uses: [], defines: [] },
    page_routes: { defines: [], navigates_to: [] },
    permissions: { requires: [], defines: [] }
  };
}

function extractSourcesOfTruth(filePath: string, content: string): SourcesOfTruth {
  const sources = createEmptySources();
  const seen = {
    apiConsumes: new Set<string>(),
    apiProvides: new Set<string>(),
    tableReads: new Set<string>(),
    tableWrites: new Set<string>(),
    rpc: new Set<string>(),
    edge: new Set<string>(),
    dbTypes: new Set<string>(),
    storeUses: new Set<string>(),
    storeDefines: new Set<string>(),
    queryKeyUses: new Set<string>(),
    queryKeyDefines: new Set<string>(),
    pageDefines: new Set<string>(),
    navigatesTo: new Set<string>(),
    permRequires: new Set<string>(),
    permDefines: new Set<string>()
  };

  let match;

  // ─────────────────────────────────────────────────────────────────────────
  // DATA LAYER: API Routes
  // ─────────────────────────────────────────────────────────────────────────
  
  const apiPatterns = [
    { regex: /fetch\s*\(\s*[`'"](\/api\/[^`'"?]+)/g, method: 'GET' },
    { regex: /fetch\s*\(\s*[`'"](\/api\/[^`'"?]+)[`'"]\s*,\s*\{[^}]*method\s*:\s*[`'"](\w+)[`'"]/g, methodGroup: 2 },
    { regex: /axios\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/api\/[^`'"?]+)/gi, methodGroup: 1 },
    { regex: /(?:useSWR|useQuery)\s*\([^,]*[`'"](\/api\/[^`'"?]+)/g, method: 'GET' },
    { regex: /apiClient\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/api\/[^`'"?]+)/gi, methodGroup: 1 },
  ];
  
  for (const pattern of apiPatterns) {
    pattern.regex.lastIndex = 0;
    while ((match = pattern.regex.exec(content)) !== null) {
      let routePath = match[1];
      let method = pattern.method || 'GET';
      if ((pattern as any).methodGroup) {
        method = (match[(pattern as any).methodGroup] || 'GET').toUpperCase();
        routePath = match[(pattern as any).methodGroup === 1 ? 2 : 1];
      }
      if (!routePath) continue;
      routePath = normalizeRoutePath(routePath);
      const key = `${method}:${routePath}`;
      if (!seen.apiConsumes.has(key)) {
        seen.apiConsumes.add(key);
        sources.api_routes.consumes.push({ method, path: routePath });
      }
    }
  }
  
  // Provided routes
  let routePrefix = '';
  const pagesApiMatch = filePath.match(/pages\/api\/(.+)\.(ts|js|tsx|jsx)$/);
  if (pagesApiMatch) {
    routePrefix = '/api/' + pagesApiMatch[1].replace(/\/index$/, '').replace(/\[([^\]]+)\]/g, '{$1}');
  }
  const appApiMatch = filePath.match(/app\/api\/(.+)\/route\.(ts|js|tsx|jsx)$/);
  if (appApiMatch) {
    routePrefix = '/api/' + appApiMatch[1].replace(/\[([^\]]+)\]/g, '{$1}');
  }
  
  const expressPattern = /(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/[^`'"]+)[`'"]/gi;
  while ((match = expressPattern.exec(content)) !== null) {
    const method = match[1].toUpperCase();
    const routePath = normalizeRoutePath(match[2]);
    const key = `${method}:${routePath}`;
    if (!seen.apiProvides.has(key)) {
      seen.apiProvides.add(key);
      sources.api_routes.provides.push({ method, path: routePath });
    }
  }
  
  if (routePrefix) {
    const nextjsPattern = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)/gi;
    while ((match = nextjsPattern.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      const key = `${method}:${routePrefix}`;
      if (!seen.apiProvides.has(key)) {
        seen.apiProvides.add(key);
        sources.api_routes.provides.push({ method, path: routePrefix });
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DATA LAYER: Database Tables
  // ─────────────────────────────────────────────────────────────────────────
  
  const tableReadPatterns = [
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*select/g,
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*single/g,
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*maybeSingle/g,
  ];
  for (const pattern of tableReadPatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      const table = match[1];
      if (!seen.tableReads.has(table)) {
        seen.tableReads.add(table);
        sources.tables.reads.push(table);
      }
    }
  }
  
  const tableWritePatterns = [
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*insert/g,
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*update/g,
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*delete/g,
    /\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)\s*\.\s*upsert/g,
  ];
  for (const pattern of tableWritePatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      const table = match[1];
      if (!seen.tableWrites.has(table)) {
        seen.tableWrites.add(table);
        sources.tables.writes.push(table);
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DATA LAYER: RPC Functions
  // ─────────────────────────────────────────────────────────────────────────
  
  const rpcPattern = /\.rpc\s*\(\s*[`'"]([^`'"]+)[`'"]/g;
  while ((match = rpcPattern.exec(content)) !== null) {
    const fn = match[1];
    if (!seen.rpc.has(fn)) {
      seen.rpc.add(fn);
      sources.rpc_functions.push(fn);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DATA LAYER: Edge Functions
  // ─────────────────────────────────────────────────────────────────────────
  
  const edgePattern = /\.functions\s*\.\s*invoke\s*\(\s*[`'"]([^`'"]+)[`'"]/g;
  while ((match = edgePattern.exec(content)) !== null) {
    const fn = match[1];
    if (!seen.edge.has(fn)) {
      seen.edge.add(fn);
      sources.edge_functions.push(fn);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DATA LAYER: Database Types
  // ─────────────────────────────────────────────────────────────────────────
  
  const dbTypePatterns = [
    /import\s+(?:type\s+)?{([^}]+)}\s+from\s+[`'"](?:[^`'"]*(?:database|supabase|db)[^`'"]*\.types?)[`'"]/gi,
  ];
  for (const pattern of dbTypePatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      const types = match[1].split(',').map(t => t.trim().split(' as ')[0].trim());
      for (const t of types) {
        if (t && !seen.dbTypes.has(t)) {
          seen.dbTypes.add(t);
          sources.db_types.push(t);
        }
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // LOGIC: State Stores
  // ─────────────────────────────────────────────────────────────────────────
  
  const storeUsePattern = /use([A-Z][a-zA-Z]*Store)\s*\(/g;
  while ((match = storeUsePattern.exec(content)) !== null) {
    const store = match[1];
    if (!seen.storeUses.has(store)) {
      seen.storeUses.add(store);
      sources.stores.uses.push(store);
    }
  }
  
  const zustandDefinePattern = /export\s+const\s+(use[A-Z][a-zA-Z]*Store)\s*=\s*create/g;
  while ((match = zustandDefinePattern.exec(content)) !== null) {
    const store = match[1].replace(/^use/, '');
    if (!seen.storeDefines.has(store)) {
      seen.storeDefines.add(store);
      sources.stores.defines.push(store);
    }
  }
  
  const reduxSlicePattern = /createSlice\s*\(\s*\{\s*name\s*:\s*[`'"]([^`'"]+)[`'"]/g;
  while ((match = reduxSlicePattern.exec(content)) !== null) {
    const store = match[1];
    if (!seen.storeDefines.has(store)) {
      seen.storeDefines.add(store);
      sources.stores.defines.push(store);
    }
  }
  
  const selectorPattern = /use(?:App)?Selector\s*\(\s*(?:state\s*=>)?\s*state\.([a-zA-Z]+)/g;
  while ((match = selectorPattern.exec(content)) !== null) {
    const store = match[1];
    if (!seen.storeUses.has(store)) {
      seen.storeUses.add(store);
      sources.stores.uses.push(store);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // LOGIC: Query Keys
  // ─────────────────────────────────────────────────────────────────────────
  
  const queryKeyUsePatterns = [
    /queryKey\s*:\s*\[\s*[`'"]([^`'"]+)[`'"]/g,
    /useQuery\s*\(\s*\[\s*[`'"]([^`'"]+)[`'"]/g,
    /queryClient\.invalidateQueries\s*\(\s*(?:\{\s*queryKey\s*:\s*)?\[\s*[`'"]([^`'"]+)[`'"]/g,
    /queryClient\.setQueryData\s*\(\s*\[\s*[`'"]([^`'"]+)[`'"]/g,
  ];
  for (const pattern of queryKeyUsePatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      const key = match[1];
      if (!seen.queryKeyUses.has(key)) {
        seen.queryKeyUses.add(key);
        sources.query_keys.uses.push(key);
      }
    }
  }
  
  const queryKeyDefinePattern = /(?:export\s+)?const\s+([a-zA-Z]+Keys?)\s*=\s*\{/g;
  while ((match = queryKeyDefinePattern.exec(content)) !== null) {
    const keyName = match[1];
    if (!seen.queryKeyDefines.has(keyName)) {
      seen.queryKeyDefines.add(keyName);
      sources.query_keys.defines.push(keyName);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NAVIGATION: Page Routes
  // ─────────────────────────────────────────────────────────────────────────
  
  if (filePath.includes('router') || filePath.includes('routes') || filePath.includes('App.')) {
    const routeDefinePatterns = [
      /path\s*:\s*[`'"]([^`'"]+)[`'"]/g,
      /<Route\s+[^>]*path\s*=\s*[`'"]([^`'"]+)[`'"]/g,
    ];
    for (const pattern of routeDefinePatterns) {
      pattern.lastIndex = 0;
      while ((match = pattern.exec(content)) !== null) {
        const route = match[1];
        if (route && route !== '*' && !seen.pageDefines.has(route)) {
          seen.pageDefines.add(route);
          sources.page_routes.defines.push(route);
        }
      }
    }
  }
  
  const navigatePatterns = [
    /navigate\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /router\.push\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /router\.replace\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /<Link\s+[^>]*to\s*=\s*[`'"]([^`'"]+)[`'"]/g,
    /<Link\s+[^>]*href\s*=\s*[`'"]([^`'"]+)[`'"]/g,
  ];
  for (const pattern of navigatePatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      let route = match[1];
      if (!route || route.startsWith('http') || route.startsWith('#')) continue;
      route = route.split('?')[0].split('#')[0];
      if (route && !seen.navigatesTo.has(route)) {
        seen.navigatesTo.add(route);
        sources.page_routes.navigates_to.push(route);
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NAVIGATION: Permissions
  // ─────────────────────────────────────────────────────────────────────────
  
  const permRequirePatterns = [
    /hasPermission\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /checkPermission\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /hasRole\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /checkRole\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /requireAuth\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
    /can\s*\(\s*[`'"]([^`'"]+)[`'"]/g,
  ];
  for (const pattern of permRequirePatterns) {
    pattern.lastIndex = 0;
    while ((match = pattern.exec(content)) !== null) {
      const perm = match[1];
      if (perm && !seen.permRequires.has(perm)) {
        seen.permRequires.add(perm);
        sources.permissions.requires.push(perm);
      }
    }
  }
  
  if (filePath.includes('permission') || filePath.includes('role') || filePath.includes('constant')) {
    const permDefinePattern = /([A-Z_]+)\s*[:=]\s*[`'"]([a-z_:]+)[`'"]/g;
    while ((match = permDefinePattern.exec(content)) !== null) {
      const perm = match[2];
      if (perm && perm.length > 2 && !seen.permDefines.has(perm)) {
        seen.permDefines.add(perm);
        sources.permissions.defines.push(perm);
      }
    }
  }

  return sources;
}

function normalizeRoutePath(routePath: string): string {
  return routePath
    .replace(/\$\{[^}]+\}/g, '{param}')
    .replace(/:([a-zA-Z_]\w*)/g, '{$1}')
    .replace(/\/$/, '');
}

function mergeSourcesOfTruth(target: SourcesOfTruth, source: SourcesOfTruth): void {
  for (const r of source.api_routes.consumes) {
    if (!target.api_routes.consumes.find(t => t.method === r.method && t.path === r.path)) {
      target.api_routes.consumes.push(r);
    }
  }
  for (const r of source.api_routes.provides) {
    if (!target.api_routes.provides.find(t => t.method === r.method && t.path === r.path)) {
      target.api_routes.provides.push(r);
    }
  }
  for (const t of source.tables.reads) if (!target.tables.reads.includes(t)) target.tables.reads.push(t);
  for (const t of source.tables.writes) if (!target.tables.writes.includes(t)) target.tables.writes.push(t);
  for (const f of source.rpc_functions) if (!target.rpc_functions.includes(f)) target.rpc_functions.push(f);
  for (const f of source.edge_functions) if (!target.edge_functions.includes(f)) target.edge_functions.push(f);
  for (const t of source.db_types) if (!target.db_types.includes(t)) target.db_types.push(t);
  for (const s of source.stores.uses) if (!target.stores.uses.includes(s)) target.stores.uses.push(s);
  for (const s of source.stores.defines) if (!target.stores.defines.includes(s)) target.stores.defines.push(s);
  for (const k of source.query_keys.uses) if (!target.query_keys.uses.includes(k)) target.query_keys.uses.push(k);
  for (const k of source.query_keys.defines) if (!target.query_keys.defines.includes(k)) target.query_keys.defines.push(k);
  for (const r of source.page_routes.defines) if (!target.page_routes.defines.includes(r)) target.page_routes.defines.push(r);
  for (const r of source.page_routes.navigates_to) if (!target.page_routes.navigates_to.includes(r)) target.page_routes.navigates_to.push(r);
  for (const p of source.permissions.requires) if (!target.permissions.requires.includes(p)) target.permissions.requires.push(p);
  for (const p of source.permissions.defines) if (!target.permissions.defines.includes(p)) target.permissions.defines.push(p);
}

// ============================================================================
// PHASE 1: ARCHITECTURE DETECTION
// ============================================================================

interface ArchitectureProfile {
  type: 'frontend' | 'backend' | 'fullstack' | 'monorepo';
  pattern: 'layered' | 'feature-based' | 'mixed';
  framework: string;
  hasPages: boolean;
  hasComponents: boolean;
  hasServices: boolean;
  hasControllers: boolean;
  hasRoutes: boolean;
  hasStores: boolean;
  hasHooks: boolean;
  hasLib: boolean;
  hasApi: boolean;
  directories: string[];
  entryPoints: string[];
}

function detectArchitecture(srcDir: string): ArchitectureProfile {
  const profile: ArchitectureProfile = {
    type: 'frontend',
    pattern: 'feature-based',
    framework: 'unknown',
    hasPages: false,
    hasComponents: false,
    hasServices: false,
    hasControllers: false,
    hasRoutes: false,
    hasStores: false,
    hasHooks: false,
    hasLib: false,
    hasApi: false,
    directories: [],
    entryPoints: []
  };

  // Scan directory structure
  function scanDir(dir: string, depth = 0): void {
    if (depth > 3) return;
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
        const relativePath = path.relative(srcDir, fullPath);
        profile.directories.push(relativePath);
        
        // Detect patterns from directory names
        const lower = item.toLowerCase();
        if (lower === 'pages' || lower === 'app') profile.hasPages = true;
        if (lower === 'components') profile.hasComponents = true;
        if (lower === 'services') profile.hasServices = true;
        if (lower === 'controllers') profile.hasControllers = true;
        if (lower === 'routes') profile.hasRoutes = true;
        if (lower === 'stores' || lower === 'store') profile.hasStores = true;
        if (lower === 'hooks') profile.hasHooks = true;
        if (lower === 'lib' || lower === 'utils') profile.hasLib = true;
        if (lower === 'api') profile.hasApi = true;
        
        scanDir(fullPath, depth + 1);
      } else if (stat.isFile()) {
        // Detect entry points
        if (item === 'main.tsx' || item === 'main.ts' || item === 'index.tsx' || item === 'index.ts') {
          profile.entryPoints.push(path.relative(srcDir, fullPath));
        }
        if (item === 'App.tsx' || item === 'App.ts') {
          profile.entryPoints.push(path.relative(srcDir, fullPath));
        }
      }
    }
  }
  
  scanDir(srcDir);
  
  // Detect framework from package.json
  const packageJsonPath = path.join(path.dirname(srcDir), 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      
      if (deps['next']) profile.framework = 'next';
      else if (deps['@remix-run/react']) profile.framework = 'remix';
      else if (deps['vue']) profile.framework = 'vue';
      else if (deps['@angular/core']) profile.framework = 'angular';
      else if (deps['express']) profile.framework = 'express';
      else if (deps['fastify']) profile.framework = 'fastify';
      else if (deps['react']) profile.framework = 'react';
      else if (deps['svelte']) profile.framework = 'svelte';
    } catch {}
  }
  
  // Determine type
  if (profile.hasControllers || profile.hasRoutes) {
    if (profile.hasPages || profile.hasComponents) {
      profile.type = 'fullstack';
    } else {
      profile.type = 'backend';
    }
  } else if (profile.hasPages || profile.hasComponents) {
    profile.type = 'frontend';
  }
  
  // Determine pattern
  if (profile.hasServices && profile.hasControllers) {
    profile.pattern = 'layered';
  } else if (profile.hasPages && !profile.hasServices) {
    profile.pattern = 'feature-based';
  } else {
    profile.pattern = 'mixed';
  }
  
  return profile;
}

// ============================================================================
// PHASE 2: DEPENDENCY PARSING
// ============================================================================

interface FileAnalysis {
  path: string;
  imports: {
    internal: string[];
    external: string[];
  };
  exports: string[];
  type: 'page' | 'component' | 'hook' | 'service' | 'store' | 'util' | 'route' | 'controller' | 'other';
  sources: SourcesOfTruth;
}

function parseImports(filePath: string, srcDir: string): FileAnalysis {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(srcDir, filePath);
  
  const analysis: FileAnalysis = {
    path: relativePath,
    imports: { internal: [], external: [] },
    exports: [],
    type: 'other',
    sources: createEmptySources()
  };
  
  // Determine file type from path
  const lowerPath = relativePath.toLowerCase();
  if (lowerPath.includes('/pages/') || lowerPath.includes('page.tsx')) analysis.type = 'page';
  else if (lowerPath.includes('/components/')) analysis.type = 'component';
  else if (lowerPath.includes('/hooks/') || lowerPath.includes('use')) analysis.type = 'hook';
  else if (lowerPath.includes('/services/') || lowerPath.includes('.service.')) analysis.type = 'service';
  else if (lowerPath.includes('/stores/') || lowerPath.includes('store')) analysis.type = 'store';
  else if (lowerPath.includes('/lib/') || lowerPath.includes('/utils/')) analysis.type = 'util';
  else if (lowerPath.includes('/routes/') || lowerPath.includes('.routes.')) analysis.type = 'route';
  else if (lowerPath.includes('/controllers/') || lowerPath.includes('.controller.')) analysis.type = 'controller';
  
  // Parse imports
  const importRegex = /import\s+(?:{[^}]+}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  let match;
  
  while ((match = importRegex.exec(content)) !== null) {
    const importPath = match[1];
    
    if (importPath.startsWith('.') || importPath.startsWith('@/') || importPath.startsWith('~/')) {
      // Internal import - resolve to actual path
      let resolved: string;
      if (importPath.startsWith('@/') || importPath.startsWith('~/')) {
        resolved = importPath.replace(/^[@~]\//, '');
      } else {
        const fileDir = path.dirname(filePath);
        resolved = path.relative(srcDir, path.resolve(fileDir, importPath));
      }
      
      // Normalize - try to find actual file
      const extensions = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'];
      for (const ext of extensions) {
        const tryPath = resolved + ext;
        const fullTryPath = path.join(srcDir, tryPath);
        if (fs.existsSync(fullTryPath)) {
          resolved = tryPath;
          break;
        }
      }
      
      if (!analysis.imports.internal.includes(resolved)) {
        analysis.imports.internal.push(resolved);
      }
    } else {
      // External import
      const pkgName = importPath.startsWith('@') 
        ? importPath.split('/').slice(0, 2).join('/')
        : importPath.split('/')[0];
      if (!analysis.imports.external.includes(pkgName)) {
        analysis.imports.external.push(pkgName);
      }
    }
  }
  
  // Parse exports
  const exportRegex = /export\s+(?:const|function|class|type|interface|enum)\s+(\w+)/g;
  const namedExportRegex = /export\s*{\s*([^}]+)\s*}/g;
  const defaultExportRegex = /export\s+default\s+(?:function\s+)?(\w+)?/g;
  
  while ((match = exportRegex.exec(content)) !== null) {
    if (!analysis.exports.includes(match[1])) {
      analysis.exports.push(match[1]);
    }
  }
  
  while ((match = namedExportRegex.exec(content)) !== null) {
    const names = match[1].split(',').map(s => s.trim().split(' as ')[0].trim());
    for (const name of names) {
      if (name && !analysis.exports.includes(name)) {
        analysis.exports.push(name);
      }
    }
  }
  
  while ((match = defaultExportRegex.exec(content)) !== null) {
    if (match[1] && !analysis.exports.includes(match[1])) {
      analysis.exports.push(match[1]);
    } else if (!analysis.exports.includes('default')) {
      analysis.exports.push('default');
    }
  }
  
  // Extract sources of truth
  analysis.sources = extractSourcesOfTruth(relativePath, content);
  
  return analysis;
}

function analyzeAllFiles(srcDir: string): Map<string, FileAnalysis> {
  const analyses = new Map<string, FileAnalysis>();
  
  function scanDir(dir: string): void {
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.') && item !== 'node_modules') {
        scanDir(fullPath);
      } else if (stat.isFile() && /\.(ts|tsx|js|jsx)$/.test(item) && !item.endsWith('.d.ts')) {
        const analysis = parseImports(fullPath, srcDir);
        analyses.set(analysis.path, analysis);
      }
    }
  }
  
  scanDir(srcDir);
  return analyses;
}

// ============================================================================
// PHASE 3: MANIFEST GENERATION
// ============================================================================

interface ManifestModule {
  name: string;
  path: string;
  type: string;
  files: FileAnalysis[];
}

function groupIntoModules(analyses: Map<string, FileAnalysis>, profile: ArchitectureProfile): ManifestModule[] {
  const modules: ManifestModule[] = [];
  const moduleMap = new Map<string, FileAnalysis[]>();
  
  // Group files by their parent directory
  for (const [filePath, analysis] of analyses) {
    const parts = filePath.split('/');
    let moduleName: string;
    
    if (parts.length === 1) {
      // Root-level files (App.tsx, main.tsx, etc.) - no separate module
      // They belong to the project root, not a "root" subdirectory
      moduleName = '.';
    } else if (parts.length === 2) {
      moduleName = parts[0];
    } else {
      // Use first two levels for deeper nesting
      moduleName = parts.slice(0, 2).join('/');
    }
    
    const existing = moduleMap.get(moduleName) || [];
    existing.push(analysis);
    moduleMap.set(moduleName, existing);
  }
  
  // Convert to modules (skip root "." module - those files don't need a manifest)
  for (const [name, files] of moduleMap) {
    // Skip root-level files - they're typically entry points
    if (name === '.') continue;
    
    // Determine module type
    let type = 'module';
    if (name.includes('pages') || name.includes('app')) type = 'pages';
    else if (name.includes('components')) type = 'components';
    else if (name.includes('services')) type = 'services';
    else if (name.includes('controllers')) type = 'controllers';
    else if (name.includes('routes')) type = 'routes';
    else if (name.includes('stores')) type = 'stores';
    else if (name.includes('hooks')) type = 'hooks';
    else if (name.includes('lib') || name.includes('utils')) type = 'utilities';
    
    modules.push({
      name,
      path: name,
      type,
      files
    });
  }
  
  return modules;
}

function generateManifestContent(module: ManifestModule, profile: ArchitectureProfile, allAnalyses: Map<string, FileAnalysis>): string {
  const timestamp = new Date().toISOString();
  const hash = generateHash(JSON.stringify(module));
  
  // Aggregate dependencies
  const allInternal = new Set<string>();
  const allExternal = new Set<string>();
  const allExports = new Set<string>();
  
  for (const file of module.files) {
    file.imports.internal.forEach(i => {
      // Only add if it's outside this module
      if (!i.startsWith(module.path + '/') && i !== module.path) {
        allInternal.add(i);
      }
    });
    file.imports.external.forEach(e => allExternal.add(e));
    file.exports.forEach(e => allExports.add(e));
  }
  
  // Find reverse dependencies (who depends on this module)
  const usedBy: string[] = [];
  for (const [filePath, analysis] of allAnalyses) {
    if (!filePath.startsWith(module.path)) {
      for (const imp of analysis.imports.internal) {
        if (imp.startsWith(module.path + '/') || imp === module.path) {
          const otherModule = filePath.split('/').slice(0, 2).join('/');
          if (!usedBy.includes(otherModule)) {
            usedBy.push(otherModule);
          }
        }
      }
    }
  }
  
  // Generate YAML
  const lines: string[] = [];
  
  lines.push(`# CONTEXT.yaml - Auto-generated DECA manifest`);
  lines.push(`# Generated: ${timestamp}`);
  lines.push(`# Hash: ${hash}`);
  lines.push(`#`);
  lines.push(`# Architecture: ${profile.type} | Pattern: ${profile.pattern} | Framework: ${profile.framework}`);
  lines.push(`#`);
  lines.push(``);
  lines.push(`meta:`);
  lines.push(`  module: ${module.name}`);
  lines.push(`  type: ${module.type}`);
  lines.push(`  generated: "${timestamp}"`);
  lines.push(`  hash: "${hash}"`);
  lines.push(``);
  
  // Files in this module
  lines.push(`files:`);
  for (const file of module.files.sort((a, b) => a.path.localeCompare(b.path))) {
    lines.push(`  - path: "${file.path}"`);
    lines.push(`    type: "${file.type}"`);
    if (file.exports.length > 0) {
      const quotedExports = file.exports.map(e => `"${e}"`).join(', ');
      lines.push(`    exports: [${quotedExports}]`);
    }
  }
  lines.push(``);
  
  // Dependencies
  lines.push(`dependencies:`);
  lines.push(`  internal:`);
  if (allInternal.size > 0) {
    for (const dep of Array.from(allInternal).sort()) {
      lines.push(`    - "${dep}"`);
    }
  } else {
    lines.push(`    []`);
  }
  lines.push(`  external:`);
  if (allExternal.size > 0) {
    for (const dep of Array.from(allExternal).sort()) {
      // Quote external deps because they may start with @ (scoped packages)
      lines.push(`    - "${dep}"`);
    }
  } else {
    lines.push(`    []`);
  }
  lines.push(``);
  
  // Exports
  lines.push(`exports:`);
  if (allExports.size > 0) {
    for (const exp of Array.from(allExports).sort()) {
      lines.push(`  - "${exp}"`);
    }
  } else {
    lines.push(`  []`);
  }
  lines.push(``);
  
  // Aggregate all sources of truth from files in module
  const moduleSources = createEmptySources();
  for (const file of module.files) {
    mergeSourcesOfTruth(moduleSources, file.sources);
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // SOURCES OF TRUTH
  // ═══════════════════════════════════════════════════════════════════════
  
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(`# SOURCES OF TRUTH - What this module depends on`);
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // Data Layer
  lines.push(`data_layer:`);
  
  // API Routes
  lines.push(`  api_routes:`);
  lines.push(`    consumes:`);
  if (moduleSources.api_routes.consumes.length > 0) {
    for (const r of moduleSources.api_routes.consumes.sort((a, b) => a.path.localeCompare(b.path))) {
      lines.push(`      - "${r.method} ${r.path}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    provides:`);
  if (moduleSources.api_routes.provides.length > 0) {
    for (const r of moduleSources.api_routes.provides.sort((a, b) => a.path.localeCompare(b.path))) {
      lines.push(`      - "${r.method} ${r.path}"`);
    }
  } else {
    lines.push(`      []`);
  }
  
  // Tables
  lines.push(`  tables:`);
  lines.push(`    reads:`);
  if (moduleSources.tables.reads.length > 0) {
    for (const t of moduleSources.tables.reads.sort()) {
      lines.push(`      - "${t}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    writes:`);
  if (moduleSources.tables.writes.length > 0) {
    for (const t of moduleSources.tables.writes.sort()) {
      lines.push(`      - "${t}"`);
    }
  } else {
    lines.push(`      []`);
  }
  
  // RPC Functions
  lines.push(`  rpc_functions:`);
  if (moduleSources.rpc_functions.length > 0) {
    for (const f of moduleSources.rpc_functions.sort()) {
      lines.push(`    - "${f}"`);
    }
  } else {
    lines.push(`    []`);
  }
  
  // Edge Functions
  lines.push(`  edge_functions:`);
  if (moduleSources.edge_functions.length > 0) {
    for (const f of moduleSources.edge_functions.sort()) {
      lines.push(`    - "${f}"`);
    }
  } else {
    lines.push(`    []`);
  }
  
  // DB Types
  lines.push(`  db_types:`);
  if (moduleSources.db_types.length > 0) {
    for (const t of moduleSources.db_types.sort()) {
      lines.push(`    - "${t}"`);
    }
  } else {
    lines.push(`    []`);
  }
  lines.push(``);
  
  // Logic
  lines.push(`logic:`);
  
  // Stores
  lines.push(`  stores:`);
  lines.push(`    uses:`);
  if (moduleSources.stores.uses.length > 0) {
    for (const s of moduleSources.stores.uses.sort()) {
      lines.push(`      - "${s}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    defines:`);
  if (moduleSources.stores.defines.length > 0) {
    for (const s of moduleSources.stores.defines.sort()) {
      lines.push(`      - "${s}"`);
    }
  } else {
    lines.push(`      []`);
  }
  
  // Query Keys
  lines.push(`  query_keys:`);
  lines.push(`    uses:`);
  if (moduleSources.query_keys.uses.length > 0) {
    for (const k of moduleSources.query_keys.uses.sort()) {
      lines.push(`      - "${k}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    defines:`);
  if (moduleSources.query_keys.defines.length > 0) {
    for (const k of moduleSources.query_keys.defines.sort()) {
      lines.push(`      - "${k}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(``);
  
  // Navigation
  lines.push(`navigation:`);
  
  // Page Routes
  lines.push(`  page_routes:`);
  lines.push(`    defines:`);
  if (moduleSources.page_routes.defines.length > 0) {
    for (const r of moduleSources.page_routes.defines.sort()) {
      lines.push(`      - "${r}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    navigates_to:`);
  if (moduleSources.page_routes.navigates_to.length > 0) {
    for (const r of moduleSources.page_routes.navigates_to.sort()) {
      lines.push(`      - "${r}"`);
    }
  } else {
    lines.push(`      []`);
  }
  
  // Permissions
  lines.push(`  permissions:`);
  lines.push(`    requires:`);
  if (moduleSources.permissions.requires.length > 0) {
    for (const p of moduleSources.permissions.requires.sort()) {
      lines.push(`      - "${p}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(`    defines:`);
  if (moduleSources.permissions.defines.length > 0) {
    for (const p of moduleSources.permissions.defines.sort()) {
      lines.push(`      - "${p}"`);
    }
  } else {
    lines.push(`      []`);
  }
  lines.push(``);
  
  // Used by (reverse dependencies)
  lines.push(`used_by:`);
  if (usedBy.length > 0) {
    for (const user of usedBy.sort()) {
      lines.push(`  - "${user}"`);
    }
  } else {
    lines.push(`  []`);
  }
  lines.push(``);
  
  // Permissions
  lines.push(`permissions:`);
  lines.push(`  allowed_to_modify:`);
  lines.push(`    - "${module.path}/**"`);
  lines.push(`  allowed_to_read:`);
  lines.push(`    - "**"`);
  lines.push(`  forbidden:`);
  lines.push(`    - ".env*"`);
  lines.push(`    - "*.config.*"`);
  lines.push(`    - "node_modules/**"`);
  
  // Add layer-specific constraints for layered architecture
  if (profile.pattern === 'layered') {
    lines.push(``);
    lines.push(`constraints:`);
    lines.push(`  forbidden_imports:`);
    
    if (module.type === 'services') {
      lines.push(`    - pattern: "**/controllers/**"`);
      lines.push(`      reason: "Services cannot import controllers (wrong direction)"`);
      lines.push(`    - pattern: "**/routes/**"`);
      lines.push(`      reason: "Services cannot import routes (wrong direction)"`);
    } else if (module.type === 'controllers') {
      lines.push(`    - pattern: "**/routes/**"`);
      lines.push(`      reason: "Controllers cannot import routes (wrong direction)"`);
    } else if (module.type === 'components') {
      lines.push(`    - pattern: "**/pages/**"`);
      lines.push(`      reason: "Components cannot import pages (wrong direction)"`);
    }
  }
  
  return lines.join('\n');
}

function generateHash(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).padStart(16, '0');
}

// ============================================================================
// MASTER LEDGER GENERATION
// ============================================================================

function generateMasterLedger(
  modules: ManifestModule[], 
  profile: ArchitectureProfile, 
  baseline: Baseline,
  srcDir: string,
  analyses: Map<string, FileAnalysis>
): string {
  const timestamp = new Date().toISOString();
  const lines: string[] = [];
  
  // Header
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(`# CODEBASE_CONTEXT.YAML - The General Ledger`);
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(`#`);
  lines.push(`# This is the master ledger for DECA (Double-Entry Coding Architecture).`);
  lines.push(`#`);
  lines.push(`# Accounting Analogy:`);
  lines.push(`#   - Individual CONTEXT.yaml files = Journals (per department/module)`);
  lines.push(`#   - This codebase_context.yaml    = General Ledger (company-wide)`);
  lines.push(`#   - Code changes                  = Transactions`);
  lines.push(`#   - Reconciliation                = Audit`);
  lines.push(`#`);
  lines.push(`# Rules:`);
  lines.push(`#   1. All journals must reconcile with this ledger`);
  lines.push(`#   2. Baseline violations can ONLY IMPROVE, never regress`);
  lines.push(`#   3. Cross-module rules are enforced on every commit`);
  lines.push(`#`);
  lines.push(`# Generated: ${timestamp}`);
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // Meta section
  lines.push(`meta:`);
  lines.push(`  version: "1.0"`);
  lines.push(`  generated: "${timestamp}"`);
  lines.push(`  architecture: "${profile.type}"`);
  lines.push(`  pattern: "${profile.pattern}"`);
  lines.push(`  framework: "${profile.framework}"`);
  lines.push(`  src_root: "src"`);
  lines.push(``);
  
  // Modules section
  lines.push(`modules:`);
  for (const mod of modules) {
    lines.push(`  - name: "${mod.name}"`);
    lines.push(`    path: "${mod.path}"`);
    lines.push(`    type: "${mod.type}"`);
    lines.push(`    journal: "${mod.path}/CONTEXT.yaml"`);
    lines.push(`    file_count: ${mod.files.length}`);
    
    // Calculate dependencies
    const depsOut = new Set<string>();
    const depsIn = new Set<string>();
    
    for (const file of mod.files) {
      for (const imp of file.imports.internal) {
        // Normalize to module level
        const parts = imp.split('/');
        const targetModule = parts.length >= 2 ? parts.slice(0, 2).join('/') : parts[0];
        if (targetModule !== mod.path && !targetModule.startsWith(mod.path + '/')) {
          depsOut.add(targetModule);
        }
      }
    }
    
    // Find what imports this module
    for (const [filePath, analysis] of analyses) {
      if (!filePath.startsWith(mod.path)) {
        for (const imp of analysis.imports.internal) {
          if (imp.startsWith(mod.path + '/') || imp === mod.path) {
            const parts = filePath.split('/');
            const sourceModule = parts.length >= 2 ? parts.slice(0, 2).join('/') : parts[0];
            depsIn.add(sourceModule);
          }
        }
      }
    }
    
    if (depsOut.size > 0) {
      lines.push(`    dependencies_out: [${Array.from(depsOut).map(d => `"${d}"`).join(', ')}]`);
    } else {
      lines.push(`    dependencies_out: []`);
    }
    
    if (depsIn.size > 0) {
      lines.push(`    dependencies_in: [${Array.from(depsIn).map(d => `"${d}"`).join(', ')}]`);
    } else {
      lines.push(`    dependencies_in: []`);
    }
  }
  lines.push(``);
  
  // Cross-module rules
  lines.push(`cross_module_rules:`);
  
  if (profile.pattern === 'layered') {
    const services = modules.find(m => m.type === 'services');
    const controllers = modules.find(m => m.type === 'controllers');
    
    if (services) {
      lines.push(`  - from: "${services.name}"`);
      lines.push(`    cannot_import: ["controllers", "routes"]`);
      lines.push(`    reason: "Services cannot import controllers (wrong direction)"`);
    }
    if (controllers) {
      lines.push(`  - from: "${controllers.name}"`);
      lines.push(`    cannot_import: ["routes"]`);
      lines.push(`    reason: "Controllers cannot import routes (wrong direction)"`);
    }
  } else if (profile.pattern === 'feature-based') {
    const componentModules = modules.filter(m => m.type === 'components');
    const pageModules = modules.filter(m => m.type === 'pages');
    
    for (const comp of componentModules) {
      if (pageModules.length > 0) {
        lines.push(`  - from: "${comp.name}"`);
        lines.push(`    cannot_import: [${pageModules.map(p => `"${p.name}"`).join(', ')}]`);
        lines.push(`    reason: "Components cannot import pages (wrong direction)"`);
      }
    }
  }
  
  if (lines[lines.length - 1] === 'cross_module_rules:') {
    lines.push(`  []  # No rules for this architecture pattern`);
  }
  lines.push(``);
  
  // Dependency graph
  lines.push(`dependency_graph:`);
  for (const mod of modules) {
    const depsOut = new Set<string>();
    for (const file of mod.files) {
      for (const imp of file.imports.internal) {
        const parts = imp.split('/');
        const targetModule = parts.length >= 2 ? parts.slice(0, 2).join('/') : parts[0];
        if (targetModule !== mod.path && !targetModule.startsWith(mod.path + '/')) {
          depsOut.add(targetModule);
        }
      }
    }
    lines.push(`  "${mod.name}": [${Array.from(depsOut).map(d => `"${d}"`).join(', ')}]`);
  }
  lines.push(``);
  
  // ═══════════════════════════════════════════════════════════════════════
  // GLOBAL REGISTRY - All sources of truth across codebase
  // ═══════════════════════════════════════════════════════════════════════
  
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(`# GLOBAL REGISTRY - Single Source of Truth across entire codebase`);
  lines.push(`# ═══════════════════════════════════════════════════════════════════════════`);
  lines.push(``);
  
  // Aggregate all sources from all files
  const globalSources = createEmptySources();
  for (const [_, analysis] of analyses) {
    mergeSourcesOfTruth(globalSources, analysis.sources);
  }
  
  // Also collect which modules define/use what for the registry
  const tableRegistry = new Map<string, { readers: string[], writers: string[] }>();
  const rpcRegistry = new Map<string, string[]>();
  const edgeRegistry = new Map<string, string[]>();
  const storeRegistry = new Map<string, { definers: string[], users: string[] }>();
  const queryKeyRegistry = new Map<string, { definers: string[], users: string[] }>();
  const pageRouteRegistry = new Map<string, { definers: string[], navigators: string[] }>();
  const permissionRegistry = new Map<string, { definers: string[], requirers: string[] }>();
  const apiRouteRegistry = new Map<string, { providers: string[], consumers: string[] }>();
  
  for (const mod of modules) {
    const modSources = createEmptySources();
    for (const file of mod.files) {
      mergeSourcesOfTruth(modSources, file.sources);
    }
    
    // Tables
    for (const t of modSources.tables.reads) {
      if (!tableRegistry.has(t)) tableRegistry.set(t, { readers: [], writers: [] });
      if (!tableRegistry.get(t)!.readers.includes(mod.name)) tableRegistry.get(t)!.readers.push(mod.name);
    }
    for (const t of modSources.tables.writes) {
      if (!tableRegistry.has(t)) tableRegistry.set(t, { readers: [], writers: [] });
      if (!tableRegistry.get(t)!.writers.includes(mod.name)) tableRegistry.get(t)!.writers.push(mod.name);
    }
    
    // RPC
    for (const f of modSources.rpc_functions) {
      if (!rpcRegistry.has(f)) rpcRegistry.set(f, []);
      if (!rpcRegistry.get(f)!.includes(mod.name)) rpcRegistry.get(f)!.push(mod.name);
    }
    
    // Edge functions
    for (const f of modSources.edge_functions) {
      if (!edgeRegistry.has(f)) edgeRegistry.set(f, []);
      if (!edgeRegistry.get(f)!.includes(mod.name)) edgeRegistry.get(f)!.push(mod.name);
    }
    
    // Stores
    for (const s of modSources.stores.defines) {
      if (!storeRegistry.has(s)) storeRegistry.set(s, { definers: [], users: [] });
      if (!storeRegistry.get(s)!.definers.includes(mod.name)) storeRegistry.get(s)!.definers.push(mod.name);
    }
    for (const s of modSources.stores.uses) {
      if (!storeRegistry.has(s)) storeRegistry.set(s, { definers: [], users: [] });
      if (!storeRegistry.get(s)!.users.includes(mod.name)) storeRegistry.get(s)!.users.push(mod.name);
    }
    
    // Query keys
    for (const k of modSources.query_keys.defines) {
      if (!queryKeyRegistry.has(k)) queryKeyRegistry.set(k, { definers: [], users: [] });
      if (!queryKeyRegistry.get(k)!.definers.includes(mod.name)) queryKeyRegistry.get(k)!.definers.push(mod.name);
    }
    for (const k of modSources.query_keys.uses) {
      if (!queryKeyRegistry.has(k)) queryKeyRegistry.set(k, { definers: [], users: [] });
      if (!queryKeyRegistry.get(k)!.users.includes(mod.name)) queryKeyRegistry.get(k)!.users.push(mod.name);
    }
    
    // Page routes
    for (const r of modSources.page_routes.defines) {
      if (!pageRouteRegistry.has(r)) pageRouteRegistry.set(r, { definers: [], navigators: [] });
      if (!pageRouteRegistry.get(r)!.definers.includes(mod.name)) pageRouteRegistry.get(r)!.definers.push(mod.name);
    }
    for (const r of modSources.page_routes.navigates_to) {
      if (!pageRouteRegistry.has(r)) pageRouteRegistry.set(r, { definers: [], navigators: [] });
      if (!pageRouteRegistry.get(r)!.navigators.includes(mod.name)) pageRouteRegistry.get(r)!.navigators.push(mod.name);
    }
    
    // Permissions
    for (const p of modSources.permissions.defines) {
      if (!permissionRegistry.has(p)) permissionRegistry.set(p, { definers: [], requirers: [] });
      if (!permissionRegistry.get(p)!.definers.includes(mod.name)) permissionRegistry.get(p)!.definers.push(mod.name);
    }
    for (const p of modSources.permissions.requires) {
      if (!permissionRegistry.has(p)) permissionRegistry.set(p, { definers: [], requirers: [] });
      if (!permissionRegistry.get(p)!.requirers.includes(mod.name)) permissionRegistry.get(p)!.requirers.push(mod.name);
    }
    
    // API routes
    for (const r of modSources.api_routes.provides) {
      const key = `${r.method} ${r.path}`;
      if (!apiRouteRegistry.has(key)) apiRouteRegistry.set(key, { providers: [], consumers: [] });
      if (!apiRouteRegistry.get(key)!.providers.includes(mod.name)) apiRouteRegistry.get(key)!.providers.push(mod.name);
    }
    for (const r of modSources.api_routes.consumes) {
      const key = `${r.method} ${r.path}`;
      if (!apiRouteRegistry.has(key)) apiRouteRegistry.set(key, { providers: [], consumers: [] });
      if (!apiRouteRegistry.get(key)!.consumers.includes(mod.name)) apiRouteRegistry.get(key)!.consumers.push(mod.name);
    }
  }
  
  lines.push(`global_registry:`);
  lines.push(``);
  
  // Tables registry
  lines.push(`  tables:`);
  if (tableRegistry.size > 0) {
    for (const [table, info] of Array.from(tableRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${table}":`);
      lines.push(`      readers: [${info.readers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      writers: [${info.writers.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // RPC registry
  lines.push(`  rpc_functions:`);
  if (rpcRegistry.size > 0) {
    for (const [fn, callers] of Array.from(rpcRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${fn}": [${callers.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // Edge functions registry
  lines.push(`  edge_functions:`);
  if (edgeRegistry.size > 0) {
    for (const [fn, callers] of Array.from(edgeRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${fn}": [${callers.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // Stores registry
  lines.push(`  stores:`);
  if (storeRegistry.size > 0) {
    for (const [store, info] of Array.from(storeRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${store}":`);
      lines.push(`      defined_by: [${info.definers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      used_by: [${info.users.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // Query keys registry
  lines.push(`  query_keys:`);
  if (queryKeyRegistry.size > 0) {
    for (const [key, info] of Array.from(queryKeyRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${key}":`);
      lines.push(`      defined_by: [${info.definers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      used_by: [${info.users.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // Page routes registry
  lines.push(`  page_routes:`);
  if (pageRouteRegistry.size > 0) {
    for (const [route, info] of Array.from(pageRouteRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${route}":`);
      lines.push(`      defined_by: [${info.definers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      navigated_from: [${info.navigators.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // Permissions registry
  lines.push(`  permissions:`);
  if (permissionRegistry.size > 0) {
    for (const [perm, info] of Array.from(permissionRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${perm}":`);
      lines.push(`      defined_by: [${info.definers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      required_by: [${info.requirers.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  
  // API routes registry
  lines.push(`  api_routes:`);
  if (apiRouteRegistry.size > 0) {
    for (const [route, info] of Array.from(apiRouteRegistry.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
      lines.push(`    "${route}":`);
      lines.push(`      provided_by: [${info.providers.map(m => `"${m}"`).join(', ')}]`);
      lines.push(`      consumed_by: [${info.consumers.map(m => `"${m}"`).join(', ')}]`);
    }
  } else {
    lines.push(`    {}`);
  }
  lines.push(``);
  
  // Baseline
  lines.push(`baseline:`);
  lines.push(`  generated_at: "${timestamp}"`);
  lines.push(`  total_modules: ${modules.length}`);
  lines.push(`  total_files: ${baseline.counts.files}`);
  lines.push(`  total_violations: ${baseline.counts.issues}`);
  lines.push(`  can_only_improve: true`);
  lines.push(`  violations:`);
  
  if (baseline.known_issues.circular_dependencies.length === 0 && 
      baseline.known_issues.orphan_files.length === 0) {
    lines.push(`    []`);
  } else {
    for (const cycle of baseline.known_issues.circular_dependencies) {
      const cycleStr = Array.isArray(cycle) ? cycle.join(' -> ') : String(cycle);
      lines.push(`    - id: "CIR-${generateHash(cycleStr).substring(0, 8)}"`);
      lines.push(`      type: "circular"`);
      lines.push(`      description: "Circular dependency: ${cycleStr}"`);
    }
    for (const orphan of baseline.known_issues.orphan_files) {
      lines.push(`    - id: "ORP-${generateHash(orphan).substring(0, 8)}"`);
      lines.push(`      type: "orphan"`);
      lines.push(`      description: "Orphan file: ${orphan}"`);
    }
  }
  lines.push(``);
  
  // Verification status
  lines.push(`verification:`);
  lines.push(`  last_run: null`);
  lines.push(`  status: "unknown"`);
  lines.push(`  journals_in_sync: false`);
  
  return lines.join('\n');
}

// ============================================================================
// PHASE 4: BASELINE GENERATION
// ============================================================================

interface Baseline {
  version: string;
  generated_at: string;
  architecture: ArchitectureProfile;
  known_issues: {
    circular_dependencies: any[];
    orphan_files: string[];
    missing_exports: any[];
  };
  counts: {
    modules: number;
    files: number;
    issues: number;
  };
}

function generateBaseline(srcDir: string, profile: ArchitectureProfile, analyses: Map<string, FileAnalysis>): Baseline {
  const baseline: Baseline = {
    version: "1.0",
    generated_at: new Date().toISOString(),
    architecture: profile,
    known_issues: {
      circular_dependencies: [],
      orphan_files: [],
      missing_exports: []
    },
    counts: {
      modules: 0,
      files: analyses.size,
      issues: 0
    }
  };
  
  // Try to find circular dependencies with madge
  try {
    const output = execSync(`npx madge --circular --json --extensions ts,tsx ${srcDir} 2>/dev/null`, {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024
    });
    if (output.trim()) {
      const cycles = JSON.parse(output);
      baseline.known_issues.circular_dependencies = cycles;
    }
  } catch {}
  
  // Find orphan files (not imported by anything)
  try {
    const output = execSync(`npx madge --orphans --extensions ts,tsx ${srcDir} 2>/dev/null`, {
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024
    });
    if (output.trim()) {
      baseline.known_issues.orphan_files = output.trim()
        .split('\n')
        .filter(f => f.length > 0 && !f.startsWith('Processed') && !f.startsWith('-'));
    }
  } catch {}
  
  baseline.counts.issues = 
    baseline.known_issues.circular_dependencies.length +
    baseline.known_issues.orphan_files.length +
    baseline.known_issues.missing_exports.length;
  
  return baseline;
}

// ============================================================================
// PHASE 5: SESSION PROMPT GENERATION
// ============================================================================

function generateSessionPrompt(profile: ArchitectureProfile): string {
  const sessionId = `DECA-${Date.now().toString(36).toUpperCase()}`;
  const timestamp = new Date().toISOString();
  
  return `# DECA Session Prompt

## HOW TO START A SESSION

User says: "Start a new DECA session with unique ID"

Agent replies:
\`\`\`
═══════════════════════════════════════════════════════════════════════
 DECA SESSION INITIALIZED
═══════════════════════════════════════════════════════════════════════

Session ID: ${sessionId}
Timestamp:  ${timestamp}
Architecture: ${profile.type} (${profile.pattern})
Framework: ${profile.framework}

ACKNOWLEDGMENT:
- I will use the taskmaster to create PRD and tasks before coding
- I will read CONTEXT.yaml (journal) before modifying any module
- I will run deca:reconcile after EVERY change
- I will update relevant CONTEXT.yaml files after changes
- I will commit with [${sessionId}] in the message
- My work will be verified against codebase_context.yaml (ledger)

Ready for your request.
\`\`\`

---

## SESSION WORKFLOW (The SOP)

### Phase 1: PLANNING (Before any code)

1. **User provides request**
   Example: "Add user authentication"

2. **Agent runs taskmaster** (creates PRD and tasks)
   \`\`\`bash
   npx ts-node scripts/deca-taskmaster.ts "Add user authentication"
   \`\`\`
   
   Output includes:
   - Affected modules
   - Tasks breakdown
   - Permissions (what can/cannot modify)
   - Required context files to read

3. **Agent reads relevant CONTEXT.yaml files**
   \`\`\`bash
   cat src/pages/CONTEXT.yaml
   cat src/components/CONTEXT.yaml
   cat src/stores/CONTEXT.yaml
   \`\`\`

4. **Agent confirms plan with user**
   "I will modify: pages/, stores/. I will read: lib/, components/. Proceed?"

### Phase 2: CODING

5. **Agent implements code**
   - Stay within \`allowed_to_modify\` boundaries
   - Follow \`constraints.forbidden_imports\` rules
   - Add new imports only with explicit acknowledgment

6. **Agent updates relevant CONTEXT.yaml files**
   If new dependencies added, update the journal:
   \`\`\`yaml
   dependencies:
     internal:
       - lib/api       # existing
       - stores/auth   # NEW - added for auth feature
   \`\`\`

### Phase 3: VERIFICATION (User runs these)

7. **User runs Level 1 reconciliation**
   \`\`\`bash
   npm run deca:reconcile
   \`\`\`
   Checks: Code files ←→ CONTEXT.yaml (journals)

8. **User runs Level 2 reconciliation**
   \`\`\`bash
   npm run deca:reconcile:full
   \`\`\`
   Checks: All CONTEXT.yaml ←→ codebase_context.yaml (ledger)

9. **If issues found, agent fixes them**
   - Update CONTEXT.yaml if imports were missed
   - Fix code if boundaries were violated
   - Re-run verification

### Phase 4: COMMIT

10. **User ends session**
    "End DECA session"

11. **Agent commits with session ID**
    \`\`\`bash
    git add .
    git commit -m "[${sessionId}] Added user authentication feature"
    \`\`\`

---

## THE DOUBLE-ENTRY PRINCIPLE

\`\`\`
Level 1: Journal Entry Verification
┌─────────────────────┐       ┌─────────────────────┐
│   Code Files        │       │   CONTEXT.yaml      │
│   (Transactions)    │  ═══  │   (Journal)         │
│                     │       │                     │
│   import lib/api    │ MUST  │   dependencies:     │
│   import stores/x   │ MATCH │     - lib/api       │
│                     │       │     - stores/x      │
└─────────────────────┘       └─────────────────────┘

Level 2: Ledger Verification  
┌─────────────────────┐       ┌─────────────────────┐
│   All CONTEXT.yaml  │       │ codebase_context    │
│   (All Journals)    │  ═══  │   .yaml (Ledger)    │
│                     │       │                     │
│   pages/CONTEXT     │ MUST  │   modules:          │
│   stores/CONTEXT    │ MATCH │     - pages         │
│   lib/CONTEXT       │       │     - stores        │
└─────────────────────┘       └─────────────────────┘

If either level doesn't balance → COMMIT BLOCKED
\`\`\`

---

## QUICK REFERENCE

| Command | Purpose |
|---------|---------|
| \`npx ts-node scripts/deca-taskmaster.ts "request"\` | Create PRD & tasks |
| \`cat src/[module]/CONTEXT.yaml\` | Read module journal |
| \`npm run deca:reconcile\` | Level 1: Code vs journals |
| \`npm run deca:reconcile:full\` | Level 2: Journals vs ledger |
| \`npm run deca:reconcile:fix\` | Auto-fix journal mismatches |
| \`npm run deca:ledger\` | Update master ledger |

## CONSTRAINTS

${profile.pattern === 'layered' ? `
### Layered Architecture
- Routes → Controllers → Services → Repositories
- NEVER import upward
- Services cannot import controllers
- Controllers cannot import routes
` : `
### Feature-Based Architecture
- Components CANNOT import pages
- Pages are self-contained features
- Shared code in lib/ or components/
- Pages should not import other pages
`}

---
Session ID: ${sessionId}
Generated: ${timestamp}
Architecture: ${profile.type} (${profile.pattern})
`;
}

// ============================================================================
// AI RULES GENERATION
// ============================================================================

function generateAIRules(
  projectRoot: string,
  profile: ArchitectureProfile,
  modules: ManifestModule[],
  sessionId: string,  // Not used in rules anymore - generated at runtime
  dryRun: boolean
): { created: string[], updated: string[] } {
  const created: string[] = [];
  const updated: string[] = [];
  
  const moduleList = modules.map(m => `- ${m.name} (${m.type})`).join('\n');
  
  // Generate cross-module rules based on architecture
  let crossModuleRules = '';
  if (profile.pattern === 'feature-based') {
    const componentModules = modules.filter(m => m.type === 'components');
    const pageModules = modules.filter(m => m.type === 'pages');
    
    if (componentModules.length > 0 && pageModules.length > 0) {
      crossModuleRules = componentModules.map(c => 
        `- ${c.name} cannot import: ${pageModules.map(p => p.name).join(', ')}`
      ).join('\n');
    }
  } else if (profile.pattern === 'layered') {
    crossModuleRules = `- services cannot import: controllers, routes
- controllers cannot import: routes`;
  }

  // DECA rules block (to be prepended)
  const decaRulesBlock = `# ═══════════════════════════════════════════════════════════════════════════
# DECA PROTOCOL RULES (Auto-generated - Do not edit this section)
# Regenerate with: npm run deca:rules
# ═══════════════════════════════════════════════════════════════════════════

## CRITICAL: This project uses DECA (Double-Entry Coding Architecture)

All code changes must be tracked and verified like financial transactions.

## Architecture

- **Type**: ${profile.type}
- **Pattern**: ${profile.pattern}
- **Framework**: ${profile.framework}

## Modules

${moduleList}

## Cross-Module Rules

${crossModuleRules || 'No cross-module rules defined.'}

## MANDATORY WORKFLOW

### 1. Before Modifying ANY File:

Read the module's journal first:
\`\`\`bash
cat src/[module]/CONTEXT.yaml
\`\`\`

Check:
- \`allowed_to_modify\` - what you CAN change
- \`forbidden\` - what you CANNOT change
- \`dependencies\` - what imports are allowed

### 2. After Making Changes:

Run reconciliation to verify books balance:
\`\`\`bash
npm run deca:reconcile
\`\`\`

If you added new imports, update the CONTEXT.yaml or run:
\`\`\`bash
npm run deca:reconcile:fix
\`\`\`

### 3. Commit Format:

Always include a DECA session ID:
\`\`\`bash
git commit -m "[DECA-XXXXXXXX] Description of changes"
\`\`\`

Generate a session ID with: \`npm run deca:taskmaster "your request"\`

## The Double-Entry Principle

\`\`\`
CONTEXT.yaml (Ledger)     ←→     Actual Code (Cash)

dependencies:                   import { x } from 'lib/api'
  - lib/api              MUST   import { y } from 'stores/auth'
  - stores/auth          MATCH
\`\`\`

If they don't match → reconciliation fails → commit blocked.

## Forbidden Actions

- ❌ Never modify files without reading CONTEXT.yaml first
- ❌ Never add imports without updating the journal
- ❌ Never commit without a DECA session ID
- ❌ Never skip reconciliation after changes
- ❌ Never modify .env*, *.config.*, node_modules/**

## Quick Commands

| Command | Purpose |
|---------|---------|
| \`npm run deca:taskmaster "request"\` | Plan tasks, get session ID |
| \`cat src/[module]/CONTEXT.yaml\` | Read module permissions |
| \`npm run deca:reconcile\` | Verify changes |
| \`npm run deca:reconcile:fix\` | Auto-fix journals |

# ═══════════════════════════════════════════════════════════════════════════
# END DECA PROTOCOL RULES
# ═══════════════════════════════════════════════════════════════════════════

`;

  // Handle .cursorrules - PREPEND to existing
  const cursorRulesPath = path.join(projectRoot, '.cursorrules');
  
  if (!dryRun) {
    let existingCursorRules = '';
    
    if (fs.existsSync(cursorRulesPath)) {
      existingCursorRules = fs.readFileSync(cursorRulesPath, 'utf-8');
      
      // Remove any existing DECA block
      const decaStartMarker = '# ═══════════════════════════════════════════════════════════════════════════\n# DECA PROTOCOL RULES';
      const decaEndMarker = '# END DECA PROTOCOL RULES\n# ═══════════════════════════════════════════════════════════════════════════';
      
      const startIdx = existingCursorRules.indexOf(decaStartMarker);
      const endIdx = existingCursorRules.indexOf(decaEndMarker);
      
      if (startIdx !== -1 && endIdx !== -1) {
        // Remove old DECA block
        existingCursorRules = existingCursorRules.substring(0, startIdx) + 
                             existingCursorRules.substring(endIdx + decaEndMarker.length);
        existingCursorRules = existingCursorRules.trim();
      }
      
      updated.push('.cursorrules');
    } else {
      created.push('.cursorrules');
    }
    
    // Prepend DECA rules
    const newContent = existingCursorRules 
      ? decaRulesBlock + '\n' + existingCursorRules 
      : decaRulesBlock;
    
    fs.writeFileSync(cursorRulesPath, newContent);
  }

  // Generate CLAUDE.md (Claude Code)
  const claudeMd = `# DECA Protocol for Claude Code

This project uses DECA (Double-Entry Coding Architecture).
All code changes must be tracked and verified.

## Architecture: ${profile.type} (${profile.pattern})

## Before ANY Code Changes

1. Run taskmaster to plan and get session ID:
   \`\`\`
   npm run deca:taskmaster "your request"
   \`\`\`

2. Read the module's CONTEXT.yaml:
   \`\`\`
   cat src/[module]/CONTEXT.yaml
   \`\`\`

3. After changes, verify:
   \`\`\`
   npm run deca:reconcile
   \`\`\`

4. Commit with session ID:
   \`\`\`
   git commit -m "[DECA-XXXXXXXX] Description"
   \`\`\`

## Modules

${moduleList}

## Cross-Module Rules

${crossModuleRules || 'None defined.'}
`;

  // Generate .aider
  const aiderRules = `# DECA Protocol for Aider
# Architecture: ${profile.type} (${profile.pattern})

# MANDATORY RULES:
# 1. Run: npm run deca:taskmaster "request" to plan and get session ID
# 2. Read CONTEXT.yaml before modifying any module
# 3. Run: npm run deca:reconcile after changes
# 4. Commit with: [DECA-XXXXXXXX] in message

# Modules:
${modules.map(m => `# - ${m.name} (${m.type})`).join('\n')}

# Cross-module rules:
${crossModuleRules ? crossModuleRules.split('\n').map(r => '# ' + r).join('\n') : '# None'}
`;

  if (!dryRun) {
    // CLAUDE.md - overwrite (it's DECA-specific)
    fs.writeFileSync(path.join(projectRoot, 'CLAUDE.md'), claudeMd);
    if (!created.includes('CLAUDE.md') && !updated.includes('CLAUDE.md')) {
      if (fs.existsSync(path.join(projectRoot, 'CLAUDE.md'))) {
        updated.push('CLAUDE.md');
      } else {
        created.push('CLAUDE.md');
      }
    }
    
    // .aider - overwrite (it's DECA-specific)
    const aiderExists = fs.existsSync(path.join(projectRoot, '.aider'));
    fs.writeFileSync(path.join(projectRoot, '.aider'), aiderRules);
    (aiderExists ? updated : created).push('.aider');
    
    // .github/copilot-instructions.md - PREPEND
    const githubDir = path.join(projectRoot, '.github');
    if (!fs.existsSync(githubDir)) {
      fs.mkdirSync(githubDir, { recursive: true });
    }
    
    const copilotPath = path.join(githubDir, 'copilot-instructions.md');
    const copilotDecaBlock = `# DECA Protocol (Auto-generated)

Architecture: ${profile.type} (${profile.pattern})

## Rules
1. Run \`npm run deca:taskmaster "request"\` to plan
2. Read CONTEXT.yaml before changes
3. Run \`npm run deca:reconcile\` after changes
4. Commit with \`[DECA-XXXXXXXX]\` prefix

## Modules
${moduleList}

---

`;
    
    let existingCopilot = '';
    if (fs.existsSync(copilotPath)) {
      existingCopilot = fs.readFileSync(copilotPath, 'utf-8');
      // Remove old DECA block if present
      if (existingCopilot.startsWith('# DECA Protocol')) {
        const endMarker = '---\n\n';
        const endIdx = existingCopilot.indexOf(endMarker);
        if (endIdx !== -1) {
          existingCopilot = existingCopilot.substring(endIdx + endMarker.length);
        }
      }
      updated.push('.github/copilot-instructions.md');
    } else {
      created.push('.github/copilot-instructions.md');
    }
    
    fs.writeFileSync(copilotPath, copilotDecaBlock + existingCopilot);
  }
  
  return { created, updated };
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  const args = process.argv.slice(2);
  let srcDir = './src';
  let dryRun = false;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) {
      srcDir = args[i + 1];
      i++;
    } else if (args[i] === '--dry-run') {
      dryRun = true;
    }
  }
  
  // Resolve paths
  srcDir = path.resolve(srcDir);
  const projectRoot = path.dirname(srcDir);
  
  console.log('\n');
  log('╔══════════════════════════════════════════════════════════════════════╗', MAGENTA);
  log('║                      DECA AUTO-INITIALIZE                            ║', MAGENTA);
  log('║              Zero-Config Setup for AI-Assisted Development           ║', MAGENTA);
  log('╚══════════════════════════════════════════════════════════════════════╝', MAGENTA);
  
  if (!fs.existsSync(srcDir)) {
    log(`\n❌ Source directory not found: ${srcDir}`, RED);
    process.exit(1);
  }
  
  log(`\nSource: ${srcDir}`, BLUE);
  log(`Mode: ${dryRun ? 'DRY RUN (no files written)' : 'LIVE'}`, dryRun ? YELLOW : GREEN);
  
  const totalSteps = 6;
  
  // ── Step 1: Architecture Detection ────────────────────────────────────────
  step(1, totalSteps, 'Detecting project architecture...');
  
  const profile = detectArchitecture(srcDir);
  
  log(`\n   Type: ${profile.type}`, DIM);
  log(`   Pattern: ${profile.pattern}`, DIM);
  log(`   Framework: ${profile.framework}`, DIM);
  log(`   Directories: ${profile.directories.length}`, DIM);
  
  const detections = [
    profile.hasPages && 'pages',
    profile.hasComponents && 'components',
    profile.hasServices && 'services',
    profile.hasControllers && 'controllers',
    profile.hasRoutes && 'routes',
    profile.hasStores && 'stores',
    profile.hasHooks && 'hooks',
    profile.hasLib && 'lib',
    profile.hasApi && 'api'
  ].filter(Boolean);
  
  log(`   Detected: ${detections.join(', ')}`, DIM);
  
  // ── Step 2: Analyze Dependencies ──────────────────────────────────────────
  step(2, totalSteps, 'Analyzing file dependencies...');
  
  const analyses = analyzeAllFiles(srcDir);
  log(`   Analyzed ${analyses.size} files`, DIM);
  
  let totalInternal = 0;
  let totalExternal = 0;
  for (const analysis of analyses.values()) {
    totalInternal += analysis.imports.internal.length;
    totalExternal += analysis.imports.external.length;
  }
  log(`   Found ${totalInternal} internal imports`, DIM);
  log(`   Found ${totalExternal} external package imports`, DIM);
  
  // ── Step 3: Group into Modules ────────────────────────────────────────────
  step(3, totalSteps, 'Grouping files into modules...');
  
  const modules = groupIntoModules(analyses, profile);
  log(`   Created ${modules.length} modules`, DIM);
  
  for (const mod of modules) {
    log(`   - ${mod.name} (${mod.type}): ${mod.files.length} files`, DIM);
  }
  
  // ── Step 4: Generate Manifests ────────────────────────────────────────────
  step(4, totalSteps, 'Generating CONTEXT.yaml manifests...');
  
  for (const mod of modules) {
    const manifestContent = generateManifestContent(mod, profile, analyses);
    const manifestPath = path.join(srcDir, mod.path, 'CONTEXT.yaml');
    
    if (dryRun) {
      log(`   [DRY RUN] Would create: ${manifestPath}`, YELLOW);
    } else {
      // Ensure directory exists
      const dir = path.dirname(manifestPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(manifestPath, manifestContent);
      log(`   ✓ Created: ${path.relative(projectRoot, manifestPath)}`, GREEN);
    }
  }
  
  // ── Step 5: Generate Baseline ─────────────────────────────────────────────
  step(5, totalSteps, 'Generating violation baseline...');
  
  const baseline = generateBaseline(srcDir, profile, analyses);
  baseline.counts.modules = modules.length;
  
  const baselinePath = path.join(projectRoot, 'DECA_BASELINE.json');
  
  if (dryRun) {
    log(`   [DRY RUN] Would create: DECA_BASELINE.json`, YELLOW);
  } else {
    fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));
    log(`   ✓ Created: DECA_BASELINE.json`, GREEN);
  }
  
  log(`   Circular dependencies: ${baseline.known_issues.circular_dependencies.length}`, DIM);
  log(`   Orphan files: ${baseline.known_issues.orphan_files.length}`, DIM);
  
  // ── Step 5b: Generate Master Ledger ───────────────────────────────────────
  log(`\n   Generating master ledger (codebase_context.yaml)...`, DIM);
  
  const ledger = generateMasterLedger(modules, profile, baseline, srcDir, analyses);
  const ledgerPath = path.join(projectRoot, 'codebase_context.yaml');
  
  if (dryRun) {
    log(`   [DRY RUN] Would create: codebase_context.yaml`, YELLOW);
  } else {
    fs.writeFileSync(ledgerPath, ledger);
    log(`   ✓ Created: codebase_context.yaml (Master Ledger)`, GREEN);
  }
  
  // ── Step 6: Generate Session Prompt ───────────────────────────────────────
  step(6, totalSteps, 'Generating AI session prompt...');
  
  const sessionPrompt = generateSessionPrompt(profile);
  const promptPath = path.join(projectRoot, 'DECA_SESSION_PROMPT.md');
  
  if (dryRun) {
    log(`   [DRY RUN] Would create: DECA_SESSION_PROMPT.md`, YELLOW);
  } else {
    fs.writeFileSync(promptPath, sessionPrompt);
    log(`   ✓ Created: DECA_SESSION_PROMPT.md`, GREEN);
  }
  
  // ── Step 7: Install Git Hooks ─────────────────────────────────────────────
  const gitDir = path.join(projectRoot, '.git');
  if (fs.existsSync(gitDir) && !dryRun) {
    log(`\n   Installing git hooks for automatic enforcement...`, DIM);
    
    const hooksDir = path.join(gitDir, 'hooks');
    if (!fs.existsSync(hooksDir)) {
      fs.mkdirSync(hooksDir, { recursive: true });
    }
    
    // Create pre-commit hook
    const preCommitHook = `#!/bin/bash
# DECA Pre-Commit Hook - Auto-installed by deca-init
set -e
echo "Running DECA verification..."
npm run deca:reconcile --silent || { echo "❌ Reconciliation failed"; exit 1; }
npm run deca:verify --silent || { echo "❌ Verification failed"; exit 1; }
echo "✅ DECA checks passed"
`;
    fs.writeFileSync(path.join(hooksDir, 'pre-commit'), preCommitHook);
    fs.chmodSync(path.join(hooksDir, 'pre-commit'), '755');
    log(`   ✓ Installed pre-commit hook`, GREEN);
    
    // Create commit-msg hook
    const commitMsgHook = `#!/bin/bash
# DECA Commit-Msg Hook - Auto-installed by deca-init
COMMIT_MSG=$(cat "$1")
if [[ ! "$COMMIT_MSG" =~ \\[DECA-[A-Z0-9]+\\] ]] && [[ ! "$COMMIT_MSG" =~ \\[HUMAN\\] ]]; then
    echo "❌ Commit blocked: Missing session ID"
    echo "Required format: [DECA-XXXXXXXX] Your message"
    echo "Or for human commits: [HUMAN] Your message"
    exit 1
fi
`;
    fs.writeFileSync(path.join(hooksDir, 'commit-msg'), commitMsgHook);
    fs.chmodSync(path.join(hooksDir, 'commit-msg'), '755');
    log(`   ✓ Installed commit-msg hook`, GREEN);
  }
  
  // ── Step 8: Generate AI Rules ─────────────────────────────────────────────
  log(`\n   Generating AI assistant rules...`, DIM);
  
  const sessionId = `DECA-${Date.now().toString(36).toUpperCase()}`;
  const aiRulesResult = generateAIRules(projectRoot, profile, modules, sessionId, dryRun);
  
  if (dryRun) {
    log(`   [DRY RUN] Would create/update: .cursorrules, CLAUDE.md, .aider`, YELLOW);
  } else {
    for (const file of aiRulesResult.created) {
      log(`   ✓ Created: ${file}`, GREEN);
    }
    for (const file of aiRulesResult.updated) {
      log(`   ✓ Updated: ${file} (DECA prepended)`, YELLOW);
    }
  }
  
  // ── Summary ───────────────────────────────────────────────────────────────
  header('DECA INITIALIZATION COMPLETE');
  
  log(`\n📊 Summary:`, BOLD);
  log(`   Architecture: ${profile.type} (${profile.pattern})`, RESET);
  log(`   Framework: ${profile.framework}`, RESET);
  log(`   Modules: ${modules.length}`, RESET);
  log(`   Files analyzed: ${analyses.size}`, RESET);
  log(`   Baseline issues: ${baseline.counts.issues}`, baseline.counts.issues > 0 ? YELLOW : GREEN);
  
  log(`\n📁 Files created:`, BOLD);
  log(`   - codebase_context.yaml (Master Ledger)`, RESET);
  log(`   - DECA_BASELINE.json (violations baseline)`, RESET);
  log(`   - DECA_SESSION_PROMPT.md (AI session template)`, RESET);
  log(`   - ${modules.length} CONTEXT.yaml journals`, RESET);
  log(`   - .cursorrules (Cursor AI rules)`, RESET);
  log(`   - CLAUDE.md (Claude Code rules)`, RESET);
  log(`   - .aider (Aider rules)`, RESET);
  
  log(`\n🤖 AI Assistants Configured:`, BOLD);
  log(`   Cursor, Claude Code, Aider, and GitHub Copilot`, DIM);
  log(`   AI will automatically follow DECA protocol`, DIM);
  
  log(`\n🚀 Next steps:`, BOLD);
  log(`   1. Commit all DECA files to version control`, RESET);
  log(`   2. Open project in Cursor/VS Code - rules auto-applied`, RESET);
  log(`   3. AI sessions will enforce DECA automatically`, RESET);
  
  log(`\n💡 Session Workflow:`, BOLD);
  log(`   1. User: "Start DECA session"`, DIM);
  log(`   2. Agent: Acknowledges with session ID`, DIM);
  log(`   3. Agent: Runs taskmaster for PRD`, DIM);
  log(`   4. Agent: Codes within boundaries`, DIM);
  log(`   5. User: npm run deca:reconcile`, DIM);
  log(`   6. Agent: Commits with [DECA-ID]`, DIM);
  
  log('');
}

main().catch(error => {
  log(`\n❌ Initialization failed: ${error.message}`, RED);
  console.error(error);
  process.exit(1);
});
