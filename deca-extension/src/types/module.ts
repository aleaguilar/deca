/**
 * Module Metadata Types
 * Types for scanned module information
 */

// ============================================================================
// EXPORT TYPES
// ============================================================================

export type ManifestScope = 'file' | 'directory';

export interface ExportedFunction {
  name: string;
  async: boolean;
  params?: string[];
  returnType?: string;
}

export interface ExportedComponent {
  name: string;
  props?: string[];
  isDefault?: boolean;
}

export interface ExportedHook {
  name: string;
  params?: string[];
  returns?: string;
}

export interface ExportedType {
  name: string;
  kind: 'type' | 'interface' | 'enum' | 'class';
}

export interface EndpointInfo {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'ALL';
  path: string;
  handler?: string;
}

export interface ModuleExports {
  functions: ExportedFunction[];
  components: ExportedComponent[];
  hooks: ExportedHook[];
  types: ExportedType[];
  constants: string[];
  raw: string[];
}

// ============================================================================
// DATABASE & API USAGE
// ============================================================================

export interface ModuleDatabaseUsage {
  tables: string[];
  rpc: string[];
  operations: Array<{
    type: 'select' | 'insert' | 'update' | 'delete' | 'upsert' | 'rpc' | 'invoke';
    target: string;
  }>;
}

export interface EnvVarUsage {
  name: string;
  required: boolean;
}

export interface DatabaseOperations {
  rpc: string[];
  table: string[];
  invoke: string[];
}

export interface ExternalApiCall {
  name: string;
  matches: string[];
}

// ============================================================================
// MODULE INFO
// ============================================================================

export interface ModuleInfo {
  path: string;
  imports: string[];
  exports: string[];
  type: 'page' | 'component' | 'hook' | 'utility' | 'store' | 'service' | 'module' | 'feature' | 'api';
  exportDetails?: ModuleExports;
  endpoints?: EndpointInfo[];
  database?: ModuleDatabaseUsage;
  envVars?: EnvVarUsage[];
  externalApis?: Array<{
    api: string;
    endpoints: string[];
  }>;
}

