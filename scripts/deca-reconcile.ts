#!/usr/bin/env node

/**
 * DECA Double-Entry Reconciliation
 * 
 * This is the CORE enforcement mechanism.
 * 
 * Like a bank reconciliation:
 * - Manifest (CONTEXT.yaml) = Ledger (what we THINK we have)
 * - Actual imports in code = Cash (what we ACTUALLY have)
 * - This script = Bank statement reconciliation
 * 
 * If ledger doesn't match cash, the books don't balance → FAIL
 * 
 * Usage:
 *   npx ts-node scripts/deca-reconcile.ts
 *   npx ts-node scripts/deca-reconcile.ts --fix  # Auto-update manifests
 *   npx ts-node scripts/deca-reconcile.ts --module pages
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';

// ANSI colors
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

interface ManifestData {
  meta: {
    module: string;
    hash: string;
  };
  dependencies: {
    internal: string[];
    external: string[];
  };
  files: Array<{
    path: string;
    exports: string[];
  }>;
  routes?: {
    consumes: string[];
    provides: string[];
  };
}

interface RouteInfo {
  method: string;
  path: string;
}

interface ReconciliationResult {
  module: string;
  manifestPath: string;
  balanced: boolean;
  discrepancies: {
    // In manifest but not in code (phantom entries)
    phantom_internal: string[];
    phantom_external: string[];
    // In code but not in manifest (unrecorded transactions)
    unrecorded_internal: string[];
    unrecorded_external: string[];
    // Files in manifest but don't exist
    missing_files: string[];
    // Files exist but not in manifest
    unlisted_files: string[];
    // Route discrepancies
    phantom_routes: string[];      // In manifest but not in code
    unrecorded_routes: string[];   // In code but not in manifest
  };
}

function log(msg: string, color = RESET) {
  console.log(`${color}${msg}${RESET}`);
}

function header(title: string) {
  console.log('\n' + '═'.repeat(70));
  log(` ${title}`, BOLD);
  console.log('═'.repeat(70));
}

/**
 * Parse imports from a TypeScript/JavaScript file
 */
function parseFileImports(filePath: string, srcDir: string): { internal: Set<string>; external: Set<string> } {
  const result = { internal: new Set<string>(), external: new Set<string>() };
  
  if (!fs.existsSync(filePath)) return result;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const importRegex = /import\s+(?:{[^}]+}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  const exportStarRegex = /export\s+(?:type\s+)?\*\s+(?:as\s+\w+\s+)?from\s+['"]([^'"]+)['"]/g;
  const exportNamedRegex = /export\s+(?:type\s+)?{[^}]+}\s+from\s+['"]([^'"]+)['"]/g;
  const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const dynamicImportRegex = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  
  let match;
  
  while ((match = importRegex.exec(content)) !== null) {
    categorizeImport(match[1], filePath, srcDir, result);
  }
  
  while ((match = exportStarRegex.exec(content)) !== null) {
    categorizeImport(match[1], filePath, srcDir, result);
  }
  
  while ((match = exportNamedRegex.exec(content)) !== null) {
    categorizeImport(match[1], filePath, srcDir, result);
  }
  
  while ((match = requireRegex.exec(content)) !== null) {
    categorizeImport(match[1], filePath, srcDir, result);
  }
  
  while ((match = dynamicImportRegex.exec(content)) !== null) {
    categorizeImport(match[1], filePath, srcDir, result);
  }
  
  return result;
}

/**
 * Parse raw import specifiers from a file (legacy manifests)
 */
