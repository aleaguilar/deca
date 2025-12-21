/**
 * FDM Toolkit - Matrix Data Hook
 * 
 * INTEGRATION NOTES:
 * 1. Registry JSON files are loaded at runtime to support builds without registry files
 * 2. Files are expected in public/docs/registries/ or at the paths specified below
 * 3. Missing files will result in empty defaults with logged warnings
 */

import { useState, useCallback, useEffect } from 'react';
import type { 
  MatrixItem, 
  MatrixSummary, 
  RouteTrace, 
  RegistryCounts, 
  ItemType,
  SSOTIssue 
} from '../types/matrix.types';
import type { LiveRegistrySnapshot } from './useLiveRegistryData';

// Registry file paths - UPDATE THESE PATHS FOR YOUR PROJECT
const REGISTRY_PATHS = {
  fdm: '/docs/registries/FILE_DEPENDENCY_MATRIX.json',
  routes: '/docs/registries/ROUTES.json',
  hooks: '/docs/registries/HOOKS.json',
  edgeFunctions: '/docs/registries/EDGE_FUNCTIONS.json',
  orphan: '/docs/registries/ORPHAN_ANALYSIS.json',
  validation: '/docs/registries/VALIDATION_REPORT.json',
  externalApi: '/docs/registries/EXTERNAL_API_TREE.json',
};

// Default empty structures for missing registry files
const DEFAULT_FDM = { generated_at: '', total_files: 0, summary: { pages: 0, components: 0, hooks: 0, edge_functions: 0, orphaned_files: 0, hot_files: 0 }, pages: [], components: [], hooks: [], hot_files: [], orphaned_files: [] };
const DEFAULT_ROUTES = { items: [] };
const DEFAULT_HOOKS = { items: [] };
const DEFAULT_EDGE_FUNCTIONS = { items: [] };
const DEFAULT_EXTERNAL_API = { generated_at: '', external_apis: [], summary: { total_external_apis: 0, total_endpoints: 0, used_endpoints: 0, orphaned_endpoints: 0, hot_endpoints: 0 }, endpoint_callers: {} };

/**
 * Loads a JSON registry file at runtime with fallback support.
 * Attempts dynamic import first, then fetch, then returns default value.
 */
async function loadRegistryFile<T>(path: string, defaultValue: T): Promise<T> {
  // Try dynamic import first (works with bundlers that support JSON imports)
  try {
    const module = await import(/* @vite-ignore */ `@/..${path}`);
    return module.default ?? module;
  } catch (importError) {
    // Dynamic import failed, log and try fetch
    console.debug(`[useMatrixData] Dynamic import failed for ${path}:`, importError);
  }

  // Try fetching from public directory
  try {
    const response = await fetch(path);
    if (response.ok) {
      return await response.json();
    }
    console.warn(`[useMatrixData] Registry file not found at ${path}, using default`);
  } catch (error) {
    console.warn(`[useMatrixData] Failed to load registry file ${path}:`, error);
  }

  return defaultValue;
}

// Registry data holders (loaded at runtime)
let fdmData: FDMData = DEFAULT_FDM;
let routesData: { items: RouteItem[] } = DEFAULT_ROUTES;
let hooksData: { items: HookItem[] } = DEFAULT_HOOKS;
let edgeFunctionsData: { items: EdgeFunctionItem[] } = DEFAULT_EDGE_FUNCTIONS;
let externalApiData: ExternalApiData = DEFAULT_EXTERNAL_API;
let registryDataLoaded = false;

