/**
 * Generator Module - DECA Engine
 *
 * Extracted from DecaEngine.ts (v0.9.1)
 * Contains manifest/config generation functions:
 * - Feature manifest generation
 * - Directory manifest generation
 * - Context YAML generation
 * - Agent markdown creation
 * - Cursor rules generation
 * - Dependency cruiser config
 * - Git hooks installation
 * - Workflow generation
 */

import * as fs from 'fs';
import * as path from 'path';

import * as ScannerUtils from './scanner';
import * as ManifestUtils from './manifest';
import { safeTry } from '../utils/errors';

import {
  ModuleInfo,
  WorkflowData,
} from '../types';

// ============================================================================
// FEATURE PATH DETECTION
// ============================================================================

export function getFeaturePath(filePath: string): string | null {
  const patterns = [
    /^(.*[\/\\]features[\/\\][^\/\\]+)/,
    /^(.*[\/\\]modules[\/\\][^\/\\]+)/,
    /^(.*[\/\\]domains[\/\\][^\/\\]+)/,
  ];

  for (const pattern of patterns) {
    const match = filePath.match(pattern);
    if (match) {
      return match[1].replace(/\\/g, '/');
    }
  }

  return null;
}

// ============================================================================
// MANIFEST GENERATION
// ============================================================================

