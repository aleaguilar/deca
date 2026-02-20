/**
 * DECA Engine - Module Scanner
 * Workspace scanning, code analysis, import/export extraction, and pattern detection
 */

import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import {
  ModuleInfo,
  ModuleExports,
  EndpointInfo,
  EnvVarUsage,
  ModuleDatabaseUsage,
  DecaConfig
} from '../types';
import { loadConfig, matchGlob } from './config';

// ============================================================================
// EXCLUSION & PATTERN MATCHING
// ============================================================================

/**
 * Check if a file path should be excluded based on glob patterns
 */
export function isExcluded(filePath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (matchGlob(filePath, pattern)) {
      return true;
    }
  }
  return false;
}

/**
 * Check if a file path matches any of the given glob patterns
 */
export function matchesAnyPattern(filePath: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (matchGlob(filePath, pattern)) return true;
  }
  return false;
}

// ============================================================================
// MODULE TYPE DETECTION
// ============================================================================

/**
 * Determine the type of a module based on its file path
 */
export function determineModuleType(modulePath: string): ModuleInfo['type'] {
  const fileName = path.basename(modulePath);

  // v0.5.3: Check for API route files first (more specific)
  // Next.js 13+ app router: route.ts in /api/ directories
  if (fileName === 'route.ts' || fileName === 'route.tsx' || fileName === 'route.js') {
    if (modulePath.includes('/api/')) {
      return 'api';
    }
  }
  // Next.js pages router API routes
  if ((modulePath.includes('/pages/api/') || modulePath.startsWith('pages/api/')) &&
      !modulePath.includes('/pages/api/_')) {
    return 'api';
  }
  // Express-style API directories
  if ((modulePath.includes('/api/routes/') || modulePath.includes('/routes/api/')) ||
      (modulePath.includes('/api/') && (fileName.includes('route') || fileName.includes('controller')))) {
    return 'api';
  }

  // Check for page patterns - including app/ at root for Next.js
  if (modulePath.includes('/pages/') ||
      modulePath.includes('/routes/') ||
      modulePath.includes('/app/') ||
      modulePath.startsWith('app/') ||
      modulePath.startsWith('pages/')) {
    return 'page';
  } else if (modulePath.includes('/hooks/') || modulePath.startsWith('hooks/') ||
             fileName.startsWith('use') && fileName[3] === fileName[3].toUpperCase()) {
    return 'hook';
  } else if (modulePath.includes('/components/') || modulePath.startsWith('components/')) {
    return 'component';
  } else if (modulePath.includes('/utils/') || modulePath.includes('/lib/') ||
             modulePath.startsWith('utils/') || modulePath.startsWith('lib/')) {
    return 'utility';
  } else if (modulePath.includes('/stores/') || modulePath.includes('/store/') ||
             modulePath.startsWith('stores/') || modulePath.startsWith('store/')) {
    return 'store';
  } else if (modulePath.includes('/services/') ||
             modulePath.startsWith('services/')) {
    return 'service';
  }
  return 'module';
}

// ============================================================================
// IMPORT EXTRACTION
// ============================================================================

/**
 * Extract imports from a file using regex patterns
 */
export function extractImports(filePath: string): string[] {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const imports: Set<string> = new Set();

    // Standard imports: import X from 'Y'
    // Also handles: import type X from 'Y', import { type X } from 'Y'
    const standardRegex = /import\s+(?:type\s+)?(?:(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+\w+|\w+))*\s+from\s+)?['"]([^'"]+)['"]/g;
    let match;
    while ((match = standardRegex.exec(content)) !== null) {
      imports.add(match[1]);
    }

    // Side-effect imports: import 'Y'
    const sideEffectRegex = /^\s*import\s+['"]([^'"]+)['"]\s*;?\s*$/gm;
    while ((match = sideEffectRegex.exec(content)) !== null) {
      imports.add(match[1]);
    }

    // Dynamic imports: import('Y') or await import('Y')
    const dynamicRegex = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((match = dynamicRegex.exec(content)) !== null) {
      imports.add(match[1]);
    }

    // Re-exports: export { X } from 'Y' or export * from 'Y'
    // Also handles: export type { X } from 'Y'
    const reExportRegex = /export\s+(?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?)\s+from\s+['"]([^'"]+)['"]/g;
    while ((match = reExportRegex.exec(content)) !== null) {
      imports.add(match[1]);
    }

    // Require statements: require('Y')
    const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
    while ((match = requireRegex.exec(content)) !== null) {
      imports.add(match[1]);
    }

    return Array.from(imports);
  } catch {
    return [];
  }
}

