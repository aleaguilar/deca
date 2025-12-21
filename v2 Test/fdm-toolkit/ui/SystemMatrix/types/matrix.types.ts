// Types for System Traceability Matrix

export type ItemType = 
  | 'route' 
  | 'page' 
  | 'component' 
  | 'hook' 
  | 'edge_function' 
  | 'rpc' 
  | 'table' 
  | 'view' 
  | 'cron'
  | 'trigger'
  | 'external_api';

export type ItemStatus = 'valid' | 'orphan' | 'ssot_issue' | 'review' | 'hot';

export interface MatrixItem {
  id: string;
  name: string;
  path: string;
  type: ItemType;
  status: ItemStatus;
  imports: string[];
  importedBy: string[];
  rpcs: string[];
  tables: string[];
  edgeFunctions: string[];
  hooks: string[];
  components: string[];
  contexts: string[];
  references: number;
  issues: SSOTIssue[];
  // Additional fields for specific types
  calledBy?: string[];
  schedule?: string;
  isActive?: boolean;
}

export interface SSOTIssue {
  id: string;
  type: 'duplicate_rpc' | 'duplicate_table_query' | 'magic_value' | 'missing_hook_abstraction' | 'duplicate_component' | 'hot_external_api';
  severity: 'error' | 'warning' | 'info';
  description: string;
  affectedFiles: string[];
  suggestion?: string;
}

export interface RouteTrace {
  route: string;
  page: string;
  components: string[];
  hooks: string[];
  rpcs: string[];
  tables: string[];
  edgeFunctions: string[];
  views: string[];
  contexts: string[];
}

export interface MatrixFilters {
  search: string;
  types: ItemType[];
  statuses: ItemStatus[];
  showOrphaned: boolean;
  showSSOTIssues: boolean;
  showHotFiles: boolean;
}

export interface RegistryCounts {
  routes: number;
  pages: number;
  components: number;
  hooks: number;
  edgeFunctions: number;
  rpcs: number;
  tables: number;
  views: number;
  crons: number;
  triggers: number;
  externalApis: number;
  total: number;
  orphaned: number;
  ssotIssues: number;
  hotFiles: number;
}

export interface MatrixSummary {
  counts: RegistryCounts;
  lastUpdated: string;
  items: MatrixItem[];
  routeTraces: RouteTrace[];
  ssotIssues: SSOTIssue[];
}

// Mermaid diagram types
export interface MermaidNode {
  id: string;
  label: string;
  type: ItemType;
}

export interface MermaidEdge {
  from: string;
  to: string;
  label?: string;
}

export interface MermaidDiagram {
  nodes: MermaidNode[];
  edges: MermaidEdge[];
}

// Traceability Matrix types
export type TraceabilityColumnType = 'page' | 'external_api' | 'edge_function';
export type TraceabilityRowType = 'route' | 'component' | 'hook' | 'rpc' | 'table' | 'edge_function' | 'view' | 'trigger' | 'cron' | 'external_api';

export interface TraceabilityColumn {
  id: string;
  name: string;
  path: string;
  type: TraceabilityColumnType;
}

export interface TraceabilityRow {
  id: string;
  name: string;
  path: string;
  type: TraceabilityRowType;
  group: string;
}

export interface TraceabilityCell {
  hasRelationship: boolean;
  relationshipTypes: ('import' | 'hook_usage' | 'rpc_call' | 'table_query' | 'edge_call' | 'component_usage')[];
}

export interface TraceabilityMatrix {
  columns: TraceabilityColumn[];
  rows: TraceabilityRow[];
  cells: Map<string, TraceabilityCell>; // key: `${rowId}::${colId}`
}

export interface TraceabilityMatrixFilters {
  search: string;
  columnTypes: TraceabilityColumnType[];
  rowTypes: TraceabilityRowType[];
  showOnlyWithRelationships: boolean;
}

// Relationship Pairs types for the flat table view
export type RelationshipType = 'import' | 'hook_usage' | 'rpc_call' | 'table_query' | 'edge_call' | 'component_usage' | 'route_mapping' | 'api_consumer';

export interface RelationshipPair {
  id: string;
  elementType: TraceabilityRowType;
  elementName: string;
  elementPath: string;
  targetType: TraceabilityColumnType;
  targetName: string;
  targetPath: string;
  relationshipType: RelationshipType;
}
