# FDM Toolkit - File Dependency Matrix Generator

A comprehensive static analysis toolkit that maps your entire codebase: imports, components, hooks, database usage, external APIs, and more.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Prerequisites](#prerequisites)
3. [Installation](#installation)
4. [NPM Scripts](#npm-scripts)
5. [Configuration](#configuration)
6. [Output Files](#output-files)
7. [What Gets Tracked](#what-gets-tracked)
8. [CI/CD Integration](#cicd-integration)
9. [UI Components](#ui-components)
10. [Database Integration](#database-integration)
11. [Troubleshooting](#troubleshooting)

---

## Quick Start

```bash
# 1. Install dependencies
npm install tsx xlsx @supabase/supabase-js

# 2. Create registries directory
mkdir -p docs/registries

# 3. Run the FDM generator
npm run fdm

# 4. View results
cat docs/registries/FILE_DEPENDENCY_MATRIX.json
```

---

## Prerequisites

- **Node.js 18+** (recommended: 20+)
- **npm** or **pnpm**
- **TypeScript** project with standard structure
- (Optional) Supabase project for database introspection

---

## Installation

### Step 1: Copy Scripts

Copy these files to your project's `scripts/` directory:

```
scripts/
├── run-all-fdm.ts              # Master orchestration script
├── validate-fdm.ts             # Drift detection
├── generate-fdm.ts             # Core FDM generator
├── generate-api-tree.ts        # External API tracker
├── generate-registries.ts      # Registry validation
├── generate-orphan-analysis.ts # Orphan detection
├── generate-fdm-markdown.ts    # Markdown generator
└── generate-api-tree-markdown.ts
```

### Step 2: Add NPM Scripts

Add to your `package.json`:

```json
{
  "scripts": {
    "fdm": "npx tsx scripts/run-all-fdm.ts",
    "fdm:validate": "npx tsx scripts/validate-fdm.ts",
    "fdm:generate": "npx tsx scripts/generate-fdm.ts",
    "fdm:api-tree": "npx tsx scripts/generate-api-tree.ts",
    "fdm:registries": "npx tsx scripts/generate-registries.ts",
    "fdm:orphans": "npx tsx scripts/generate-orphan-analysis.ts",
    "fdm:markdown": "npx tsx scripts/generate-fdm-markdown.ts && npx tsx scripts/generate-api-tree-markdown.ts"
  }
}
```

### Step 3: Install Dependencies

```bash
npm install --save-dev tsx
npm install xlsx @supabase/supabase-js
```

### Step 4: Create Output Directory

```bash
mkdir -p docs/registries
mkdir -p docs/Protocol
```

---

## NPM Scripts

| Command | Description |
|---------|-------------|
| `npm run fdm` | Run all generators in sequence (recommended) |
| `npm run fdm -- --skip-db` | Skip database-dependent scripts (local dev) |
| `npm run fdm:validate` | Check for drift between FDM and filesystem |
| `npm run fdm:validate -- --strict` | Fail on any warnings |
| `npm run fdm:generate` | Generate only the core FDM |
| `npm run fdm:api-tree` | Generate only the API tree |
| `npm run fdm:orphans` | Generate only orphan analysis |
| `npm run fdm:markdown` | Regenerate markdown files from JSON |

---

## Configuration

Each script has a clearly marked configuration section at the top. Key settings:

### In `generate-fdm.ts`:

```typescript
// ========== CONFIGURATION ==========
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REGISTRIES_DIR = path.join(PROJECT_ROOT, 'docs', 'registries');
const SRC_DIR = path.join(PROJECT_ROOT, 'src');
const EDGE_FUNCTIONS_DIR = path.join(PROJECT_ROOT, 'supabase', 'functions');

// Directories to scan
const SCAN_DIRECTORIES = {
  pages: 'src/pages',
  components: 'src/components',
  hooks: 'src/hooks',
  contexts: 'src/contexts',
  lib: 'src/lib',
};
// ========== END CONFIGURATION ==========
```

### In `generate-api-tree.ts`:

```typescript
// Add your external API patterns
const API_PATTERNS = [
  { pattern: /api\.stripe\.com/g, name: 'Stripe' },
  { pattern: /api\.openai\.com/g, name: 'OpenAI' },
  // Add more patterns for your APIs
];
```

### In `validate-fdm.ts`:

```typescript
// Directories to check for untracked files
const SCAN_DIRS = [
  'src/pages',
  'src/components',
  'src/hooks',
  // Add your directories
];

// Max age before warning (hours)
const MAX_AGE_HOURS = 24;
```

---

## Output Files

### JSON Files (in `docs/registries/`)

| File | Purpose |
|------|---------|
| `FILE_DEPENDENCY_MATRIX.json` | Complete dependency graph |
| `EXTERNAL_API_TREE.json` | External API usage map |
| `ROUTES.json` | Route → page → component mapping |
| `HOOKS.json` | Custom hooks registry |
| `EDGE_FUNCTIONS.json` | Supabase edge functions |
| `ORPHAN_ANALYSIS.json` | Unused file detection |
| `VALIDATION_REPORT.json` | Registry validation results |

### Markdown Files (in `docs/Protocol/`)

| File | Purpose |
|------|---------|
| `FILE_DEPENDENCY_MATRIX.md` | Human-readable FDM documentation |
| `API_TREE.md` | API documentation with endpoints |

---

## What Gets Tracked

### Per File

- **imports** - All ES6 imports (local and package)
- **imported_by** - Reverse dependency graph
- **hooks** - Custom hooks used (use* pattern)
- **components** - React components used
- **rpc_calls** - Supabase RPC function calls
- **table_operations** - Database table access
- **edge_function_calls** - Edge function invocations
- **contexts** - React contexts used
- **internal_api_calls** - Internal API patterns

### Aggregated Data

- **Hot files** - Files with 5+ importers
- **Orphaned files** - Files not imported anywhere
- **Route dependencies** - Route → dependencies chain
- **API usage stats** - Call counts per endpoint

---

## CI/CD Integration

### GitHub Actions Workflow

Create `.github/workflows/fdm-generation.yml`:

```yaml
name: FDM Generation

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

jobs:
  generate-fdm:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      
      - run: npm install
      
      - name: Generate FDM
        run: npm run fdm
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
          CI: true
          GITHUB_SESSION_ID: GH-${{ github.run_id }}-${{ github.sha }}
      
      - name: Validate FDM
        run: npm run fdm:validate
      
      - name: Commit changes
        if: github.ref == 'refs/heads/main'
        uses: stefanzweifel/git-auto-commit-action@v5
        with:
          commit_message: "chore: auto-update FDM [skip ci]"
          file_pattern: docs/registries/*.json docs/Protocol/*.md
```

### Required Secrets

For full functionality, add these secrets to your GitHub repository:

- `VITE_SUPABASE_URL` - Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key for database access

---

## UI Components

The toolkit includes a complete React UI for viewing and exploring the FDM:

### System Matrix Page

Copy `ui/SystemMatrix/` to `src/pages/Debug/SystemMatrix/` for:

- **Matrix View** - Interactive dependency explorer
- **Relationship Pairs Table** - Page:Element pairs with XLSX export
- **System Inventory Table** - Complete element inventory with XLSX export
- **Orphan Report** - Visual orphan analysis
- **SSOT Analysis** - Duplicate API call detection
- **Route Tracer** - Interactive route dependency graph

### Required Dependencies

```bash
npm install @tanstack/react-virtual xlsx lucide-react
```

### Route Setup

Add to your router:

```typescript
import SystemMatrix from '@/pages/Debug/SystemMatrix';

// In your routes
{
  path: '/debug/system-matrix',
  element: <SystemMatrix />,
}
```

---

## Database Integration

### Live Database Introspection

For real-time database schema introspection, deploy the edge function:

1. Copy `edge-functions/generate-registry-snapshot/` to `supabase/functions/`

2. Deploy:
```bash
supabase functions deploy generate-registry-snapshot
```

3. The function returns live counts of:
   - RPC functions
   - Database views
   - Tables
   - Triggers
   - Cron jobs (pg_cron)
   - Policies

### RPC Function for Validation

Create this RPC in your Supabase SQL editor:

```sql
CREATE OR REPLACE FUNCTION validate_registry_coverage()
RETURNS jsonb AS $$
DECLARE
  result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'rpc_count', (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace),
    'table_count', (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'),
    'view_count', (SELECT count(*) FROM information_schema.views WHERE table_schema = 'public'),
    'trigger_count', (SELECT count(*) FROM information_schema.triggers WHERE trigger_schema = 'public'),
    'validated_at', now()
  ) INTO result;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## Troubleshooting

### Common Issues

#### "Script not found" error

Ensure all scripts are in the `scripts/` directory and have correct paths in `run-all-fdm.ts`.

#### "Module not found" errors

```bash
npm install tsx @supabase/supabase-js xlsx
```

#### FDM validation fails with "stale entries"

Run the full FDM regeneration:
```bash
npm run fdm
```

#### Database scripts fail locally

Use the `--skip-db` flag:
```bash
npm run fdm -- --skip-db
```

#### Missing SUPABASE_SERVICE_ROLE_KEY

The registry validation script requires this for database introspection. Either:
- Add the secret to your environment
- Run with `--skip-db` flag
- Skip the `generate-registries.ts` script

### Debugging

Enable verbose output:
```bash
npm run fdm -- --verbose
```

View validation details:
```bash
npm run fdm:validate -- --verbose
```

Output as JSON for parsing:
```bash
npm run fdm:validate -- --json
```

---

## File Structure Reference

```
your-project/
├── scripts/
│   ├── run-all-fdm.ts              # Master runner
│   ├── validate-fdm.ts             # Drift detector
│   ├── generate-fdm.ts             # Core FDM
│   ├── generate-api-tree.ts        # API tree
│   ├── generate-registries.ts      # Validation
│   ├── generate-orphan-analysis.ts # Orphans
│   ├── generate-fdm-markdown.ts    # MD generator
│   └── generate-api-tree-markdown.ts
├── docs/
│   ├── registries/                 # JSON output
│   │   ├── FILE_DEPENDENCY_MATRIX.json
│   │   ├── EXTERNAL_API_TREE.json
│   │   ├── ORPHAN_ANALYSIS.json
│   │   └── ...
│   └── Protocol/                   # MD output
│       ├── FILE_DEPENDENCY_MATRIX.md
│       └── API_TREE.md
├── src/
│   └── pages/
│       └── Debug/
│           └── SystemMatrix/       # UI components
└── supabase/
    └── functions/
        └── generate-registry-snapshot/
```

---

## License

MIT - Use freely in your projects.