/**
 * Extract imports using TypeScript compiler API (more reliable than regex)
 */
export function extractImportsAST(filePath: string): string[] {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX :
                       filePath.endsWith('.jsx') ? ts.ScriptKind.JSX :
                       filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;

    const sourceFile = ts.createSourceFile(
      filePath,
      content,
      ts.ScriptTarget.Latest,
      true,
      scriptKind
    );

    const imports: Set<string> = new Set();

    const visit = (node: ts.Node): void => {
      // import X from 'Y'
      if (ts.isImportDeclaration(node)) {
        const moduleSpecifier = node.moduleSpecifier;
        if (ts.isStringLiteral(moduleSpecifier)) {
          imports.add(moduleSpecifier.text);
        }
      }

      // export { X } from 'Y'
      if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        if (ts.isStringLiteral(node.moduleSpecifier)) {
          imports.add(node.moduleSpecifier.text);
        }
      }

      // import('Y') - dynamic import, and require('Y')
      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        // Dynamic import
        if (expr.kind === ts.SyntaxKind.ImportKeyword) {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            imports.add(arg.text);
          }
        }
        // require('Y')
        if (ts.isIdentifier(expr) && expr.text === 'require') {
          const arg = node.arguments[0];
          if (arg && ts.isStringLiteral(arg)) {
            imports.add(arg.text);
          }
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return Array.from(imports);
  } catch (err) {
    // Fallback to regex if AST parsing fails
    return extractImports(filePath);
  }
}

// ============================================================================
// EXPORT EXTRACTION
// ============================================================================

/**
 * Extract simple export names from a file
 */
export function extractExports(filePath: string): string[] {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const exports: string[] = [];

    const namedRegex = /export\s+(?:const|let|var|function|class|type|interface|enum)\s+(\w+)/g;
    let match;
    while ((match = namedRegex.exec(content)) !== null) {
      exports.push(match[1]);
    }

    if (/export\s+default/.test(content)) {
      exports.push('default');
    }

    return exports;
  } catch {
    return [];
  }
}

/**
 * Extract function body starting from a position (helper for component detection)
 */
export function extractFunctionBody(content: string, startIndex: number): string | null {
  try {
    let braceCount = 0;
    let started = false;
    let bodyStart = startIndex;

    for (let i = startIndex; i < Math.min(content.length, startIndex + 5000); i++) {
      if (content[i] === '{' || content[i] === '(') {
        if (!started) {
          started = true;
          bodyStart = i;
        }
        braceCount++;
      } else if (content[i] === '}' || content[i] === ')') {
        braceCount--;
        if (started && braceCount === 0) {
          return content.slice(bodyStart, i + 1);
        }
      }
    }
    return content.slice(bodyStart, Math.min(content.length, startIndex + 500));
  } catch {
    return null;
  }
}

/**
 * Extract detailed export information (v0.5.3)
 * Provides structured data about what a module exports
 */