interface FDMPage {
  path: string;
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

interface FDMData {
  generated_at: string;
  total_files: number;
  summary: {
    pages: number;
    components: number;
    hooks: number;
    edge_functions: number;
    orphaned_files: number;
    hot_files: number;
  };
  pages: FDMPage[];
  hooks?: FDMPage[];
  components?: FDMPage[];
  hot_files?: { path: string; imported_by_count: number }[];
  orphaned_files?: string[];
}

interface RouteItem {
  path: string;
  component: string;
  protected: boolean;
}

interface HookItem {
  name: string;
  path: string;
  references: number;
}

interface EdgeFunctionItem {
  name: string;
  path: string;
}

interface ExternalApiEndpoint {
  name: string;
  path: string;
  called_by: string[];
  call_count: number;
}

interface ExternalApi {
  name: string;
  base_url: string;
  auth_type: string;
  endpoints: ExternalApiEndpoint[];
}

interface ExternalApiData {
  generated_at: string;
  external_apis: ExternalApi[];
  summary: {
    total_external_apis: number;
    total_endpoints: number;
    used_endpoints: number;
    orphaned_endpoints: number;
    hot_endpoints: number;
  };
  endpoint_callers: Record<string, string[]>;
}

function normalizePosixPath(input: string): string {
  const raw = input.replace(/\\/g, '/');
  const segments = raw.split('/');
  const out: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join('/');
}

function dirnamePosix(filePath: string): string {
  const parts = filePath.split('/');
  parts.pop();
  return parts.join('/');
}

function resolveFdmImportPath(importerPath: string, importPath: string): string {
  if (importPath.startsWith('@/')) {
    return 'src/' + importPath.slice(2);
  }

  if (importPath.startsWith('./') || importPath.startsWith('../')) {
    const baseDir = dirnamePosix(importerPath);
    return normalizePosixPath(`${baseDir}/${importPath}`);
  }

  return normalizePosixPath(importPath);
}

function buildImportedByMapFromFdmEntries(entries: Array<{ path: string; imports: string[] }>): Map<string, string[]> {
  const filePaths = new Set(entries.map((e) => normalizePosixPath(e.path)));
  const importedByMap = new Map<string, string[]>();

  for (const entry of entries) {
    const importerPath = normalizePosixPath(entry.path);

    for (const imp of entry.imports || []) {
      const resolved = resolveFdmImportPath(importerPath, imp);

      const candidates = resolved.match(/\.(ts|tsx)$/)
        ? [resolved]
        : [
            `${resolved}.ts`,
            `${resolved}.tsx`,
            `${resolved}/index.ts`,
            `${resolved}/index.tsx`,
          ];

      for (const candidate of candidates) {
        if (!filePaths.has(candidate)) continue;

        const existing = importedByMap.get(candidate) || [];
        if (!existing.includes(importerPath)) {
          existing.push(importerPath);
          importedByMap.set(candidate, existing);
        }
      }
    }
  }

  return importedByMap;
}

/**
 * Loads all registry files asynchronously.
 * Should be called before using matrix data.
 */
async function loadAllRegistryFiles(): Promise<void> {
  if (registryDataLoaded) return;

  const [loadedFdm, loadedRoutes, loadedHooks, loadedEdgeFunctions, loadedExternalApi] = await Promise.all([
    loadRegistryFile<FDMData>(REGISTRY_PATHS.fdm, DEFAULT_FDM),
    loadRegistryFile<{ items: RouteItem[] }>(REGISTRY_PATHS.routes, DEFAULT_ROUTES),
    loadRegistryFile<{ items: HookItem[] }>(REGISTRY_PATHS.hooks, DEFAULT_HOOKS),
    loadRegistryFile<{ items: EdgeFunctionItem[] }>(REGISTRY_PATHS.edgeFunctions, DEFAULT_EDGE_FUNCTIONS),
    loadRegistryFile<ExternalApiData>(REGISTRY_PATHS.externalApi, DEFAULT_EXTERNAL_API),
  ]);

  fdmData = loadedFdm;
  routesData = loadedRoutes;
  hooksData = loadedHooks;
  edgeFunctionsData = loadedEdgeFunctions;
  externalApiData = loadedExternalApi;
  registryDataLoaded = true;
}

export function useMatrixData() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(registryDataLoaded);

  // Initialize registry data on mount
  useEffect(() => {
    if (!registryDataLoaded) {
      loadAllRegistryFiles()
        .then(() => setIsInitialized(true))
        .catch((err) => {
          console.error('[useMatrixData] Failed to load registry files:', err);
          setError('Failed to load registry files');
          setIsInitialized(true); // Still mark as initialized to use defaults
        });
    }
  }, []);