function parseFileImportSpecifiers(filePath: string): { internal: Set<string>; external: Set<string> } {
  const result = { internal: new Set<string>(), external: new Set<string>() };
  
  if (!fs.existsSync(filePath)) return result;
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const importRegex = /import\s+(?:{[^}]+}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  const exportStarRegex = /export\s+(?:type\s+)?\*\s+(?:as\s+\w+\s+)?from\s+['"]([^'"]+)['"]/g;
  const exportNamedRegex = /export\s+(?:type\s+)?{[^}]+}\s+from\s+['"]([^'"]+)['"]/g;
  const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const dynamicImportRegex = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  
  let match;
  
  function recordSpecifier(importPath: string) {
    if (importPath.startsWith('.') || importPath.startsWith('@/') || importPath.startsWith('~/')) {
      result.internal.add(importPath);
      return;
    }
    
    const pkgName = importPath.startsWith('@') 
      ? importPath.split('/').slice(0, 2).join('/')
      : importPath.split('/')[0];
    result.external.add(pkgName);
  }
  
  while ((match = importRegex.exec(content)) !== null) {
    recordSpecifier(match[1]);
  }
  
  while ((match = exportStarRegex.exec(content)) !== null) {
    recordSpecifier(match[1]);
  }
  
  while ((match = exportNamedRegex.exec(content)) !== null) {
    recordSpecifier(match[1]);
  }
  
  while ((match = requireRegex.exec(content)) !== null) {
    recordSpecifier(match[1]);
  }
  
  while ((match = dynamicImportRegex.exec(content)) !== null) {
    recordSpecifier(match[1]);
  }
  
  return result;
}

function categorizeImport(
  importPath: string, 
  filePath: string, 
  srcDir: string, 
  result: { internal: Set<string>; external: Set<string> }
) {
  if (importPath.startsWith('.') || importPath.startsWith('@/') || importPath.startsWith('~/')) {
    // Internal import
    let resolved: string;
    if (importPath.startsWith('@/') || importPath.startsWith('~/')) {
      resolved = importPath.replace(/^[@~]\//, '');
    } else {
      const fileDir = path.dirname(filePath);
      resolved = path.relative(srcDir, path.resolve(fileDir, importPath));
    }
    
    // Normalize - find actual file
    const extensions = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'];
    for (const ext of extensions) {
      const tryPath = resolved + ext;
      const fullTryPath = path.join(srcDir, tryPath);
      if (fs.existsSync(fullTryPath)) {
        resolved = tryPath;
        break;
      }
    }
    
    // Normalize to module path (e.g., "components/ui/DataTable.tsx" → "components/ui")
    const parts = resolved.split('/');
    if (parts.length >= 2) {
      // Use directory as module reference
      const moduleRef = parts.slice(0, 2).join('/');
      result.internal.add(moduleRef);
    } else {
      result.internal.add(resolved);
    }
  } else {
    // External import
    const pkgName = importPath.startsWith('@') 
      ? importPath.split('/').slice(0, 2).join('/')
      : importPath.split('/')[0];
    result.external.add(pkgName);
  }
}

/**
 * Extract consumed routes from file content
 */
function extractConsumedRoutes(content: string): Set<string> {
  const routes = new Set<string>();
  
  const patterns = [
    // fetch('/api/...')
    { regex: /fetch\s*\(\s*[`'"](\/api\/[^`'"?]+)/g, method: 'GET' },
    // fetch with method
    { regex: /fetch\s*\(\s*[`'"](\/api\/[^`'"?]+)[`'"]\s*,\s*\{[^}]*method\s*:\s*[`'"](\w+)[`'"]/g, methodGroup: 2 },
    // axios.get/post/etc
    { regex: /axios\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/api\/[^`'"?]+)/gi, methodGroup: 1 },
    // useSWR, useQuery
    { regex: /(?:useSWR|useQuery)\s*\(\s*[`'"](\/api\/[^`'"?]+)/g, method: 'GET' },
    // supabase.from('table')
    { regex: /supabase\s*\.\s*from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)/g, method: 'SUPABASE' },
    // Generic /api/ pattern
    { regex: /[`'"](\/api\/[a-zA-Z0-9\-_\/]+)[`'"]/g, method: 'GET' },
  ];
  
  for (const pattern of patterns) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(content)) !== null) {
      let routePath = match[1];
      let method = pattern.method || 'GET';
      
      if ((pattern as any).methodGroup) {
        method = (match[(pattern as any).methodGroup] || 'GET').toUpperCase();
        routePath = match[(pattern as any).methodGroup === 1 ? 2 : 1];
      }
      
      if (!routePath) continue;
      
      // Normalize path
      routePath = routePath
        .replace(/\$\{[^}]+\}/g, '{param}')
        .replace(/:([a-zA-Z_]\w*)/g, '{$1}')
        .replace(/\/$/, '');
      
      if (routePath.length > 0) {
        routes.add(`${method} ${routePath}`);
      }
    }
  }
  
  return routes;
}

function normalizeLegacyFilePath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('src/') ? normalized.slice(4) : normalized;
}

function toLegacyFilePath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('src/') ? normalized : `src/${normalized}`;
}

/**
 * Get all actual routes consumed by a module
 */
function getActualRoutes(modulePath: string, srcDir: string): Set<string> {
  const routes = new Set<string>();
  const moduleDir = path.join(srcDir, modulePath);
  
  if (!fs.existsSync(moduleDir)) return routes;
  
  function scanDir(dir: string) {
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory()) {
        // Don't recurse into sub-modules
        const relPath = path.relative(srcDir, fullPath);
        const parts = relPath.split(path.sep);
        if (parts.length <= 2) {
          scanDir(fullPath);
        }
      } else if (/\.(ts|tsx|js|jsx)$/.test(item) && !item.endsWith('.d.ts')) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        for (const route of extractConsumedRoutes(content)) {
          routes.add(route);
        }
      }
    }
  }
  
  scanDir(moduleDir);
  return routes;
}

/**
 * Get all actual imports for a module (NOT including sub-modules)
 */
function getActualImports(modulePath: string, srcDir: string): { internal: Set<string>; external: Set<string> } {
  const result = { internal: new Set<string>(), external: new Set<string>() };
  const moduleDir = path.join(srcDir, modulePath);
  
  if (!fs.existsSync(moduleDir)) return result;
  
  function scanDir(dir: string) {
    const items = fs.readdirSync(dir);
    
    // If this is a sub-module (has its own CONTEXT.yaml), skip it
    if (dir !== moduleDir && items.includes('CONTEXT.yaml')) {
      return;
    }
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.')) {
        scanDir(fullPath);
      } else if (stat.isFile() && /\.(ts|tsx|js|jsx)$/.test(item) && !item.endsWith('.d.ts')) {
        const fileImports = parseFileImports(fullPath, srcDir);
        fileImports.internal.forEach(i => {
          // Don't count imports within the same module
          if (!i.startsWith(modulePath + '/') && i !== modulePath) {
            result.internal.add(i);
          }
        });
        fileImports.external.forEach(e => result.external.add(e));
      }
    }
  }
  
  scanDir(moduleDir);
  return result;
}