export async function generateFeatureManifest(
  workspacePath: string,
  featurePath: string,
  files: ModuleInfo[]
): Promise<void> {
  const contextPath = path.join(workspacePath, featurePath, 'CONTEXT.yaml');

  if (fs.existsSync(contextPath)) return;

  const allInternalImports = new Set<string>();
  const allExternalImports = new Set<string>();

  for (const file of files) {
    for (const imp of file.imports) {
      if (imp.startsWith('.') || imp.startsWith('@/') || imp.startsWith('~/')) {
        allInternalImports.add(imp);
      } else {
        allExternalImports.add(imp);
      }
    }
  }

  const relativeFiles = files.map(f => {
    const relativePath = path.relative(featurePath, f.path).replace(/\\/g, '/');
    return relativePath;
  });

  const yaml = `# DECA Context Manifest
# Generated: ${new Date().toISOString()}
# Scope: Feature/Directory

module:
  path: ${featurePath}/
  type: feature
  scope: directory
  files:
${relativeFiles.map(f => `    - "${f}"`).join('\n')}

dependencies:
  internal:
${Array.from(allInternalImports).map(i => `    - "${i}"`).join('\n') || '    # none'}
  external:
${Array.from(allExternalImports).map(i => `    - "${i}"`).join('\n') || '    # none'}

permissions:
  allowed_to_modify:
    - "${featurePath}/*"
  requires_approval:
    - "new external imports"
    - "new files"

constraints:
  max_imports: 30
  max_files: 15
  forbidden_imports: []
`;

  const dir = path.dirname(contextPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(contextPath, yaml);
}

export async function generateDirectoryManifest(
  workspacePath: string,
  dirPath: string,
  files: ModuleInfo[]
): Promise<void> {
  const contextPath = path.join(workspacePath, dirPath, 'CONTEXT.yaml');

  const moduleEntries: string[] = [];

  for (const file of files) {
    const internalImports = file.imports
      .filter(i => i.startsWith('.') || i.startsWith('@/') || i.startsWith('~/'))
      .sort();
    const externalImports = file.imports
      .filter(i => !i.startsWith('.') && !i.startsWith('@/') && !i.startsWith('~/'))
      .sort();

    let entry = `  - path: "${file.path}"
    type: ${file.type}`;

    {
      const ed = file.exportDetails ?? { functions: [], components: [], hooks: [], types: [], constants: [], raw: [] };

      const declared = new Set<string>();
      for (const fn of ed.functions) declared.add(fn.name);
      for (const c of ed.components) declared.add(c.name);
      for (const h of ed.hooks) declared.add(h.name);
      for (const t of ed.types) declared.add(t.name);
      for (const c of ed.constants) declared.add(c);

      const extraConstants =
        (file.exports ?? [])
          .filter((e) => !declared.has(e))
          .filter((e, i, arr) => arr.indexOf(e) === i);

      const constants = [...ed.constants, ...extraConstants]
        .filter((c, i, arr) => arr.indexOf(c) === i);

      const hasExports =
        ed.functions.length > 0 ||
        ed.components.length > 0 ||
        ed.hooks.length > 0 ||
        ed.types.length > 0 ||
        constants.length > 0;

      if (hasExports) {
        entry += `\n    exports:`;

        if (ed.functions.length > 0) {
          entry += `\n      functions:`;
          for (const fn of ed.functions) {
            entry += `\n        - name: "${fn.name}"`;
            if ((fn as any).async) entry += `\n          async: true`;
          }
        }

        if (ed.components.length > 0) {
          entry += `\n      components:`;
          for (const comp of ed.components) {
            entry += `\n        - name: "${comp.name}"`;
            if ((comp as any).props && (comp as any).props.length > 0) {
              entry += `\n          props: [${(comp as any).props.map((p: string) => `"${p}"`).join(', ')}]`;
            }
          }
        }

        if (ed.hooks.length > 0) {
          entry += `\n      hooks:`;
          for (const hook of ed.hooks) {
            entry += `\n        - name: "${hook.name}"`;
          }
        }

        if (ed.types.length > 0) {
          entry += `\n      types:`;
          for (const type of ed.types) {
            entry += `\n        - { name: "${type.name}", kind: "${type.kind}" }`;
          }
        }

        if (constants.length > 0) {
          entry += `\n      constants: [${constants.map((c) => `"${c}"`).join(', ')}]`;
        }
      }
    }

    entry += `\n    dependencies:
      internal: ${internalImports.length > 0 ? '\n' + internalImports.map(i => `        - "${i}"`).join('\n') : '[]'}
      external: ${externalImports.length > 0 ? '\n' + externalImports.map(i => `        - "${i}"`).join('\n') : '[]'}`;

    if (file.endpoints && file.endpoints.length > 0) {
      entry += `\n    endpoints:`;
      for (const ep of file.endpoints) {
        entry += `\n      - { method: "${ep.method}", path: "${ep.path}"${ep.handler ? `, handler: "${ep.handler}"` : ''} }`;
      }
    }

    if (file.database) {
      entry += `\n    database:`;
      if (file.database.tables.length > 0) {
        entry += `\n      tables: [${file.database.tables.map(t => `"${t}"`).join(', ')}]`;
      }
      if (file.database.rpc.length > 0) {
        entry += `\n      rpc: [${file.database.rpc.map(r => `"${r}"`).join(', ')}]`;
      }
      if (file.database.operations.length > 0) {
        entry += `\n      operations:`;
        for (const op of file.database.operations) {
          entry += `\n        - { type: "${op.type}", target: "${op.target}" }`;
        }
      }
    }

    if (file.envVars && file.envVars.length > 0) {
      entry += `\n    env_vars:`;
      for (const env of file.envVars) {
        entry += `\n      - { name: "${env.name}", required: ${env.required} }`;
      }
    }

    if (file.externalApis && file.externalApis.length > 0) {
      entry += `\n    external_apis:`;
      for (const api of file.externalApis) {
        entry += `\n      - api: "${api.api}"`;
        entry += `\n        endpoints: [${api.endpoints.map(e => `"${e}"`).join(', ')}]`;
      }
    }

    moduleEntries.push(entry);
  }

  const isFeature = ManifestUtils.isFeatureDirectory(files[0]?.path || '');
  const scopeType = isFeature ? 'feature' : 'directory';

  const yaml = `# DECA Context Manifest (v0.5.3 Enhanced)
# Generated: ${new Date().toISOString()}
# Scope: ${scopeType}
# Coverage: ${files.length} files in ${dirPath}/
#
# Each file declares:
#   - exports: what it provides (functions, components, hooks, types)
#   - dependencies: what it uses (imports)
#   - endpoints: API routes it defines
#   - database: tables/RPCs it accesses
#   - env_vars: environment variables it uses
#   - external_apis: third-party APIs it calls

directory:
  path: ${dirPath}/
  type: ${scopeType}
  scope: directory

modules:
${moduleEntries.join('\n\n')}

permissions:
  allowed_to_modify:
${files.map(f => `    - "${f.path}"`).join('\n')}
  requires_approval:
    - "new external imports"
    - "new files in directory"

constraints:
  max_files: 20
  forbidden_imports: []
`;

  const dir = path.dirname(contextPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(contextPath, yaml);
}

export async function generateContextYaml(workspacePath: string, module: ModuleInfo): Promise<void> {
  const moduleDir = path.dirname(path.join(workspacePath, module.path));
  const contextPath = path.join(moduleDir, 'CONTEXT.yaml');

  if (fs.existsSync(contextPath)) {
    try {
      const existing = fs.readFileSync(contextPath, 'utf-8');
      if (existing.includes('# DECA Context Manifest (v0.5.3 Enhanced)')) {
        return;
      }
    } catch {
      // continue and overwrite
    }
  }

  const internalImports = module.imports.filter(i => i.startsWith('.') || i.startsWith('@/') || i.startsWith('~/'));
  const externalImports = module.imports.filter(i => !i.startsWith('.') && !i.startsWith('@/') && !i.startsWith('~/'));

  const yaml = `# DECA Context Manifest
# Generated: ${new Date().toISOString()}
# Type: ${module.type}

module:
  path: ${module.path}
  type: ${module.type}

dependencies:
  internal:
${internalImports.map(i => `    - "${i}"`).join('\n') || '    # none'}
  external:
${externalImports.map(i => `    - "${i}"`).join('\n') || '    # none'}

permissions:
  allowed_to_modify:
    - "${module.path}"
  requires_approval:
    - "new external imports"
    - "changes to exports"

constraints:
  max_imports: 20
  forbidden_imports: []
`;

  fs.writeFileSync(contextPath, yaml);
}

// ============================================================================
// AGENT / RULES GENERATION
// ============================================================================

export async function createAgentMd(workspacePath: string): Promise<void> {
  const content = `# DECA Agent Instructions

## Protocol

You are operating under **DECA (Double-Entry Coding Architecture)** protocol.

### Before Modifying ANY File

1. Read the \`CONTEXT.yaml\` in that file's directory
2. Check \`permissions.allowed_to_modify\`
3. Verify your imports are in \`dependencies\`

### Adding New Imports

If you need an import not listed in \`dependencies\`:

\`\`\`
REQUIRES_MANIFEST_UPDATE:
  file: [path to file]
  new_import: [module name]
  reason: [why this import is needed]
\`\`\`

**Wait for approval before proceeding.**

### Commit Messages

Include session ID in all commits:
\`\`\`
[DECA-XXXXXX] feat: description
\`\`\`

### Forbidden Actions

- ❌ Adding undeclared imports
- ❌ Modifying CONTEXT.yaml files
- ❌ Bypassing reconciliation checks
- ❌ Working outside session boundaries

### Verification

After completing work, request:
1. \`deca.reconcile\` - Verify manifests match code
2. \`deca.verify\` - Check for violations
`;

  fs.writeFileSync(path.join(workspacePath, 'AGENT.md'), content);
}

export async function appendCursorRules(workspacePath: string): Promise<void> {
  const rulesPath = path.join(workspacePath, '.cursorrules');

  const decaSection = `

# ============================================================================
# DECA PROTOCOL
# ============================================================================

## Mandatory Steps

1. READ \`CONTEXT.yaml\` before modifying any file in that directory
2. CHECK that your imports are declared in \`dependencies\`
3. REQUEST approval via \`REQUIRES_MANIFEST_UPDATE:\` for new imports
4. INCLUDE session ID in commit messages

## Import Rules

- Only use imports listed in \`dependencies.internal\` and \`dependencies.external\`
- For new imports, emit \`REQUIRES_MANIFEST_UPDATE:\` block
- Never modify \`CONTEXT.yaml\` files directly

## Verification

Request \`deca.reconcile\` and \`deca.verify\` after making changes.
`;

  let existing = '';
  if (fs.existsSync(rulesPath)) {
    existing = fs.readFileSync(rulesPath, 'utf-8');
    if (existing.includes('DECA PROTOCOL')) return;
  }

  fs.writeFileSync(rulesPath, existing + decaSection);
}

// ============================================================================
// DEPENDENCY CRUISER CONFIG
// ============================================================================

export function getDepCruiserConfig(sourceRoots: string[]): string {
  return `/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies break DECA verification',
      from: {},
      to: { circular: true }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'Modules should be connected to the dependency graph',
      from: { orphan: true, pathNot: ['\\\\.d\\\\.ts$', '__mocks__', '__tests__'] },
      to: {}
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'Imports must resolve to actual files',
      from: {},
      to: { couldNotResolve: true }
    }
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default']
    }
  }
};
`;
}

// ============================================================================
// GIT HOOKS
// ============================================================================

export async function installGitHooks(workspacePath: string): Promise<void> {
  const gitDir = path.join(workspacePath, '.git');
  if (!fs.existsSync(gitDir)) {
    return;
  }

  const hooksDir = path.join(gitDir, 'hooks');
  if (!fs.existsSync(hooksDir)) {
    fs.mkdirSync(hooksDir, { recursive: true });
  }

  const preCommit = `#!/bin/bash
# DECA Pre-commit Hook

echo "🔍 DECA: Running pre-commit verification..."

# Check if CONTEXT.yaml modified without baseline update
status=$(git diff --cached --name-only)
if echo "$status" | grep -q "CONTEXT.yaml"; then
  if ! echo "$status" | grep -q "DECA_BASELINE.json"; then
    echo "❌ CONTEXT.yaml modified without updating baseline"
    echo "   Run: npm run deca:baseline"
    exit 1
  fi
fi

echo "✅ DECA: Pre-commit check passed"
`;

  fs.writeFileSync(path.join(hooksDir, 'pre-commit'), preCommit);
  safeTry(() => fs.chmodSync(path.join(hooksDir, 'pre-commit'), '755'), 'chmod pre-commit');
}

// ============================================================================
// WORKFLOW GENERATION
// ============================================================================

export async function generateWorkflow(workspacePath: string): Promise<WorkflowData> {
  const modules = ScannerUtils.scanModules(workspacePath);
  const nodeContexts: Record<string, any> = {};
  const subgraphs: string[] = [];

  const pages = modules.filter(m => m.type === 'page');

  let nodeIndex = 0;
  for (const page of pages) {
    const route = '/' + path.basename(page.path, path.extname(page.path)).replace(/Page$/, '').toLowerCase();
    const nodeId = `N${nodeIndex}`;

    const ctx = {
      route,
      module: page.path,
      type: 'page',
      imports: page.imports,
      exports: page.exports
    };

    nodeContexts[route] = ctx;

    const label = route.replace(/\//g, '_').replace(/-/g, '_') || 'root';
    subgraphs.push(`    subgraph ${label}["📊 ${route}"]
        ${nodeId}["${route}"]
    end`);

    nodeIndex++;
  }

  const mermaid = `flowchart TD
${subgraphs.join('\n')}

    %% Styling
${pages.map((_, i) => `    style N${i} fill:#e8f5e9`).join('\n')}
`;

  return { mermaid, nodeContexts };
}