  // Parse all registry data into unified matrix items
  const parseMatrixItems = useCallback((liveData?: LiveRegistrySnapshot | null): MatrixItem[] => {
    const items: MatrixItem[] = [];
    const typedFdm = fdmData as FDMData;
    const typedExternalApi = externalApiData as ExternalApiData;

    const fdmEntries = [
      ...(typedFdm.pages || []),
      ...((typedFdm.components as FDMPage[]) || []),
      ...((typedFdm.hooks as FDMPage[]) || []),
      ...(((typedFdm as unknown as { edge_functions?: FDMPage[] }).edge_functions) || []),
    ];

    const importedByMap = buildImportedByMapFromFdmEntries(
      fdmEntries.map((e) => ({ path: e.path, imports: e.imports }))
    );

    const hotFilePaths = new Set((typedFdm.hot_files || []).map(f => f.path));
    const orphanedPaths = new Set(typedFdm.orphaned_files || []);

    // Parse routes
    (routesData.items as RouteItem[]).forEach((route) => {
      const id = `route:${route.path}`;
      items.push({
        id,
        name: route.path,
        path: route.path,
        type: 'route',
        status: 'valid',
        imports: [],
        importedBy: [],
        rpcs: [],
        tables: [],
        edgeFunctions: [],
        hooks: [],
        components: [route.component],
        contexts: [],
        references: 1,
        issues: []
      });
    });

    // Parse pages from FDM
    typedFdm.pages.forEach((page: FDMPage) => {
      const id = `page:${page.path}`;
      const isOrphaned = orphanedPaths.has(page.path);
      const isHot = hotFilePaths.has(page.path);
      const importedBy = importedByMap.get(page.path) ?? page.imported_by;
      
      items.push({
        id,
        name: page.path.split('/').pop() || page.path,
        path: page.path,
        type: 'page',
        status: isOrphaned ? 'orphan' : isHot ? 'hot' : 'valid',
        imports: page.imports,
        importedBy,
        rpcs: page.rpc_calls,
        tables: page.table_queries,
        edgeFunctions: page.edge_function_calls,
        hooks: page.hooks_used,
        components: page.components_used,
        contexts: page.contexts_used,
        references: importedBy.length,
        issues: []
      });
    });

    // Parse components from FDM
    if (typedFdm.components) {
      typedFdm.components.forEach((component: FDMPage) => {
        const id = `component:${component.path}`;
        const isOrphaned = orphanedPaths.has(component.path);
        const isHot = hotFilePaths.has(component.path);
        const importedBy = importedByMap.get(component.path) ?? component.imported_by ?? [];
        
        items.push({
          id,
          name: component.path.split('/').pop()?.replace('.tsx', '') || component.path,
          path: component.path,
          type: 'component',
          status: isOrphaned ? 'orphan' : isHot ? 'hot' : 'valid',
          imports: component.imports || [],
          importedBy,
          rpcs: component.rpc_calls || [],
          tables: component.table_queries || [],
          edgeFunctions: component.edge_function_calls || [],
          hooks: component.hooks_used || [],
          components: component.components_used || [],
          contexts: component.contexts_used || [],
          references: importedBy.length,
          issues: []
        });
      });
    }

    // Parse hooks from FDM (more detailed) or fallback to HOOKS.json
    if (typedFdm.hooks) {
      typedFdm.hooks.forEach((hook: FDMPage) => {
        const id = `hook:${hook.path}`;
        const isOrphaned = orphanedPaths.has(hook.path);
        const isHot = hotFilePaths.has(hook.path);
        const importedBy = importedByMap.get(hook.path) ?? hook.imported_by ?? [];
        
        items.push({
          id,
          name: hook.path.split('/').pop()?.replace('.ts', '') || hook.path,
          path: hook.path,
          type: 'hook',
          status: isOrphaned ? 'orphan' : isHot ? 'hot' : 'valid',
          imports: hook.imports || [],
          importedBy,
          rpcs: hook.rpc_calls || [],
          tables: hook.table_queries || [],
          edgeFunctions: hook.edge_function_calls || [],
          hooks: hook.hooks_used || [],
          components: hook.components_used || [],
          contexts: hook.contexts_used || [],
          references: importedBy.length,
          issues: []
        });
      });
    } else {
      // Fallback to HOOKS.json
      (hooksData.items as HookItem[]).forEach((hook) => {
        const id = `hook:${hook.name}`;
        const isOrphaned = hook.references === 0;
        
        items.push({
          id,
          name: hook.name,
          path: hook.path,
          type: 'hook',
          status: isOrphaned ? 'orphan' : 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: hook.references,
          issues: []
        });
      });
    }

    // Parse edge functions
    (edgeFunctionsData.items as EdgeFunctionItem[]).forEach((fn) => {
      const id = `edge_function:${fn.name}`;
      
      items.push({
        id,
        name: fn.name,
        path: fn.path,
        type: 'edge_function',
        status: 'valid',
        imports: [],
        importedBy: [],
        rpcs: [],
        tables: [],
        edgeFunctions: [],
        hooks: [],
        components: [],
        contexts: [],
        references: 0,
        issues: []
      });
    });

    // Parse external API endpoints
    typedExternalApi.external_apis.forEach((api) => {
      api.endpoints.forEach((endpoint) => {
        const id = `external_api:${api.name}:${endpoint.name}`;
        const isHot = endpoint.call_count >= 3;
        const isOrphaned = endpoint.call_count === 0;
        
        items.push({
          id,
          name: `${api.name}: ${endpoint.name}`,
          path: `${api.base_url}${endpoint.path}`,
          type: 'external_api',
          status: isOrphaned ? 'orphan' : isHot ? 'hot' : 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: endpoint.called_by,
          hooks: [],
          components: [],
          contexts: [],
          references: endpoint.call_count,
          calledBy: endpoint.called_by,
          issues: []
        });
      });
    });

    // Parse live database data if available
    if (liveData) {
      // RPCs from live data
      liveData.lists.rpc_functions.forEach((rpc) => {
        const id = `rpc:${rpc}`;
        items.push({
          id,
          name: rpc,
          path: `rpc/${rpc}`,
          type: 'rpc',
          status: 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: 0,
          issues: []
        });
      });

      // Tables from live data
      liveData.lists.tables.forEach((table) => {
        const id = `table:${table}`;
        items.push({
          id,
          name: table,
          path: `public/${table}`,
          type: 'table',
          status: 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: 0,
          issues: []
        });
      });

      // Views from live data
      liveData.lists.views.forEach((view) => {
        const id = `view:${view}`;
        items.push({
          id,
          name: view,
          path: `public/${view}`,
          type: 'view',
          status: 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: 0,
          issues: []
        });
      });

      // Cron jobs from live data
      liveData.lists.cron_jobs.forEach((cron) => {
        const id = `cron:${cron.name}`;
        items.push({
          id,
          name: cron.name,
          path: `cron/${cron.name}`,
          type: 'cron',
          status: cron.active ? 'valid' : 'orphan',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: 0,
          schedule: cron.schedule,
          isActive: cron.active,
          issues: []
        });
      });

      // Triggers from live data
      liveData.lists.triggers.forEach((trigger) => {
        const id = `trigger:${trigger}`;
        items.push({
          id,
          name: trigger,
          path: `trigger/${trigger}`,
          type: 'trigger',
          status: 'valid',
          imports: [],
          importedBy: [],
          rpcs: [],
          tables: [],
          edgeFunctions: [],
          hooks: [],
          components: [],
          contexts: [],
          references: 0,
          issues: []
        });
      });
    }

    return items;
  }, []);