/**
 * Get actual files in a module (NOT including sub-modules)
 */
function getActualFiles(modulePath: string, srcDir: string): Set<string> {
  const files = new Set<string>();
  const moduleDir = path.join(srcDir, modulePath);
  
  if (!fs.existsSync(moduleDir)) return files;
  
  function scanDir(dir: string) {
    const items = fs.readdirSync(dir);
    
    // If this is a sub-module (has its own CONTEXT.yaml), skip it
    if (dir !== moduleDir && items.includes('CONTEXT.yaml')) {
      return;
    }
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory() && !item.startsWith('.')) {
        scanDir(fullPath);
      } else if (stat.isFile() && /\.(ts|tsx|js|jsx)$/.test(item) && !item.endsWith('.d.ts') && item !== 'CONTEXT.yaml') {
        files.add(path.relative(srcDir, fullPath));
      }
    }
  }
  
  scanDir(moduleDir);
  return files;
}

function buildLegacyManifestState(
  modules: Array<{ path?: string; dependencies?: { internal?: string[]; external?: string[] } }>,
  srcDir: string,
  modulePath: string
): { internal: Set<string>; external: Set<string>; files: Set<string> } {
  const internal = new Set<string>();
  const external = new Set<string>();
  const files = new Set<string>();
  
  for (const moduleEntry of modules) {
    if (!moduleEntry?.path) continue;
    const relPath = normalizeLegacyFilePath(moduleEntry.path);
    if (relPath) {
      files.add(relPath);
    }
    
    const deps = moduleEntry.dependencies || {};
    const internalDeps = Array.isArray(deps.internal) ? deps.internal : [];
    const externalDeps = Array.isArray(deps.external) ? deps.external : [];
    const filePath = relPath ? path.join(srcDir, relPath) : '';
    
    for (const dep of internalDeps) {
      categorizeImport(dep, filePath, srcDir, { internal, external });
    }
    
    for (const dep of externalDeps) {
      categorizeImport(dep, filePath, srcDir, { internal, external });
    }
  }
  
  const modulePrefix = modulePath ? `${modulePath}/` : '';
  for (const dep of Array.from(internal)) {
    if (dep === modulePath || (modulePrefix && dep.startsWith(modulePrefix))) {
      internal.delete(dep);
    }
  }
  
  return { internal, external, files };
}