export function extractExportDetails(filePath: string): ModuleExports {
  const result: ModuleExports = {
    functions: [],
    components: [],
    hooks: [],
    types: [],
    constants: [],
    raw: []
  };

  try {
    const content = fs.readFileSync(filePath, 'utf-8');

    // Extract exported functions (async and regular)
    const funcRegex = /export\s+(async\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)(?:\s*:\s*([^\{]+))?/g;
    let match;
    while ((match = funcRegex.exec(content)) !== null) {
      const name = match[2];
      const isAsync = !!match[1];
      const params = match[3] ? match[3].split(',').map(p => p.trim()).filter(Boolean) : [];
      const returnType = match[4]?.trim();

      // Check if it's a hook (starts with 'use')
      if (name.startsWith('use') && name.length > 3 && name[3] === name[3].toUpperCase()) {
        result.hooks.push({ name, params, returns: returnType });
      } else {
        result.functions.push({ name, async: isAsync, params, returnType });
      }
      result.raw.push(name);
    }

    // Extract exported arrow functions/const functions
    const arrowFuncRegex = /export\s+const\s+(\w+)\s*(?::\s*[^=]+)?\s*=\s*(async\s*)?\s*(?:\([^)]*\)|[^=])\s*=>/g;
    while ((match = arrowFuncRegex.exec(content)) !== null) {
      const name = match[1];
      const isAsync = !!match[2];

      if (name.startsWith('use') && name.length > 3 && name[3] === name[3].toUpperCase()) {
        result.hooks.push({ name });
      } else {
        result.functions.push({ name, async: isAsync });
      }
      result.raw.push(name);
    }

    // Extract exported constants (non-function)
    const constRegex = /export\s+const\s+(\w+)\s*(?::\s*[^=]+)?\s*=\s*(?!async\s*\(|async\s*[^=]*=>|\([^)]*\)\s*=>|[^=]\s*=>)/g;
    while ((match = constRegex.exec(content)) !== null) {
      const name = match[1];
      if (!result.raw.includes(name)) {
        result.constants.push(name);
        result.raw.push(name);
      }
    }

    // Extract types and interfaces
    const typeRegex = /export\s+(type|interface|enum|class)\s+(\w+)/g;
    while ((match = typeRegex.exec(content)) !== null) {
      const kind = match[1] as 'type' | 'interface' | 'enum' | 'class';
      const name = match[2];
      result.types.push({ name, kind });
      result.raw.push(name);
    }

    // Detect React components (function returning JSX or React.createElement)
    // Look for capitalized exports that return JSX
    const componentRegex = /export\s+(?:default\s+)?(?:function|const)\s+([A-Z]\w*)\s*(?::\s*[^=]+)?\s*[=]?\s*(?:\([^)]*\)|[^=])\s*(?:=>|{)/g;
    while ((match = componentRegex.exec(content)) !== null) {
      const name = match[1];
      // Check if it contains JSX patterns
      const funcBody = extractFunctionBody(content, match.index);
      if (funcBody && (funcBody.includes('<') || funcBody.includes('React.createElement'))) {
        // Extract props if it's a typed component
        const propsMatch = content.slice(Math.max(0, match.index - 200), match.index + 100)
          .match(new RegExp(`${name}\\s*(?::\\s*React\\.FC<(\\w+)>|\\(\\{([^}]+)\\})`));
        const props = propsMatch ? (propsMatch[1] || propsMatch[2]?.split(',').map(p => p.trim())) : undefined;

        if (!result.components.find(c => c.name === name)) {
          result.components.push({
            name,
            props: Array.isArray(props) ? props : props ? [props] : undefined
          });
        }
      }
    }

    // Check for default export
    if (/export\s+default/.test(content)) {
      if (!result.raw.includes('default')) {
        result.raw.push('default');
      }
    }

  } catch {
    // Return empty result on error
  }

  return result;
}

// ============================================================================
// ENDPOINT & API EXTRACTION
// ============================================================================

/**
 * Convert file path to API route path
 */
export function filePathToApiRoute(filePath: string): string {
  // Remove file extension
  let route = filePath.replace(/\.(tsx?|jsx?|js)$/, '');

  // Handle Next.js app router
  if (route.includes('/app/api/')) {
    route = route.replace(/.*\/app\/api/, '/api');
    route = route.replace(/\/route$/, '');
  }
  // Handle Next.js pages router
  else if (route.includes('/pages/api/')) {
    route = route.replace(/.*\/pages\/api/, '/api');
  }

  // Handle index files
  route = route.replace(/\/index$/, '');

  // Convert dynamic segments [id] to :id
  route = route.replace(/\[([^\]]+)\]/g, ':$1');

  return route || '/';
}

/**
 * Extract API endpoints from a file (v0.5.3)
 * Detects Express.js, Next.js API routes, and similar patterns
 */