  // Build route traces
  const buildRouteTraces = useCallback((items: MatrixItem[]): RouteTrace[] => {
    const traces: RouteTrace[] = [];

    (routesData.items as RouteItem[]).forEach((route) => {
      const page = items.find(i => i.type === 'page' && i.name === route.component);
      
      if (page) {
        traces.push({
          route: route.path,
          page: page.path,
          components: page.components,
          hooks: page.hooks,
          rpcs: page.rpcs,
          tables: page.tables,
          edgeFunctions: page.edgeFunctions,
          views: [],
          contexts: page.contexts
        });
      }
    });

    return traces;
  }, []);

  // Detect SSOT issues
  const detectSSOTIssues = useCallback((items: MatrixItem[]): SSOTIssue[] => {
    const issues: SSOTIssue[] = [];
    
    // Find duplicate RPC calls (same RPC called from multiple places without shared hook)
    const rpcUsage = new Map<string, string[]>();
    items.filter(i => i.type === 'page').forEach(page => {
      page.rpcs.forEach(rpc => {
        if (!rpcUsage.has(rpc)) rpcUsage.set(rpc, []);
        rpcUsage.get(rpc)!.push(page.path);
      });
    });

    rpcUsage.forEach((files, rpc) => {
      if (files.length > 2) {
        issues.push({
          id: `ssot:rpc:${rpc}`,
          type: 'duplicate_rpc',
          severity: 'warning',
          description: `RPC "${rpc}" is called directly from ${files.length} files`,
          affectedFiles: files,
          suggestion: `Create a shared hook like use${rpc.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('')}() to centralize this call`
        });
      }
    });

    // Find duplicate table queries
    const tableUsage = new Map<string, string[]>();
    items.filter(i => i.type === 'page').forEach(page => {
      page.tables.forEach(table => {
        if (!tableUsage.has(table)) tableUsage.set(table, []);
        tableUsage.get(table)!.push(page.path);
      });
    });

    tableUsage.forEach((files, table) => {
      if (files.length > 3) {
        issues.push({
          id: `ssot:table:${table}`,
          type: 'duplicate_table_query',
          severity: 'info',
          description: `Table "${table}" is queried directly from ${files.length} files`,
          affectedFiles: files,
          suggestion: `Consider consolidating table access through a shared hook`
        });
      }
    });

    // Find hot external API endpoints (called by 3+ edge functions)
    const externalApiItems = items.filter(i => i.type === 'external_api');
    externalApiItems.forEach(api => {
      if (api.calledBy && api.calledBy.length >= 3) {
        issues.push({
          id: `ssot:external_api:${api.name}`,
          type: 'hot_external_api',
          severity: 'info',
          description: `External API "${api.name}" is called by ${api.calledBy.length} edge functions`,
          affectedFiles: api.calledBy,
          suggestion: `Consider creating a shared module for this API endpoint`
        });
      }
    });

    return issues;
  }, []);

