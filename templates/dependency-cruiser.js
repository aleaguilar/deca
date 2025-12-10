/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    // No circular dependencies
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true }
    },
    
    // Pages cannot import other pages
    {
      name: 'no-cross-page-imports',
      severity: 'error',
      from: { path: '^src/app/.+/page\\.(tsx?|jsx?)$' },
      to: { path: '^src/app/.+/page\\.(tsx?|jsx?)$' }
    },
    
    // Components cannot import pages
    {
      name: 'no-component-to-page',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: '^src/app/.+/page\\.(tsx?|jsx?)$' }
    },
    
    // Hooks cannot import components
    {
      name: 'no-hook-to-component',
      severity: 'warn',
      from: { path: '^src/hooks/' },
      to: { path: '^src/components/' }
    },
    
    // No legacy imports
    {
      name: 'no-legacy',
      severity: 'error',
      from: { pathNot: '^src/legacy/' },
      to: { path: '^src/legacy/' }
    },
    
    // Admin isolation
    {
      name: 'admin-isolation',
      severity: 'error',
      from: { pathNot: '^src/app/admin/' },
      to: { path: '^src/app/admin/' }
    },
    
    // No direct DB in components
    {
      name: 'no-db-in-components',
      severity: 'error',
      from: { path: '^src/components/' },
      to: { path: ['@supabase/supabase-js', '@prisma/client'] }
    },
    
    // No migration imports
    {
      name: 'no-migration-imports',
      severity: 'error',
      from: { pathNot: '^supabase/migrations/' },
      to: { path: '^supabase/migrations/' }
    }
  ],
  
  options: {
    doNotFollow: {
      path: ['node_modules', '\\.next', 'dist', '\\.git']
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.json']
    },
    reporterOptions: {
      dot: {
        theme: {
          graph: { splines: 'ortho', rankdir: 'TB' },
          node: { fontsize: '10' },
          edge: { fontsize: '8', arrowhead: 'vee' }
        }
      }
    }
  }
};