/**
 * Load and parse a CONTEXT.yaml manifest
 */
function loadManifest(manifestPath: string): ManifestData | null {
  if (!fs.existsSync(manifestPath)) return null;
  
  try {
    const content = fs.readFileSync(manifestPath, 'utf-8');
    return yaml.parse(content);
  } catch {
    return null;
  }
}

/**
 * Reconcile a single module
 */
function reconcileModule(modulePath: string, srcDir: string): ReconciliationResult {
  const manifestPath = path.join(srcDir, modulePath, 'CONTEXT.yaml');
  const manifest = loadManifest(manifestPath);
  
  const result: ReconciliationResult = {
    module: modulePath,
    manifestPath,
    balanced: true,
    discrepancies: {
      phantom_internal: [],
      phantom_external: [],
      unrecorded_internal: [],
      unrecorded_external: [],
      missing_files: [],
      unlisted_files: [],
      phantom_routes: [],
      unrecorded_routes: []
    }
  };
  
  if (!manifest) {
    log(`   ⚠️  Could not load manifest: ${manifestPath}`, YELLOW);
    result.balanced = false;
    return result;
  }
  
  // Get actual state from code
  const actualImports = getActualImports(modulePath, srcDir);
  const actualFiles = getActualFiles(modulePath, srcDir);
  const actualRoutes = getActualRoutes(modulePath, srcDir);
  
  const legacyModules = Array.isArray((manifest as any).modules) ? (manifest as any).modules : null;
  const useLegacyManifest = Boolean(legacyModules && (!manifest.dependencies || !manifest.files));
  
  let manifestInternal = new Set<string>();
  let manifestExternal = new Set<string>();
  let manifestFiles = new Set<string>();
  let manifestRoutes = new Set<string>();
  
  if (useLegacyManifest) {
    const legacyState = buildLegacyManifestState(legacyModules, srcDir, modulePath);
    manifestInternal = legacyState.internal;
    manifestExternal = legacyState.external;
    manifestFiles = legacyState.files;
    // Legacy manifests may still have a routes section at the top level
    const legacyRoutesRaw = (manifest as any).routes?.consumes || [];
    manifestRoutes = new Set(
      Array.isArray(legacyRoutesRaw) ? legacyRoutesRaw : []
    );
  } else {
    // Get manifest state (handle missing/empty arrays)
    const manifestInternalRaw = manifest.dependencies?.internal || [];
    const manifestExternalRaw = manifest.dependencies?.external || [];
    
    // Handle YAML parsing quirk: empty array might be parsed as string "[]"
    manifestInternal = new Set(
      Array.isArray(manifestInternalRaw) ? manifestInternalRaw : []
    );
    manifestExternal = new Set(
      Array.isArray(manifestExternalRaw) ? manifestExternalRaw : []
    );
    manifestFiles = new Set(
      (manifest.files || []).map(f => typeof f === 'object' ? f.path : f)
    );
    
    // Get manifest routes
    const manifestRoutesRaw = manifest.routes?.consumes || [];
    manifestRoutes = new Set(
      Array.isArray(manifestRoutesRaw) ? manifestRoutesRaw : []
    );
  }
  
  // RECONCILIATION: Compare ledger vs cash
  
  // 1. Phantom entries (in manifest but not in code)
  for (const dep of manifestInternal) {
    if (!actualImports.internal.has(dep)) {
      result.discrepancies.phantom_internal.push(dep);
      result.balanced = false;
    }
  }
  
  for (const dep of manifestExternal) {
    // Allow common React packages that might be implicit
    const implicitDeps = ['react', 'react-dom'];
    if (!actualImports.external.has(dep) && !implicitDeps.includes(dep)) {
      result.discrepancies.phantom_external.push(dep);
      result.balanced = false;
    }
  }
  
  // 2. Unrecorded transactions (in code but not in manifest)
  for (const dep of actualImports.internal) {
    if (!manifestInternal.has(dep)) {
      result.discrepancies.unrecorded_internal.push(dep);
      result.balanced = false;
    }
  }
  
  for (const dep of actualImports.external) {
    if (!manifestExternal.has(dep)) {
      result.discrepancies.unrecorded_external.push(dep);
      result.balanced = false;
    }
  }
  
  // 3. Missing files (in manifest but don't exist)
  for (const file of manifestFiles) {
    const fullPath = path.join(srcDir, file);
    if (!fs.existsSync(fullPath)) {
      result.discrepancies.missing_files.push(file);
      result.balanced = false;
    }
  }
  
  // 4. Unlisted files (exist but not in manifest)
  for (const file of actualFiles) {
    if (!manifestFiles.has(file)) {
      result.discrepancies.unlisted_files.push(file);
      result.balanced = false;
    }
  }
  
  // 5. Route reconciliation
  // Phantom routes (in manifest but not in code)
  for (const route of manifestRoutes) {
    if (!actualRoutes.has(route)) {
      result.discrepancies.phantom_routes.push(route);
      result.balanced = false;
    }
  }
  
  // Unrecorded routes (in code but not in manifest)
  for (const route of actualRoutes) {
    if (!manifestRoutes.has(route)) {
      result.discrepancies.unrecorded_routes.push(route);
      result.balanced = false;
    }
  }
  
  return result;
}

