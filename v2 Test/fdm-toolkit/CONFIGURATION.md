# FDM Toolkit Configuration Guide

This document details all configuration options for customizing the FDM Toolkit to your project's structure.

---

## Table of Contents

1. [Core Generator Configuration](#core-generator)
2. [API Tree Generator Configuration](#api-tree-generator)
3. [Orphan Analysis Configuration](#orphan-analysis)
4. [Validation Configuration](#validation)
5. [UI Configuration](#ui-configuration)
6. [Edge Function Configuration](#edge-function)

---

## Core Generator Configuration {#core-generator}

Located in: `scripts/generate-fdm.ts`

### Directory Paths

```typescript
// Project root (auto-detected from script location)
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Output directory for generated JSON files
const REGISTRIES_DIR = path.join(PROJECT_ROOT, 'docs', 'registries');

// Source directories to scan
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const EDGE_FUNCTIONS_DIR = path.join(PROJECT_ROOT, 'supabase', 'functions');
```

### Customizing Scanned Directories

To change which directories are scanned, modify these paths in the `main()` function:

```typescript
const pagesDir = path.join(SRC_DIR, 'pages');
const componentsDir = path.join(SRC_DIR, 'components');
const hooksDir = path.join(SRC_DIR, 'hooks');
const contextsDir = path.join(SRC_DIR, 'contexts');
const libDir = path.join(SRC_DIR, 'lib');
```

### Pattern Matching

#### Import Detection
```typescript
// Matches: import X, import { X }, import type { X }
const importPattern = /import\s+(?:type\s+)?(?:(?:\{[^}]+\}|\*\s+as\s+\w+|\w+)(?:\s*,\s*\{[^}]+\})?\s+from\s+)?['"]([^'"]+)['"]/g;
```

#### RPC Call Detection
```typescript
// Matches: .rpc('function_name') or .rpc("function_name")
const rpcPattern = /\.rpc\(['"`]([^'"`]+)['"`]/g;
```

#### Table Query Detection
```typescript
// Matches: .from('table_name') or .from("table_name")
const tablePattern = /\.from\(['"`]([^'"`]+)['"`]/g;
```

#### Edge Function Call Detection
```typescript
// Matches: .invoke('function-name')
const invokePattern = /\.invoke\(['"`]([^'"`]+)['"`]/g;
```

---

## API Tree Generator Configuration {#api-tree-generator}

Located in: `scripts/generate-api-tree.ts`

### External API Patterns

Add new external API detection patterns:

```typescript
const cjPatterns = [
  { pattern: /\/authentication\/refreshAccessToken/g, endpoint: 'CJ:REFRESH_TOKEN' },
  { pattern: /\/logistic\/freightCalculate/g, endpoint: 'CJ:FREIGHT_CALCULATE' },
  // Add more patterns here
];

const shopifyPatterns = [
  { pattern: /productCreate/g, endpoint: 'SHOPIFY:productCreate' },
  // Add more patterns here
];

// Add your own API patterns
const myApiPatterns = [
  { pattern: /\/my-api\/endpoint/g, endpoint: 'MY_API:ENDPOINT' },
];
```

### External API Registry

Define your external APIs in the `parseExternalAPIRegistry()` function:

```typescript
return [
  {
    name: 'My API',
    base_url: 'https://api.example.com/v1',
    auth_type: 'bearer',
    rate_limits: { requests: 100 },
    endpoints: [
      { name: 'GET_DATA', path: '/data', called_by: [], call_count: 0 },
    ],
  },
];
```

---

## Orphan Analysis Configuration {#orphan-analysis}

Located in: `scripts/generate-orphan-analysis.ts`

### System Exclusions

Exclude system items from orphan detection:

```typescript
// RPC functions to never flag as orphaned
const SYSTEM_RPCS = new Set([
  'graphql',
  'calculate_bulk_pricing_v2',
  // Add your system RPCs
]);

// Tables to never flag as orphaned
const SYSTEM_TABLES = new Set([
  'schema_migrations',
  'registry_counts',
  // Add your system tables
]);

// Views to never flag as orphaned
const SYSTEM_VIEWS = new Set([
  'vendor_api_docs',
  // Add your system views
]);
```

---

## Validation Configuration {#validation}

Located in: `scripts/validate-fdm.ts`

### Scan Configuration

```typescript
// Directories to validate against FDM
const SCAN_DIRS = ['src/pages', 'src/components', 'src/hooks', 'supabase/functions'];

// File extensions to consider
const VALID_EXTENSIONS = ['.ts', '.tsx'];

// Directories to ignore
const IGNORE_DIRS = ['node_modules', '.git', 'dist', 'build', '_shared', '_cron'];

// Specific files to ignore
const IGNORE_FILES = ['.DS_Store', 'index.ts', 'types.ts'];

// Maximum age (hours) before warning
const MAX_AGE_HOURS = 24;
```

### Strict Mode

Enable strict mode to fail on warnings:

```bash
npx tsx scripts/validate-fdm.ts --strict
```

---

## UI Configuration {#ui-configuration}

### Column Preferences

Located in: `hooks/useColumnPreferences.ts`

```typescript
export const MATRIX_COLUMNS: ColumnConfig[] = [
  { id: 'select', label: '', defaultVisible: true, width: 40, minWidth: 40 },
  { id: 'name', label: 'Name', defaultVisible: true, width: 250, minWidth: 150 },
  { id: 'type', label: 'Type', defaultVisible: true, width: 120, minWidth: 80 },
  // Add or modify columns
];
```

### Type Labels and Icons

Located in: `components/MatrixSidebar.tsx`

```typescript
const TYPE_ICONS: Record<ItemType, LucideIcon> = {
  route: Route,
  page: FileCode,
  // Add icons for your types
};

const TYPE_LABELS: Record<ItemType, string> = {
  route: 'Routes',
  page: 'Pages',
  // Add labels for your types
};
```

---

## Edge Function Configuration {#edge-function}

Located in: `edge-functions/generate-registry-snapshot/index.ts`

### Database Queries

The edge function uses these RPC calls to query database metadata:

- `validate_registry_coverage` - Returns counts and lists of all database objects

### Registry Counts Table

The function reads from and writes to the `registry_counts` table:

```sql
CREATE TABLE IF NOT EXISTS registry_counts (
  id TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  items JSONB NOT NULL DEFAULT '[]',
  source TEXT,
  session_id TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## Environment Variables

### Required for Database Scripts

```bash
# Supabase connection (required for generate-registries.ts)
VITE_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### Optional

```bash
# Session ID for data provenance (auto-generated if not set)
GITHUB_SESSION_ID=your-ci-session-id
```

---

## Best Practices

1. **Run FDM after major changes**: Generate fresh FDM after adding new pages, hooks, or edge functions
2. **Validate in CI/CD**: Add validation step to catch drift early
3. **Customize exclusions**: Add project-specific system items to exclusion lists
4. **Update patterns**: Add new API detection patterns as you integrate new services
5. **Keep session IDs**: Use consistent session IDs for data provenance tracking

---

## Troubleshooting

### "No RPC/Table data" in output
- Ensure `VITE_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set
- Run `generate-registries.ts` first to populate database counts

### "Orphan detected" for valid items
- Add the item to appropriate `SYSTEM_*` exclusion set
- Verify the item is actually being used in the codebase

### "Stale FDM" warning
- Re-run `npm run fdm` to regenerate
- Set `MAX_AGE_HOURS` higher if your project changes infrequently