  // Calculate counts
  const calculateCounts = useCallback((items: MatrixItem[], issues: SSOTIssue[]): RegistryCounts => {
    return {
      routes: items.filter(i => i.type === 'route').length,
      pages: items.filter(i => i.type === 'page').length,
      components: items.filter(i => i.type === 'component').length,
      hooks: items.filter(i => i.type === 'hook').length,
      edgeFunctions: items.filter(i => i.type === 'edge_function').length,
      rpcs: items.filter(i => i.type === 'rpc').length,
      tables: items.filter(i => i.type === 'table').length,
      views: items.filter(i => i.type === 'view').length,
      crons: items.filter(i => i.type === 'cron').length,
      triggers: items.filter(i => i.type === 'trigger').length,
      externalApis: items.filter(i => i.type === 'external_api').length,
      total: items.length,
      orphaned: items.filter(i => i.status === 'orphan').length,
      ssotIssues: issues.length,
      hotFiles: items.filter(i => i.status === 'hot').length
    };
  }, []);

  // Main data loading function
  const loadMatrixData = useCallback(async (liveData?: LiveRegistrySnapshot | null): Promise<MatrixSummary> => {
    setIsLoading(true);
    setError(null);
    
    try {
      // Ensure registry files are loaded before processing
      if (!registryDataLoaded) {
        await loadAllRegistryFiles();
      }

      const items = parseMatrixItems(liveData);
      const routeTraces = buildRouteTraces(items);
      const ssotIssues = detectSSOTIssues(items);
      const counts = calculateCounts(items, ssotIssues);

      // Mark items with SSOT issues
      ssotIssues.forEach(issue => {
        issue.affectedFiles.forEach(file => {
          const item = items.find(i => i.path === file);
          if (item) {
            item.status = 'ssot_issue';
            item.issues.push(issue);
          }
        });
      });

      setIsLoading(false);
      
      return {
        counts,
        lastUpdated: (fdmData as FDMData).generated_at,
        items,
        routeTraces,
        ssotIssues
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matrix data');
      setIsLoading(false);
      throw err;
    }
  }, [parseMatrixItems, buildRouteTraces, detectSSOTIssues, calculateCounts]);

  return {
    loadMatrixData,
    isLoading,
    isInitialized,
    error
  };
}