const IGNORED_DIRS = new Set(['node_modules']);

function shouldScanDirectory(name: string): boolean {
  return !name.startsWith('.') && !IGNORED_DIRS.has(name);
}

/**
 * Find all modules with CONTEXT.yaml
 */
function findAllModules(srcDir: string): string[] {
  const modules: string[] = [];
  
  function scanDir(dir: string, relativePath = ''): void {
    if (!fs.existsSync(dir)) return;
    
    const items = fs.readdirSync(dir);
    
    // Check if this directory has a CONTEXT.yaml
    if (items.includes('CONTEXT.yaml')) {
      modules.push(relativePath);
    }
    
    for (const item of items) {
      if (!shouldScanDirectory(item)) continue;
      
      const fullPath = path.join(dir, item);
      const stat = fs.statSync(fullPath);
      
      if (stat.isDirectory()) {
        scanDir(fullPath, relativePath ? `${relativePath}/${item}` : item);
      }
    }
  }
  
  scanDir(srcDir);
  return modules;
}

/**
 * Generate fix for a module (update manifest to match code)
 */
function generateFix(result: ReconciliationResult, srcDir: string): string {
  const { manifestPath } = result;
  const manifest = loadManifest(manifestPath);
  
  if (!manifest) return '';
  
  const legacyModules = Array.isArray((manifest as any).modules) ? (manifest as any).modules : null;
  const useLegacyManifest = Boolean(legacyModules && (!manifest.dependencies || !manifest.files));
  
  if (useLegacyManifest) {
    return generateLegacyFix(result, srcDir, manifest);
  }
  
  // Update internal dependencies
  if (!manifest.dependencies) {
    manifest.dependencies = { internal: [], external: [] };
  }
  if (!manifest.dependencies.internal) {
    manifest.dependencies.internal = [];
  }
  if (!manifest.dependencies.external) {
    manifest.dependencies.external = [];
  }
  
  const newInternal = new Set(manifest.dependencies.internal || []);
  result.discrepancies.phantom_internal.forEach(d => newInternal.delete(d));
  result.discrepancies.unrecorded_internal.forEach(d => newInternal.add(d));
  
  // Update external dependencies
  const newExternal = new Set(manifest.dependencies.external || []);
  result.discrepancies.phantom_external.forEach(d => newExternal.delete(d));
  result.discrepancies.unrecorded_external.forEach(d => newExternal.add(d));
  
  // Update files
  const normalizedFiles = (manifest.files || []).map(f => 
    typeof f === 'string' ? { path: f, exports: [] } : f
  );
  const newFiles = normalizedFiles.filter(f => 
    !result.discrepancies.missing_files.includes(f.path)
  );
  
  // Add unlisted files
  for (const file of result.discrepancies.unlisted_files) {
    newFiles.push({ path: file, exports: [] });
  }
  
  // Update routes
  if (!manifest.routes) {
    manifest.routes = { consumes: [], provides: [] };
  }
  if (!manifest.routes.consumes) {
    manifest.routes.consumes = [];
  }
  if (!manifest.routes.provides) {
    manifest.routes.provides = [];
  }
  const newRoutes = new Set(manifest.routes.consumes || []);
  result.discrepancies.phantom_routes.forEach(r => newRoutes.delete(r));
  result.discrepancies.unrecorded_routes.forEach(r => newRoutes.add(r));
  
  manifest.dependencies.internal = Array.from(newInternal).sort();
  manifest.dependencies.external = Array.from(newExternal).sort();
  manifest.files = newFiles.sort((a, b) => a.path.localeCompare(b.path));
  manifest.routes.consumes = Array.from(newRoutes).sort();
  
  if (!manifest.meta) {
    manifest.meta = { module: result.module, hash: '' };
  } else if (!manifest.meta.module) {
    manifest.meta.module = result.module;
  }
  manifest.meta.hash = generateHash(JSON.stringify(manifest));
  
  return yaml.stringify(manifest);
}

