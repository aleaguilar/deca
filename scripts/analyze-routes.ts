#!/usr/bin/env node

/**
 * DECA Route Analyzer
 * 
 * Extracts API routes from code:
 * - CONSUMES: fetch(), axios, useSWR, useQuery, etc.
 * - PROVIDES: Express routes, Next.js API routes, etc.
 * 
 * Outputs route information to be added to CONTEXT.yaml
 */

import * as fs from 'fs';
import * as path from 'path';

// ============================================================================
// TYPES
// ============================================================================

interface RouteInfo {
  method: string;
  path: string;
  file: string;
  line?: number;
  returnType?: string;
  expectsType?: string;
}

interface RouteAnalysis {
  consumes: RouteInfo[];
  provides: RouteInfo[];
}

// ============================================================================
// ROUTE PATTERNS
// ============================================================================

// Patterns for detecting API calls (consumers)
const CONSUME_PATTERNS = [
  // fetch('/api/...')
  /fetch\s*\(\s*[`'"](\/api\/[^`'"]+)[`'"]/g,
  /fetch\s*\(\s*[`'"]([^`'"]*\/api\/[^`'"]+)[`'"]/g,
  
  // axios.get('/api/...'), axios.post('/api/...'), etc.
  /axios\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/api\/[^`'"]+)[`'"]/gi,
  /axios\.(get|post|put|patch|delete)\s*\(\s*[`'"]([^`'"]*\/api\/[^`'"]+)[`'"]/gi,
  
  // axios({ url: '/api/...' })
  /axios\s*\(\s*\{[^}]*url\s*:\s*[`'"](\/api\/[^`'"]+)[`'"]/g,
  
  // useSWR('/api/...')
  /useSWR\s*\(\s*[`'"](\/api\/[^`'"]+)[`'"]/g,
  /useSWR\s*\(\s*[`'"]([^`'"]*\/api\/[^`'"]+)[`'"]/g,
  
  // useQuery with queryFn that fetches
  /useQuery\s*\([^)]*queryFn[^)]*fetch\s*\([`'"](\/api\/[^`'"]+)[`'"]/g,
  
  // Generic API URL patterns
  /[`'"](https?:\/\/[^`'"]*\/api\/[^`'"]+)[`'"]/g,
  /[`'"](\/api\/[a-zA-Z0-9\-_\/\{\}:]+)[`'"]/g,
  
  // supabase.from('table') - track as data source
  /supabase\s*\.from\s*\(\s*[`'"]([^`'"]+)[`'"]\s*\)/g,
  
  // Template literals with variables: `/api/orders/${id}`
  /[`](\/api\/[^`]+)[`]/g,
];

// Patterns for detecting route definitions (providers)
const PROVIDE_PATTERNS = {
  // Express: app.get('/api/...'), router.post('/api/...'), etc.
  express: /(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/api\/[^`'"]+)[`'"]/gi,
  
  // Next.js API route handlers: export async function GET/POST/etc.
  nextjs: /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/gi,
  
  // Next.js App Router route handlers
  nextjsApp: /export\s+(?:const|async\s+function)\s+(GET|POST|PUT|PATCH|DELETE)/gi,
  
  // Hono: app.get('/api/...'), etc.
  hono: /(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/[^`'"]+)[`'"]/gi,
  
  // Fastify
  fastify: /fastify\.(get|post|put|patch|delete)\s*\(\s*[`'"](\/[^`'"]+)[`'"]/gi,
};

// ============================================================================
// ANALYSIS FUNCTIONS
// ============================================================================

function extractMethod(pattern: string, match: string): string {
  // Try to extract HTTP method from the match
  const methodMatch = match.match(/\.(get|post|put|patch|delete)\s*\(/i);
  if (methodMatch) {
    return methodMatch[1].toUpperCase();
  }
  
  // Check for method in pattern itself
  const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  for (const method of methods) {
    if (match.toUpperCase().includes(method)) {
      return method;
    }
  }
  
  // Default for fetch without method specified
  return 'GET';
}

function normalizeRoutePath(routePath: string): string {
  // Remove query strings
  let normalized = routePath.split('?')[0];
  
  // Normalize template literal variables: ${id} -> {id}
  normalized = normalized.replace(/\$\{([^}]+)\}/g, '{$1}');
  
  // Normalize :param to {param}
  normalized = normalized.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, '{$1}');
  
  // Remove trailing slash
  normalized = normalized.replace(/\/$/, '');
  
  return normalized;
}

function analyzeFileForConsumedRoutes(filePath: string, content: string): RouteInfo[] {
  const routes: RouteInfo[] = [];
  const seen = new Set<string>();
  
  for (const pattern of CONSUME_PATTERNS) {
    // Reset regex state
    pattern.lastIndex = 0;
    
    let match;
    while ((match = pattern.exec(content)) !== null) {
      // Get the captured route path (could be in different capture groups)
      let routePath = match[1] || match[2];
      if (!routePath) continue;
      
      // Skip if it's a supabase.from() match - handle separately
      if (match[0].includes('supabase')) {
        const tableName = routePath;
        const key = `SUPABASE:${tableName}`;
        if (!seen.has(key)) {
          seen.add(key);
          routes.push({
            method: 'SUPABASE',
            path: tableName,
            file: filePath,
          });
        }
        continue;
      }
      
      // Normalize the path
      routePath = normalizeRoutePath(routePath);
      
      // Skip if not an API route
      if (!routePath.includes('/api/') && !routePath.startsWith('/api')) {
        continue;
      }
      
      // Extract method
      const method = extractMethod(pattern.source, match[0]);
      
      const key = `${method}:${routePath}`;
      if (!seen.has(key)) {
        seen.add(key);
        routes.push({
          method,
          path: routePath,
          file: filePath,
        });
      }
    }
  }
  
  return routes;
}

function analyzeFileForProvidedRoutes(filePath: string, content: string): RouteInfo[] {
  const routes: RouteInfo[] = [];
  const seen = new Set<string>();
  
  // Determine route prefix from file path (for Next.js API routes)
  let routePrefix = '';
  
  // Next.js pages/api structure
  const pagesApiMatch = filePath.match(/pages\/api\/(.+)\.(ts|js|tsx|jsx)$/);
  if (pagesApiMatch) {
    routePrefix = '/api/' + pagesApiMatch[1]
      .replace(/\/index$/, '')
      .replace(/\[([^\]]+)\]/g, '{$1}');
  }
  
  // Next.js app/api structure
  const appApiMatch = filePath.match(/app\/api\/(.+)\/route\.(ts|js|tsx|jsx)$/);
  if (appApiMatch) {
    routePrefix = '/api/' + appApiMatch[1]
      .replace(/\[([^\]]+)\]/g, '{$1}');
  }
  
  // Check for Express/Hono style routes
  for (const [framework, pattern] of Object.entries(PROVIDE_PATTERNS)) {
    if (framework === 'nextjs' || framework === 'nextjsApp') continue;
    
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      const method = (match[1] || 'GET').toUpperCase();
      let routePath = normalizeRoutePath(match[2] || '');
      
      const key = `${method}:${routePath}`;
      if (!seen.has(key)) {
        seen.add(key);
        routes.push({
          method,
          path: routePath,
          file: filePath,
        });
      }
    }
  }
  
  // Check for Next.js API route handlers
  if (routePrefix) {
    // Check for export function GET/POST/etc
    const nextjsPattern = /export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)/gi;
    let match;
    while ((match = nextjsPattern.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      const key = `${method}:${routePrefix}`;
      if (!seen.has(key)) {
        seen.add(key);
        routes.push({
          method,
          path: routePrefix,
          file: filePath,
        });
      }
    }
  }
  
  return routes;
}

function isApiProviderFile(filePath: string): boolean {
  // Next.js API routes
  if (filePath.includes('/pages/api/') || filePath.includes('/app/api/')) {
    return true;
  }
  
  // Express/backend route files
  if (filePath.includes('/routes/') || filePath.includes('/api/')) {
    return true;
  }
  
  // Files named route.ts/js, routes.ts/js
  const fileName = path.basename(filePath);
  if (fileName.match(/^routes?\.(ts|js|tsx|jsx)$/)) {
    return true;
  }
  
  return false;
}

// ============================================================================
// MAIN ANALYSIS
// ============================================================================

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next']);
const CODE_FILE_PATTERN = /\.(ts|tsx|js|jsx)$/;

function shouldIgnoreDir(name: string): boolean {
  return IGNORED_DIRS.has(name);
}

function isCodeFile(name: string): boolean {
  return CODE_FILE_PATTERN.test(name);
}

function processFile(
  fullPath: string,
  srcDir: string,
  results: Map<string, RouteAnalysis>
): void {
  const content = fs.readFileSync(fullPath, 'utf-8');
  const relativePath = path.relative(srcDir, fullPath);
  
  const consumed = analyzeFileForConsumedRoutes(relativePath, content);
  const provided = isApiProviderFile(fullPath) 
    ? analyzeFileForProvidedRoutes(relativePath, content)
    : [];
  
  if (consumed.length === 0 && provided.length === 0) return;
  
  results.set(relativePath, { consumes: consumed, provides: provided });
}

export function analyzeRoutes(srcDir: string): Map<string, RouteAnalysis> {
  const results = new Map<string, RouteAnalysis>();
  
  function walkDir(dir: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      // Early returns for cleaner control flow
      if (entry.isDirectory()) {
        if (!shouldIgnoreDir(entry.name)) walkDir(fullPath);
        continue;
      }
      
      if (!entry.isFile() || !isCodeFile(entry.name)) continue;
      
      processFile(fullPath, srcDir, results);
    }
  }
  
  walkDir(srcDir);
  return results;
}

export function aggregateRoutes(fileAnalyses: Map<string, RouteAnalysis>): {
  allConsumed: RouteInfo[];
  allProvided: RouteInfo[];
  orphanConsumers: RouteInfo[];
  orphanProviders: RouteInfo[];
} {
  const allConsumed: RouteInfo[] = [];
  const allProvided: RouteInfo[] = [];
  
  for (const [file, analysis] of fileAnalyses) {
    allConsumed.push(...analysis.consumes);
    allProvided.push(...analysis.provides);
  }
  
  // Find orphans
  const providedSet = new Set(allProvided.map(r => `${r.method}:${r.path}`));
  const consumedSet = new Set(allConsumed.map(r => `${r.method}:${r.path}`));
  
  // Routes consumed but not provided (might be external APIs)
  const orphanConsumers = allConsumed.filter(r => {
    // Skip supabase - it's a different data source
    if (r.method === 'SUPABASE') return false;
    
    const key = `${r.method}:${r.path}`;
    // Check exact match
    if (providedSet.has(key)) return false;
    
    // Check if there's a parameterized version
    // e.g., /api/orders/123 matches /api/orders/{id}
    for (const provided of allProvided) {
      if (routeMatches(r.path, provided.path) && r.method === provided.method) {
        return false;
      }
    }
    
    return true;
  });
  
  // Routes provided but never consumed (might be dead code)
  const orphanProviders = allProvided.filter(r => {
    const key = `${r.method}:${r.path}`;
    if (consumedSet.has(key)) return false;
    
    // Check parameterized matches
    for (const consumed of allConsumed) {
      if (routeMatches(consumed.path, r.path) && r.method === consumed.method) {
        return false;
      }
    }
    
    return true;
  });
  
  return { allConsumed, allProvided, orphanConsumers, orphanProviders };
}

function routeMatches(concrete: string, pattern: string): boolean {
  // Convert pattern with {param} to regex
  const regexStr = pattern
    .replace(/\{[^}]+\}/g, '[^/]+')
    .replace(/\//g, '\\/');
  
  const regex = new RegExp(`^${regexStr}$`);
  return regex.test(concrete);
}

// ============================================================================
// YAML OUTPUT
// ============================================================================

export function formatRoutesForYaml(analysis: RouteAnalysis): string {
  let yaml = '';
  
  if (analysis.consumes.length > 0) {
    yaml += '  consumes:\n';
    
    // Group by method for cleaner output
    const byMethod = new Map<string, string[]>();
    for (const route of analysis.consumes) {
      const paths = byMethod.get(route.method) || [];
      paths.push(route.path);
      byMethod.set(route.method, paths);
    }
    
    for (const [method, paths] of byMethod) {
      for (const p of [...new Set(paths)]) {
        yaml += `    - ${method} ${p}\n`;
      }
    }
  }
  
  if (analysis.provides.length > 0) {
    yaml += '  provides:\n';
    
    const byMethod = new Map<string, string[]>();
    for (const route of analysis.provides) {
      const paths = byMethod.get(route.method) || [];
      paths.push(route.path);
      byMethod.set(route.method, paths);
    }
    
    for (const [method, paths] of byMethod) {
      for (const p of [...new Set(paths)]) {
        yaml += `    - ${method} ${p}\n`;
      }
    }
  }
  
  return yaml;
}

// ============================================================================
// CLI
// ============================================================================

async function main() {
  const srcDir = process.argv[2] || './src';
  
  console.log('\n═══════════════════════════════════════════════════════════════════════');
  console.log(' DECA Route Analyzer');
  console.log('═══════════════════════════════════════════════════════════════════════\n');
  
  if (!fs.existsSync(srcDir)) {
    console.error(`Source directory not found: ${srcDir}`);
    process.exit(1);
  }
  
  const fileAnalyses = analyzeRoutes(srcDir);
  const { allConsumed, allProvided, orphanConsumers, orphanProviders } = aggregateRoutes(fileAnalyses);
  
  console.log(`Files analyzed: ${fileAnalyses.size}`);
  console.log(`Routes consumed: ${allConsumed.length}`);
  console.log(`Routes provided: ${allProvided.length}`);
  
  if (orphanConsumers.length > 0) {
    console.log(`\n⚠️  Routes consumed but not provided (${orphanConsumers.length}):`);
    for (const route of orphanConsumers) {
      console.log(`   ${route.method} ${route.path}`);
      console.log(`      ← ${route.file}`);
    }
  }
  
  if (orphanProviders.length > 0) {
    console.log(`\n⚠️  Routes provided but never consumed (${orphanProviders.length}):`);
    for (const route of orphanProviders) {
      console.log(`   ${route.method} ${route.path}`);
      console.log(`      → ${route.file}`);
    }
  }
  
  if (orphanConsumers.length === 0 && orphanProviders.length === 0) {
    console.log('\n✅ All routes are balanced!');
  }
  
  // Show per-file analysis
  console.log('\n───────────────────────────────────────────────────────────────────────');
  console.log(' Per-File Route Analysis');
  console.log('───────────────────────────────────────────────────────────────────────\n');
  
  for (const [file, analysis] of fileAnalyses) {
    if (analysis.consumes.length > 0 || analysis.provides.length > 0) {
      console.log(`📁 ${file}`);
      if (analysis.consumes.length > 0) {
        console.log('   Consumes:');
        for (const r of analysis.consumes) {
          console.log(`     - ${r.method} ${r.path}`);
        }
      }
      if (analysis.provides.length > 0) {
        console.log('   Provides:');
        for (const r of analysis.provides) {
          console.log(`     - ${r.method} ${r.path}`);
        }
      }
      console.log('');
    }
  }
}

if (require.main === module) {
  main();
}
