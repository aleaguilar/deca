import type { RelationshipPair, RelationshipType, TraceabilityRowType, TraceabilityColumnType } from '../types/matrix.types';
import type { LiveRegistrySnapshot } from '../hooks/useLiveRegistryData';

interface FDMEntry {
  path: string;
  imports: string[];
  hooks_used: string[];
  components_used: string[];
  rpc_calls: string[];
  table_queries: string[];
  edge_function_calls: string[];
  contexts_used: string[];
  imported_by: string[];
}

interface FDMData {
  pages: FDMEntry[];
  components: FDMEntry[];
  hooks: FDMEntry[];
  edge_functions: FDMEntry[];
}

interface ExternalAPIEndpoint {
  name: string;
  path: string;
  called_by: string[];
}

interface ExternalAPI {
  name: string;
  base_url: string;
  endpoints: ExternalAPIEndpoint[];
}

interface ExternalAPIData {
  external_apis: ExternalAPI[];
}

interface RouteItem {
  path: string;
  component: string;
  protected: boolean;
}

interface RoutesData {
  items: RouteItem[];
}

function extractName(path: string): string {
  const parts = path.split('/');
  const filename = parts[parts.length - 1];
  return filename.replace(/\.(tsx?|js)$/, '');
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

export function buildRelationshipPairs(
  fdmData: FDMData | null,
  externalApiData: ExternalAPIData | null,
  liveRegistryData?: LiveRegistrySnapshot | null,
  routesData?: RoutesData | null
): RelationshipPair[] {
  const pairs: RelationshipPair[] = [];

  if (!fdmData && !liveRegistryData && !routesData) {
    return pairs;
  }

  // Build lookup maps for pages
  const pages = fdmData?.pages || [];
  const pagePathToName = new Map<string, { name: string; path: string }>();
  pages.forEach((page) => {
    const name = extractName(page.path);
    pagePathToName.set(page.path, { name, path: page.path });
  });

  // Build lookup for external APIs
  const externalApis = externalApiData?.external_apis || [];
  const apiNameToInfo = new Map<string, { name: string; path: string }>();
  externalApis.forEach((api) => {
    apiNameToInfo.set(api.name, { name: api.name, path: api.base_url });
  });

  // Helper to add a pair
  const addPair = (
    elementType: TraceabilityRowType,
    elementName: string,
    elementPath: string,
    targetType: TraceabilityColumnType,
    targetName: string,
    targetPath: string,
    relationshipType: RelationshipType
  ) => {
    pairs.push({
      id: generateId(),
      elementType,
      elementName,
      elementPath,
      targetType,
      targetName,
      targetPath,
      relationshipType,
    });
  };

  // Process routes → pages
  if (routesData?.items) {
    routesData.items.forEach((route) => {
      // Find matching page
      const matchingPage = pages.find((page) => {
        const pageName = extractName(page.path);
        return (
          pageName === route.component ||
          pageName.toLowerCase() === route.component.toLowerCase() ||
          page.path.toLowerCase().includes(route.component.toLowerCase())
        );
      });

      if (matchingPage) {
        addPair(
          'route',
          route.path,
          route.path,
          'page',
          extractName(matchingPage.path),
          matchingPage.path,
          'route_mapping'
        );
      }
    });
  }

  // Process page dependencies
  if (fdmData?.pages) {
    fdmData.pages.forEach((page) => {
      const pageName = extractName(page.path);
      const pagePath = page.path;

      // Components used by page
      page.components_used.forEach((compName) => {
        const compEntry = fdmData.components?.find(
          (c) => extractName(c.path) === compName || extractName(c.path).toLowerCase() === compName.toLowerCase()
        );
        addPair(
          'component',
          compName,
          compEntry?.path || `components/${compName}`,
          'page',
          pageName,
          pagePath,
          'component_usage'
        );
      });

      // Hooks used by page
      page.hooks_used.forEach((hookName) => {
        const hookEntry = fdmData.hooks?.find(
          (h) => extractName(h.path) === hookName || extractName(h.path).toLowerCase() === hookName.toLowerCase()
        );
        addPair(
          'hook',
          hookName,
          hookEntry?.path || `hooks/${hookName}`,
          'page',
          pageName,
          pagePath,
          'hook_usage'
        );
      });

      // Edge functions called by page
      page.edge_function_calls.forEach((efName) => {
        const efEntry = fdmData.edge_functions?.find(
          (e) => extractName(e.path) === efName || e.path.includes(efName)
        );
        addPair(
          'edge_function',
          efName,
          efEntry?.path || `supabase/functions/${efName}`,
          'page',
          pageName,
          pagePath,
          'edge_call'
        );
      });

      // RPC calls by page
      page.rpc_calls.forEach((rpcName) => {
        addPair(
          'rpc',
          rpcName,
          `public.${rpcName}`,
          'page',
          pageName,
          pagePath,
          'rpc_call'
        );
      });

      // Table queries by page
      page.table_queries.forEach((tableName) => {
        addPair(
          'table',
          tableName,
          `public.${tableName}`,
          'page',
          pageName,
          pagePath,
          'table_query'
        );
      });
    });
  }

  // Process component dependencies (imported_by pages)
  if (fdmData?.components) {
    fdmData.components.forEach((comp) => {
      const compName = extractName(comp.path);

      comp.imported_by.forEach((importerPath) => {
        const page = pages.find((p) => p.path === importerPath);
        if (page) {
          // Check if we already have this pair from components_used
          const exists = pairs.some(
            (p) =>
              p.elementType === 'component' &&
              p.elementName === compName &&
              p.targetPath === page.path
          );
          if (!exists) {
            addPair(
              'component',
              compName,
              comp.path,
              'page',
              extractName(page.path),
              page.path,
              'import'
            );
          }
        }
      });
    });
  }

  // Process hook dependencies
  if (fdmData?.hooks) {
    fdmData.hooks.forEach((hook) => {
      hook.rpc_calls.forEach((rpcName) => {
        hook.imported_by.forEach((importerPath) => {
          const page = pages.find((p) => p.path === importerPath);
          if (page) {
            addPair(
              'rpc',
              rpcName,
              `public.${rpcName}`,
              'page',
              extractName(page.path),
              page.path,
              'rpc_call'
            );
          }
        });
      });

      hook.table_queries.forEach((tableName) => {
        hook.imported_by.forEach((importerPath) => {
          const page = pages.find((p) => p.path === importerPath);
          if (page) {
            addPair(
              'table',
              tableName,
              `public.${tableName}`,
              'page',
              extractName(page.path),
              page.path,
              'table_query'
            );
          }
        });
      });

      hook.edge_function_calls.forEach((efName) => {
        const efEntry = fdmData.edge_functions?.find(
          (e) => extractName(e.path) === efName || e.path.includes(efName)
        );
        hook.imported_by.forEach((importerPath) => {
          const page = pages.find((p) => p.path === importerPath);
          if (page) {
            addPair(
              'edge_function',
              efName,
              efEntry?.path || `supabase/functions/${efName}`,
              'page',
              extractName(page.path),
              page.path,
              'edge_call'
            );
          }
        });
      });
    });
  }

  // Process external API relationships (edge functions → external APIs)
  if (externalApiData?.external_apis && fdmData?.edge_functions) {
    externalApiData.external_apis.forEach((api) => {
      api.endpoints.forEach((endpoint) => {
        endpoint.called_by.forEach((caller) => {
          const efEntry = fdmData.edge_functions?.find(
            (e) => extractName(e.path) === caller || e.path.includes(caller)
          );
          if (efEntry) {
            // Edge Function → External API
            addPair(
              'edge_function',
              extractName(efEntry.path),
              efEntry.path,
              'external_api',
              api.name,
              api.base_url,
              'edge_call'
            );
            
            // External API → Edge Function (reverse - API as element)
            addPair(
              'external_api',
              `${api.name}: ${endpoint.name}`,
              `${api.base_url}${endpoint.path}`,
              'edge_function',
              extractName(efEntry.path),
              efEntry.path,
              'api_consumer'
            );
          }
        });
      });
    });
  }

  // Deduplicate pairs
  const seen = new Set<string>();
  const uniquePairs = pairs.filter((pair) => {
    const key = `${pair.elementType}:${pair.elementPath}:${pair.targetType}:${pair.targetPath}:${pair.relationshipType}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });

  return uniquePairs;
}

export function getRelationshipTypeLabel(type: RelationshipType): string {
  const labels: Record<RelationshipType, string> = {
    import: 'Import',
    hook_usage: 'Hook Usage',
    rpc_call: 'RPC Call',
    table_query: 'Table Query',
    edge_call: 'Edge Call',
    component_usage: 'Component',
    route_mapping: 'Route Map',
    api_consumer: 'API Consumer',
  };
  return labels[type] || type;
}

export function getRelationshipTypeColor(type: RelationshipType): string {
  const colors: Record<RelationshipType, string> = {
    import: 'bg-blue-500/20 text-blue-400',
    hook_usage: 'bg-purple-500/20 text-purple-400',
    rpc_call: 'bg-green-500/20 text-green-400',
    table_query: 'bg-orange-500/20 text-orange-400',
    edge_call: 'bg-cyan-500/20 text-cyan-400',
    component_usage: 'bg-pink-500/20 text-pink-400',
    route_mapping: 'bg-emerald-500/20 text-emerald-400',
    api_consumer: 'bg-amber-500/20 text-amber-400',
  };
  return colors[type] || 'bg-muted text-muted-foreground';
}

export function getElementTypeLabel(type: TraceabilityRowType): string {
  const labels: Record<TraceabilityRowType, string> = {
    route: 'Route',
    component: 'Component',
    hook: 'Hook',
    rpc: 'RPC',
    table: 'Table',
    edge_function: 'Edge Fn',
    view: 'View',
    trigger: 'Trigger',
    cron: 'Cron',
    external_api: 'Ext API',
  };
  return labels[type] || type;
}

export function getElementTypeColor(type: TraceabilityRowType): string {
  const colors: Record<TraceabilityRowType, string> = {
    route: 'bg-emerald-500/20 text-emerald-400',
    component: 'bg-blue-500/20 text-blue-400',
    hook: 'bg-purple-500/20 text-purple-400',
    rpc: 'bg-green-500/20 text-green-400',
    table: 'bg-orange-500/20 text-orange-400',
    edge_function: 'bg-cyan-500/20 text-cyan-400',
    view: 'bg-pink-500/20 text-pink-400',
    trigger: 'bg-yellow-500/20 text-yellow-400',
    cron: 'bg-red-500/20 text-red-400',
    external_api: 'bg-amber-500/20 text-amber-400',
  };
  return colors[type] || 'bg-muted text-muted-foreground';
}

export function getTargetTypeLabel(type: TraceabilityColumnType): string {
  const labels: Record<TraceabilityColumnType, string> = {
    page: 'Page',
    external_api: 'External API',
    edge_function: 'Edge Fn',
  };
  return labels[type] || type;
}

export function getTargetTypeColor(type: TraceabilityColumnType): string {
  const colors: Record<TraceabilityColumnType, string> = {
    page: 'bg-indigo-500/20 text-indigo-400',
    external_api: 'bg-amber-500/20 text-amber-400',
    edge_function: 'bg-cyan-500/20 text-cyan-400',
  };
  return colors[type] || 'bg-muted text-muted-foreground';
}