function generateLegacyFix(result: ReconciliationResult, srcDir: string, manifest: any): string {
  const modulePath = result.module;
  const actualFiles = Array.from(getActualFiles(modulePath, srcDir));
  const moduleEntries = Array.isArray(manifest.modules) ? manifest.modules : [];
  const moduleEntryMap = new Map<string, any>();
  
  for (const entry of moduleEntries) {
    if (!entry?.path) continue;
    moduleEntryMap.set(normalizeLegacyFilePath(entry.path), entry);
  }
  
  const updatedModules: any[] = [];
  
  for (const file of actualFiles) {
    const fullPath = path.join(srcDir, file);
    const imports = parseFileImportSpecifiers(fullPath);
    const dependencies = {
      internal: Array.from(imports.internal).sort(),
      external: Array.from(imports.external).sort()
    };
    
    const existing = moduleEntryMap.get(file);
    if (existing) {
      updatedModules.push({
        ...existing,
        path: existing.path || toLegacyFilePath(file),
        dependencies
      });
    } else {
      updatedModules.push({
        path: toLegacyFilePath(file),
        type: 'module',
        dependencies
      });
    }
  }
  
  manifest.modules = updatedModules.sort((a, b) => {
    const left = a.path || '';
    const right = b.path || '';
    return left.localeCompare(right);
  });
  
  return yaml.stringify(manifest);
}

function generateHash(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(16, '0');
}

