/** 
 * dependency-cruiser configuration
 * 
 * Run: npx depcruise --config .dependency-cruiser.js src/
 * Init: npx depcruise --init (generates a starter config)
 * 
 * @type {import('dependency-cruiser').IConfiguration} 
 */
module.exports = {
  // =============================================================================
  // FORBIDDEN RULES - These patterns will cause the build to fail
  // =============================================================================
  forbidden: [
    // -------------------------------------------------------------------------
    // UNIVERSAL RULES (Apply to all projects)
    // -------------------------------------------------------------------------
    
    // No circular dependencies
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies make code hard to maintain and can cause runtime issues',
      from: {},
      to: { circular: true }
    },
    
    // No orphan files (files that are never imported)
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'Files that are not imported by any other file may be dead code',
      from: { orphan: true, pathNot: [
        // Entry points are naturally orphans
        '(^|/)index\\.[tj]sx?$',
        '\\.d\\.ts$',
        '(^|/)main\\.[tj]sx?$',
        '(^|/)app\\.[tj]sx?$',
        // Config files
        '\\.config\\.[tj]s$',
        // Test files
        '\\.test\\.[tj]sx?$',
        '\\.spec\\.[tj]sx?$',
        '__tests__',
        '__mocks__'
      ]},
      to: {}
    },
    
    // No deprecated dependencies
    {
      name: 'no-deprecated-core',
      severity: 'warn',
      comment: 'Using deprecated Node.js core modules',
      from: {},
      to: { dependencyTypes: ['core'], path: '^(punycode|domain|constants|sys|_linklist|_stream_wrap)$' }
    },
    
    // No dev dependencies in production code
    {
      name: 'no-dev-deps-in-src',
      severity: 'error',
      comment: 'devDependencies should not be imported in production code',
      from: { path: '^src/', pathNot: '\\.(test|spec)\\.[tj]sx?$' },
      to: { dependencyTypes: ['npm-dev'] }
    },

    // -------------------------------------------------------------------------
    // FRONTEND RULES (React/Next.js)
    // -------------------------------------------------------------------------
    
    // Pages cannot import other pages (prevents tight coupling)
    {
      name: 'no-cross-page-imports',
      severity: 'error',
      comment: 'Pages should not import other pages directly - use shared components',
      from: { path: '^src/(pages|app)/.+' },
      to: { path: '^src/(pages|app)/.+' },
      // Exclude same-directory imports (e.g., page.tsx importing layout.tsx)
      scope: 'module'
    },
    
    // Components cannot import pages
    {
      name: 'no-component-to-page',
      severity: 'error',
      comment: 'Components should be reusable and not depend on specific pages',
      from: { path: '^src/components/' },
      to: { path: '^src/(pages|app)/' }
    },
    
    // Hooks should not import React components directly
    {
      name: 'no-hook-to-component',
      severity: 'warn',
      comment: 'Hooks should be UI-agnostic; avoid importing components into hooks',
      from: { path: '^src/hooks/' },
      to: { path: '^src/components/.+\\.[tj]sx$' }
    },

    // -------------------------------------------------------------------------
    // BACKEND RULES (Express/Node.js)
    // -------------------------------------------------------------------------
    
    // Services cannot import controllers
    {
      name: 'no-service-to-controller',
      severity: 'error',
      comment: 'Services should be controller-agnostic for testability',
      from: { path: '\\.(service|services)\\.[tj]s$' },
      to: { path: '\\.(controller|controllers)\\.[tj]s$' }
    },
    
    // Routes should only import controllers
    {
      name: 'routes-controller-only',
      severity: 'warn',
      comment: 'Routes should delegate to controllers, not call services directly',
      from: { path: '\\.(routes?)\\.[tj]s$' },
      to: { path: '\\.(service|services)\\.[tj]s$' }
    },

    // -------------------------------------------------------------------------
    // ISOLATION RULES
    // -------------------------------------------------------------------------
    
    // Admin module isolation
    {
      name: 'admin-isolation',
      severity: 'error',
      comment: 'Admin code should be isolated from the rest of the application',
      from: { pathNot: '^src/(app/)?admin/' },
      to: { path: '^src/(app/)?admin/' }
    },
    
    // Auth module isolation (only middleware can import)
    {
      name: 'auth-isolation',
      severity: 'error',
      comment: 'Auth internals should only be accessed via middleware',
      from: { pathNot: ['^src/auth/', '^src/middleware/'] },
      to: { path: '^src/auth/', pathNot: '^src/auth/index\\.[tj]s$' }
    },
    
    // No direct database access in controllers/components
    {
      name: 'no-db-in-presentation',
      severity: 'error',
      comment: 'Database access should go through services/repositories',
      from: { path: ['\\.(controller|component)\\.[tj]sx?$', '^src/components/', '^src/pages/'] },
      to: { path: ['@supabase/supabase-js', '@prisma/client', 'pg', 'mysql', 'mongodb'] }
    },
    
    // No migration imports at runtime
    {
      name: 'no-migration-imports',
      severity: 'error',
      comment: 'Migrations should never be imported by application code',
      from: { pathNot: 'migrations/' },
      to: { path: 'migrations/' }
    },

    // -------------------------------------------------------------------------
    // DEPRECATED/LEGACY CODE
    // -------------------------------------------------------------------------
    
    // No imports from legacy folder
    {
      name: 'no-legacy-imports',
      severity: 'warn',
      comment: 'Legacy code is deprecated and should be migrated',
      from: { pathNot: '^src/legacy/' },
      to: { path: '^src/legacy/' }
    }
  ],

  // =============================================================================
  // OPTIONS - How dependency-cruiser analyzes your code
  // =============================================================================
  options: {
    // -------------------------------------------------------------------------
    // EXCLUDE - Files/folders to completely skip
    // -------------------------------------------------------------------------
    exclude: {
      path: [
        // Build outputs - NEVER scan these
        'dist',
        'build',
        'out',
        '\\.next',
        '\\.nuxt',
        '\\.output',
        
        // Dependencies - NEVER scan these
        'node_modules',
        
        // Version control
        '\\.git',
        
        // Test files (scan separately if needed)
        '__tests__',
        '__mocks__',
        '\\.test\\.[tj]sx?$',
        '\\.spec\\.[tj]sx?$',
        'coverage',
        
        // Config files
        '\\.config\\.[tj]s$',
        'jest\\.config',
        'vite\\.config',
        'next\\.config',
        'tailwind\\.config',
        
        // Type declarations (no runtime imports)
        '\\.d\\.ts$',
        
        // Stories
        '\\.stories\\.[tj]sx?$'
      ]
    },
    
    // -------------------------------------------------------------------------
    // DO NOT FOLLOW - Don't trace dependencies INTO these paths
    // (different from exclude: these paths are known but not recursed into)
    // -------------------------------------------------------------------------
    doNotFollow: {
      path: [
        'node_modules',
        'dist',
        'build',
        '\\.next',
        '\\.git'
      ],
      // Also don't follow unresolvable dependencies
      dependencyTypes: [
        'npm-no-pkg',
        'npm-unknown'
      ]
    },
    
    // -------------------------------------------------------------------------
    // TYPESCRIPT OPTIONS
    // -------------------------------------------------------------------------
    
    // Use TypeScript's pre-compilation dependency analysis (more accurate)
    tsPreCompilationDeps: true,
    
    // TypeScript config file location
    tsConfig: {
      fileName: 'tsconfig.json'
    },
    
    // -------------------------------------------------------------------------
    // MODULE RESOLUTION
    // -------------------------------------------------------------------------
    enhancedResolveOptions: {
      // Support package.json exports field
      exportsFields: ['exports'],
      
      // Condition names for exports resolution
      conditionNames: ['import', 'require', 'node', 'default'],
      
      // File extensions to consider (order matters!)
      extensions: ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'],
      
      // Main fields in package.json
      mainFields: ['module', 'main', 'types']
    },
    
    // -------------------------------------------------------------------------
    // REPORTER OPTIONS
    // -------------------------------------------------------------------------
    reporterOptions: {
      // DOT graph output styling
      dot: {
        theme: {
          graph: { 
            splines: 'ortho',  // Orthogonal lines
            rankdir: 'TB',     // Top to bottom
            ranksep: '0.8',
            nodesep: '0.3'
          },
          node: { 
            fontsize: '10',
            shape: 'box',
            style: 'rounded'
          },
          edge: { 
            fontsize: '8',
            arrowhead: 'vee'
          }
        }
      },
      
      // Text output formatting
      text: {
        highlightFocused: true
      },
      
      // Markdown output
      markdown: {
        showTitle: true,
        showSummary: true,
        showRulesSummary: true
      }
    },
    
    // -------------------------------------------------------------------------
    // CACHING (speeds up repeated runs)
    // -------------------------------------------------------------------------
    cache: {
      // Enable caching for faster subsequent runs
      strategy: 'content',  // 'content' or 'metadata'
      folder: 'node_modules/.cache/dependency-cruiser'
    },
    
    // -------------------------------------------------------------------------
    // PROGRESS REPORTING
    // -------------------------------------------------------------------------
    progress: {
      type: 'performance-log'  // 'cli-feedback' | 'performance-log' | 'none'
    }
  }
};
