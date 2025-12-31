/**
 * Workflow Types
 * Types for data lineage and workflow tracing (v0.7.0)
 */

import { ParsedManifest } from './manifest';

// ============================================================================
// BASIC TYPES
// ============================================================================

export type WorkflowLayer = 'table' | 'view' | 'api' | 'function' | 'input';

export interface FieldReference {
  table: string;
  columns: string[];
}

export interface ReturnShape {
  type: string;
  fields: Record<string, string>;
}

// ============================================================================
// STEP DATA CONTRACT
// ============================================================================

export interface StepDataContract {
  reads: FieldReference[];
  receives?: string[];
  returns: ReturnShape;
  writes: FieldReference[];
}

export interface WorkflowStep {
  order: number;
  function: string;
  label: string;
  description?: string;
  file?: string;
  line?: number;
  isCritical?: boolean;
  data: StepDataContract;
  calls?: string[];
}

// ============================================================================
// WORKFLOW DEFINITION
// ============================================================================

export interface WorkflowTrigger {
  type: 'page' | 'api' | 'webhook' | 'job' | 'event';
  route?: string;
  file?: string;
  action?: string;
}

export interface WorkflowResult {
  type: 'render' | 'response' | 'event' | 'write';
  component?: string;
  file?: string;
  displays?: string[];
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  entryFunction: string;
  trigger?: WorkflowTrigger;
  steps: WorkflowStep[];
  result?: WorkflowResult;
}

// ============================================================================
// LINEAGE & IMPACT
// ============================================================================

export interface FieldLineage {
  field: string;
  readBy: string[];
  writtenBy: string[];
  flowsTo: string[];
  workflows: string[];
}

export interface ImpactAnalysis {
  target: string;
  targetType: 'table' | 'field' | 'function' | 'file' | 'workflow';
  featurePath?: string[];
  upstream: {
    files: string[];
    functions: string[];
    workflows: string[];
  };
  downstream: {
    files: string[];
    tables: string[];
    fields: string[];
    apis: string[];
  };
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  affectedCount: number;
}

// ============================================================================
// GRAPH TYPES
// ============================================================================

export interface WorkflowGraphNode {
  id: string;
  layer: WorkflowLayer;
  name: string;
  file?: string;
  isCritical?: boolean;
  metadata?: Record<string, unknown>;
}

export interface WorkflowGraphEdge {
  from: string;
  to: string;
  label?: string;
  data?: string[];
  type: 'navigation' | 'call' | 'read' | 'write' | 'flow';
}

export interface WorkflowGraph {
  nodes: Map<string, WorkflowGraphNode>;
  edges: WorkflowGraphEdge[];
  entryPoint?: string;
}

// ============================================================================
// MANIFEST EXTENSION
// ============================================================================

export interface WorkflowManifest {
  workflows?: WorkflowDefinition[];
  dataAccess?: Record<string, {
    description?: string;
    reads?: FieldReference[];
    returns?: ReturnShape;
    writes?: FieldReference[];
  }>;
}

export interface ParsedManifestWithWorkflows extends ParsedManifest {
  workflows?: WorkflowDefinition[];
  dataAccess?: Record<string, {
    description?: string;
    reads?: FieldReference[];
    returns?: ReturnShape;
    writes?: FieldReference[];
  }>;
}

// ============================================================================
// GENERATION OPTIONS
// ============================================================================

export interface WorkflowGenerateOptions {
  outputDir?: string;
  startFrom?: string;
  direction?: 'up' | 'down' | 'both';
  format?: 'user' | 'agent' | 'both';
  includeDiagrams?: boolean;
}

export interface WorkflowOutput {
  userMd: string;
  agentYaml: string;
  mermaid: string;
}