async function main() {
  const args = process.argv.slice(2);
  let srcDir = './deca-extension/src';
  let fixMode = false;
  let targetModule: string | null = null;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) {
      srcDir = args[i + 1];
      i++;
    } else if (args[i] === '--fix') {
      fixMode = true;
    } else if (args[i] === '--module' && args[i + 1]) {
      targetModule = args[i + 1];
      i++;
    }
  }
  
  srcDir = path.resolve(srcDir);
  
  header('DECA DOUBLE-ENTRY RECONCILIATION');
  log(`\nSource: ${srcDir}`, BLUE);
  log(`Mode: ${fixMode ? 'FIX (will update manifests)' : 'AUDIT (read-only)'}`, fixMode ? YELLOW : CYAN);
  
  // Find modules to reconcile
  let modules = findAllModules(srcDir);
  if (targetModule) {
    modules = modules.filter(m => m === targetModule || m.startsWith(targetModule + '/'));
  }
  
  if (modules.length === 0) {
    log('\n⚠️  No modules with CONTEXT.yaml found', YELLOW);
    log('   Run `npx ts-node deca-init.ts` first', DIM);
    process.exit(1);
  }
  
  log(`\nModules to reconcile: ${modules.length}`, DIM);
  
  // Reconcile each module
  const results: ReconciliationResult[] = [];
  let totalDiscrepancies = 0;
  
  header('RECONCILIATION RESULTS');
  
  for (const modulePath of modules) {
    const result = reconcileModule(modulePath, srcDir);
    results.push(result);
    const moduleLabel = modulePath || '.';
    
    const discCount = 
      result.discrepancies.phantom_internal.length +
      result.discrepancies.phantom_external.length +
      result.discrepancies.unrecorded_internal.length +
      result.discrepancies.unrecorded_external.length +
      result.discrepancies.missing_files.length +
      result.discrepancies.unlisted_files.length +
      result.discrepancies.phantom_routes.length +
      result.discrepancies.unrecorded_routes.length;
    
    totalDiscrepancies += discCount;
    
    if (result.balanced) {
      log(`\n✅ ${moduleLabel}: BALANCED`, GREEN);
    } else {
      log(`\n❌ ${moduleLabel}: UNBALANCED (${discCount} discrepancies)`, RED);
      
      if (result.discrepancies.phantom_internal.length > 0) {
        log(`   📖 Phantom internal deps (in manifest, not in code):`, YELLOW);
        result.discrepancies.phantom_internal.forEach(d => log(`      - ${d}`, DIM));
      }
      
      if (result.discrepancies.phantom_external.length > 0) {
        log(`   📖 Phantom external deps (in manifest, not in code):`, YELLOW);
        result.discrepancies.phantom_external.forEach(d => log(`      - ${d}`, DIM));
      }
      
      if (result.discrepancies.unrecorded_internal.length > 0) {
        log(`   💰 Unrecorded internal deps (in code, not in manifest):`, RED);
        result.discrepancies.unrecorded_internal.forEach(d => log(`      + ${d}`, DIM));
      }
      
      if (result.discrepancies.unrecorded_external.length > 0) {
        log(`   💰 Unrecorded external deps (in code, not in manifest):`, RED);
        result.discrepancies.unrecorded_external.forEach(d => log(`      + ${d}`, DIM));
      }
      
      if (result.discrepancies.missing_files.length > 0) {
        log(`   🗑️  Missing files (in manifest, don't exist):`, YELLOW);
        result.discrepancies.missing_files.forEach(f => log(`      - ${f}`, DIM));
      }
      
      if (result.discrepancies.unlisted_files.length > 0) {
        log(`   📄 Unlisted files (exist, not in manifest):`, RED);
        result.discrepancies.unlisted_files.forEach(f => log(`      + ${f}`, DIM));
      }
      
      if (result.discrepancies.phantom_routes.length > 0) {
        log(`   🛤️  Phantom routes (in manifest, not in code):`, YELLOW);
        result.discrepancies.phantom_routes.forEach(r => log(`      - ${r}`, DIM));
      }
      
      if (result.discrepancies.unrecorded_routes.length > 0) {
        log(`   🌐 Unrecorded routes (in code, not in manifest):`, RED);
        result.discrepancies.unrecorded_routes.forEach(r => log(`      + ${r}`, DIM));
      }
      
      // Apply fix if requested
      if (fixMode) {
        const fixedContent = generateFix(result, srcDir);
        if (fixedContent) {
          fs.writeFileSync(result.manifestPath, fixedContent);
          log(`   🔧 FIXED: Updated ${result.manifestPath}`, GREEN);
        }
      }
    }
  }
  
  // Summary
  header('RECONCILIATION SUMMARY');
  
  const balanced = results.filter(r => r.balanced).length;
  const unbalanced = results.filter(r => !r.balanced).length;
  
  log(`\n📊 Results:`, BOLD);
  log(`   Modules checked: ${results.length}`, RESET);
  log(`   Balanced: ${balanced}`, balanced === results.length ? GREEN : RESET);
  log(`   Unbalanced: ${unbalanced}`, unbalanced > 0 ? RED : GREEN);
  log(`   Total discrepancies: ${totalDiscrepancies}`, totalDiscrepancies > 0 ? RED : GREEN);
  
  if (unbalanced > 0) {
    log(`\n❌ BOOKS DON'T BALANCE`, RED);
    log(`\n   The ledger (manifests) doesn't match the cash (code).`, RESET);
    log(`   This means unauthorized changes were made.`, RESET);
    
    if (!fixMode) {
      log(`\n   To fix automatically:`, BOLD);
      log(`   npx ts-node scripts/deca-reconcile.ts --fix`, CYAN);
      log(`\n   Then commit the updated manifests.`, DIM);
    } else {
      log(`\n   ✅ Manifests have been updated.`, GREEN);
      log(`   Commit the changes to complete reconciliation.`, DIM);
    }
    
    process.exit(1);
  } else {
    log(`\n✅ ALL BOOKS BALANCED`, GREEN);
    log(`   Ledger matches cash. No unauthorized changes detected.`, DIM);
    process.exit(0);
  }
}

main().catch(error => {
  log(`\n❌ Reconciliation failed: ${error.message}`, RED);
  console.error(error);
  process.exit(1);
});