export function extractEndpoints(filePath: string, content: string): EndpointInfo[] {
  const endpoints: EndpointInfo[] = [];

  // Express.js patterns: app.get('/path', handler), router.post('/path', ...)
  const expressRegex = /(?:app|router)\.(get|post|put|delete|patch|all)\s*\(\s*['"`]([^'"`]+)['"`]/gi;
  let match;
  while ((match = expressRegex.exec(content)) !== null) {
    endpoints.push({
      method: match[1].toUpperCase() as EndpointInfo['method'],
      path: match[2]
    });
  }

  // Next.js API route pattern (file-based)
  // /pages/api/users.ts -> GET /api/users (if exports GET function)
  // /app/api/users/route.ts -> handles based on exported functions
  if (filePath.includes('/api/') || filePath.includes('/pages/api/')) {
    const apiPath = filePathToApiRoute(filePath);

    // Check for Next.js 13+ route handlers
    const nextMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
    for (const method of nextMethods) {
      if (new RegExp(`export\\s+(?:async\\s+)?function\\s+${method}\\b`).test(content) ||
          new RegExp(`export\\s+const\\s+${method}\\s*=`).test(content)) {
        endpoints.push({
          method: method as EndpointInfo['method'],
          path: apiPath,
          handler: method
        });
      }
    }

    // Legacy Next.js API routes (default export handler)
    if (/export\s+default/.test(content) && endpoints.length === 0) {
      endpoints.push({
        method: 'ALL',
        path: apiPath,
        handler: 'default'
      });
    }
  }

  return endpoints;
}

// ============================================================================
// ENVIRONMENT & METADATA EXTRACTION
// ============================================================================

/**
 * Extract environment variable usage (v0.5.3)
 */
export function extractEnvVars(content: string): EnvVarUsage[] {
  const envVars: EnvVarUsage[] = [];
  const seen = new Set<string>();

  // process.env.VAR_NAME
  const processEnvRegex = /process\.env\.(\w+)(?:\s*\|\|\s*['"`]([^'"`]*)['"`])?/g;
  let match;
  while ((match = processEnvRegex.exec(content)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      envVars.push({
        name,
        required: !match[2] // No fallback = required
      });
    }
  }

  // process.env['VAR_NAME'] or process.env["VAR_NAME"]
  const bracketRegex = /process\.env\[['"`](\w+)['"`]\]/g;
  while ((match = bracketRegex.exec(content)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      envVars.push({ name, required: true });
    }
  }

  // import.meta.env.VITE_* (Vite)
  const viteEnvRegex = /import\.meta\.env\.(\w+)/g;
  while ((match = viteEnvRegex.exec(content)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      envVars.push({ name, required: true });
    }
  }

  return envVars;
}

// ============================================================================
// DATABASE & EXTERNAL API EXTRACTION
// ============================================================================

/**
 * Extract database operations for a module (v0.5.3)
 * Reuses existing patterns but returns structured data
 */
export function extractModuleDatabaseUsage(
  content: string,
  config: DecaConfig
): ModuleDatabaseUsage | undefined {
  const dbConfig = config.databaseTracking;
  if (!dbConfig?.enabled) return undefined;

  const usage: ModuleDatabaseUsage = {
    tables: [],
    rpc: [],
    operations: []
  };

  const patterns = dbConfig.patterns;

  // Extract table accesses
  if (patterns.table) {
    const tableRegex = new RegExp(patterns.table, 'g');
    let match;
    while ((match = tableRegex.exec(content)) !== null) {
      const table = match[1];
      if (!usage.tables.includes(table)) {
        usage.tables.push(table);
      }

      // Detect operation type
      const context = content.slice(Math.max(0, match.index - 50), match.index + 100);
      let opType: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
      if (/\.insert\s*\(/.test(context)) opType = 'insert';
      else if (/\.update\s*\(/.test(context)) opType = 'update';
      else if (/\.delete\s*\(/.test(context)) opType = 'delete';
      else if (/\.upsert\s*\(/.test(context)) opType = 'upsert';

      usage.operations.push({ type: opType, target: table });
    }
  }

  // Extract RPC calls
  if (patterns.rpc) {
    const rpcRegex = new RegExp(patterns.rpc, 'g');
    let match;
    while ((match = rpcRegex.exec(content)) !== null) {
      const rpc = match[1];
      if (!usage.rpc.includes(rpc)) {
        usage.rpc.push(rpc);
      }
      usage.operations.push({ type: 'rpc', target: rpc });
    }
  }

  // Extract invoke calls
  if (patterns.invoke) {
    const invokeRegex = new RegExp(patterns.invoke, 'g');
    let match;
    while ((match = invokeRegex.exec(content)) !== null) {
      usage.operations.push({ type: 'invoke', target: match[1] });
    }
  }

  // Only return if there's actual usage
  if (usage.tables.length === 0 && usage.rpc.length === 0 && usage.operations.length === 0) {
    return undefined;
  }

  return usage;
}

/**
 * Extract external API calls for a module (v0.5.3)
 */
export function extractModuleExternalApis(
  content: string,
  config: DecaConfig
): Array<{ api: string; endpoints: string[] }> | undefined {
  const apiConfig = config.externalApiTracking;
  if (!apiConfig?.enabled) return undefined;

  const apis: Array<{ api: string; endpoints: string[] }> = [];

  for (const pattern of apiConfig.patterns) {
    const regex = new RegExp(pattern.pattern, 'g');
    const endpoints: string[] = [];
    let match;

    while ((match = regex.exec(content)) !== null) {
      const endpoint = match[1] || match[0];
      if (!endpoints.includes(endpoint)) {
        endpoints.push(endpoint);
      }
    }

    if (endpoints.length > 0) {
      apis.push({ api: pattern.name, endpoints });
    }
  }

  return apis.length > 0 ? apis : undefined;
}

// ============================================================================
// DANGEROUS PATTERN DETECTION
// ============================================================================

/**
 * Detect dangerous runtime patterns that could bypass import checks
 */
export function detectDangerousPatterns(filePath: string): string[] {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const warnings: string[] = [];

    // Use TypeScript AST to avoid false positives from comments/snippets/regex literals.
    // (Regex scanning would match our OWN detection patterns and template examples.)
    const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX :
                       filePath.endsWith('.jsx') ? ts.ScriptKind.JSX :
                       filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;

    const sourceFile = ts.createSourceFile(
      filePath,
      content,
      ts.ScriptTarget.Latest,
      true,
      scriptKind
    );

    let hasEval = false;
    let hasFunctionCtor = false;
    let hasDynamicRequire = false;
    let hasDynamicImport = false;

    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        // eval(...)
        if (ts.isIdentifier(node.expression) && node.expression.text === 'eval') {
          hasEval = true;
        }

        // require(<non-string>)
        if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
          const arg = node.arguments[0];
          if (arg && !ts.isStringLiteral(arg)) {
            hasDynamicRequire = true;
          }
        }

        // import(<non-string>)
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const arg = node.arguments[0];
          if (arg && !ts.isStringLiteral(arg)) {
            hasDynamicImport = true;
          }
        }
      }

      // new Function(...)
      if (ts.isNewExpression(node)) {
        if (ts.isIdentifier(node.expression) && node.expression.text === 'Function') {
          hasFunctionCtor = true;
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);

    if (hasEval) warnings.push(`eval() usage detected - may bypass import checks`);
    if (hasFunctionCtor) warnings.push(`Function constructor detected - may execute arbitrary code`);
    if (hasDynamicRequire) warnings.push(`Dynamic require() with variable detected`);
    if (hasDynamicImport) warnings.push(`Dynamic import() with variable detected`);

    return warnings;
  } catch {
    return [];
  }
}

// ============================================================================
// MODULE SCANNING
// ============================================================================

/**
 * Recursively scan a directory for source files (enhanced v0.5.3)
 */
function scanDirectory(
  dir: string,
  workspacePath: string,
  modules: ModuleInfo[],
  exclude: string[],
  config?: DecaConfig
): void {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(workspacePath, fullPath).replace(/\\/g, '/');

      // Skip excluded paths
      if (isExcluded(relativePath, exclude)) continue;

      // Skip hidden directories and node_modules
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
          scanDirectory(fullPath, workspacePath, modules, exclude, config);
        }
      } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
        const imports = extractImports(fullPath);
        const exports = extractExports(fullPath);
        const type = determineModuleType(relativePath);

        // v0.5.3: Enhanced module info
        const moduleInfo: ModuleInfo = {
          path: relativePath,
          imports,
          exports,
          type
        };

        // Extract enhanced metadata
        try {
          const content = fs.readFileSync(fullPath, 'utf-8');

          // Export details
          moduleInfo.exportDetails = extractExportDetails(fullPath);

          // Endpoints (for API files)
          if (type === 'api' || type === 'service' || relativePath.includes('/api/')) {
            const endpoints = extractEndpoints(relativePath, content);
            if (endpoints.length > 0) {
              moduleInfo.endpoints = endpoints;
            }
          }

          // Environment variables
          const envVars = extractEnvVars(content);
          if (envVars.length > 0) {
            moduleInfo.envVars = envVars;
          }

          // Database usage (if config provided)
          if (config) {
            const dbUsage = extractModuleDatabaseUsage(content, config);
            if (dbUsage) {
              moduleInfo.database = dbUsage;
            }

            // External API calls
            const apiCalls = extractModuleExternalApis(content, config);
            if (apiCalls) {
              moduleInfo.externalApis = apiCalls;
            }
          }
        } catch {
          // Skip enhanced extraction on error, basic info is still available
        }

        modules.push(moduleInfo);
      }
    }
  } catch (err) {
    // Directory not readable - skip silently
  }
}

/**
 * Scan modules using configuration (UPDATED in v0.2.1)
 */
export function scanModules(workspacePath: string): ModuleInfo[] {
  const config = loadConfig(workspacePath);
  const modules: ModuleInfo[] = [];

  for (const root of config.sourceRoots) {
    const rootPath = path.join(workspacePath, root);
    if (fs.existsSync(rootPath)) {
      // v0.5.3: Pass config for enhanced metadata extraction
      scanDirectory(rootPath, workspacePath, modules, config.exclude, config);
    }
  }

  return modules;
}
