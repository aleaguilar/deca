/**
 * Manifest Validator (CI Enforcement)
 * 
 * Runs in CI to ensure:
 * 1. All CONTEXT.yaml files exist for pages
 * 2. Manifests match the actual code dependencies
 * 3. No orphaned files exist
 * 4. No circular dependencies
 * 
 * Exit codes:
 * 0 - All checks pass
 * 1 - Validation errors found
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { CodebaseAnalyzer, PageManifest, AnalyzerConfig } from './analyzer';

export interface ValidationResult {
  passed: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  summary: ValidationSummary;
}

export interface ValidationError {
  type: 'missing_manifest' | 'stale_manifest' | 'missing_dependency' | 'extra_dependency' | 'orphan' | 'circular';
  file: string;
  message: string;
  details?: string;
}

export interface ValidationWarning {
  type: 'unused_import' | 'missing_usage' | 'deprecated';
  file: string;
  message: string;
}

export interface ValidationSummary {
  pagesChecked: number;
  manifestsFound: number;
  manifestsMissing: number;
  staleManifests: number;
  orphanedFiles: number;
  circularDependencies: number;
}

export class ManifestValidator {
  private analyzer: CodebaseAnalyzer;
  private config: Partial<AnalyzerConfig>;
  private errors: ValidationError[] = [];
  private warnings: ValidationWarning[] = [];

  constructor(config: Partial<AnalyzerConfig> = {}) {
    this.config = config;
    this.analyzer = new CodebaseAnalyzer(config);
  }

  async validate(): Promise<ValidationResult> {
    console.log('🔍 Starting manifest validation...\n');
    
    await this.analyzer.initialize();
    
    const summary: ValidationSummary = {
      pagesChecked: 0,
      manifestsFound: 0,
      manifestsMissing: 0,
      staleManifests: 0,
      orphanedFiles: 0,
      circularDependencies: 0
    };

    // Get all pages
    const pagesDir = this.config.pagesDir || 'src/app';
    const currentManifests = await this.analyzer.analyzeDirectory(pagesDir);
    summary.pagesChecked = currentManifests.length;

    console.log(`📄 Checking ${currentManifests.length} pages...\n`);

    // Check each page
    for (const currentManifest of currentManifests) {
      await this.validatePage(currentManifest, summary);
    }

    // Check for orphaned files
    const orphans = this.analyzer.findOrphanedFiles();
    summary.orphanedFiles = orphans.length;
    
    for (const orphan of orphans) {
      this.errors.push({
        type: 'orphan',
        file: orphan,
        message: `Orphaned file: ${orphan} is not imported by any other file`
      });
    }

    // Check for circular dependencies
    for (const manifest of currentManifests) {
      const circularIssues = manifest.issues.filter(i => i.type === 'circular');
      if (circularIssues.length > 0) {
        summary.circularDependencies++;
        this.errors.push({
          type: 'circular',
          file: manifest.page,
          message: `Circular dependency detected in ${manifest.page}`
        });
      }
    }

    // Generate result
    const result: ValidationResult = {
      passed: this.errors.length === 0,
      errors: this.errors,
      warnings: this.warnings,
      summary
    };

    this.printReport(result);
    
    return result;
  }

  private async validatePage(currentManifest: PageManifest, summary: ValidationSummary): Promise<void> {
    const manifestPath = path.join(
      this.config.rootDir || process.cwd(),
      path.dirname(currentManifest.page),
      'CONTEXT.yaml'
    );

    // Check if manifest exists
    if (!fs.existsSync(manifestPath)) {
      summary.manifestsMissing++;
      this.errors.push({
        type: 'missing_manifest',
        file: currentManifest.page,
        message: `Missing CONTEXT.yaml for ${currentManifest.page}`,
        details: `Expected at: ${manifestPath}`
      });
      return;
    }

    summary.manifestsFound++;

    // Load existing manifest
    const existingContent = fs.readFileSync(manifestPath, 'utf-8');
    let existingManifest: any;
    
    try {
      existingManifest = yaml.parse(existingContent);
    } catch (e) {
      this.errors.push({
        type: 'stale_manifest',
        file: manifestPath,
        message: `Invalid YAML in ${manifestPath}`,
        details: (e as Error).message
      });
      return;
    }

    // Compare dependencies
    this.compareDependencies(currentManifest, existingManifest, manifestPath, summary);
  }

  private compareDependencies(
    current: PageManifest, 
    existing: any, 
    manifestPath: string,
    summary: ValidationSummary
  ): void {
    const currentComponents = new Set(current.components.map(c => c.path));
    const existingComponents = new Set<string>(
      (existing.dependencies?.components || [])
        .map((c: { path?: string }) => c.path)
        .filter((path: unknown): path is string => typeof path === 'string' && path.length > 0)
    );

    const currentHooks = new Set(current.hooks.map(h => h.path));
    const existingHooks = new Set<string>(
      (existing.dependencies?.hooks || [])
        .map((h: { path?: string }) => h.path)
        .filter((path: unknown): path is string => typeof path === 'string' && path.length > 0)
    );

    const currentTables = new Set(current.databaseTables.map(table => table.name));
    const existingTables = new Set<string>(this.normalizeTableNames(existing.backend?.databaseTables || []));

    const currentEdgeFunctions = new Set(current.edgeFunctions);
    const existingEdgeFunctions = new Set<string>(
      (existing.backend?.edgeFunctions || [])
        .filter((func: unknown): func is string => typeof func === 'string')
    );

    let isStale = false;

    // Check for missing dependencies (in code but not in manifest)
    for (const comp of currentComponents) {
      if (!existingComponents.has(comp)) {
        isStale = true;
        this.errors.push({
          type: 'missing_dependency',
          file: manifestPath,
          message: `Component ${comp} is used but not in manifest`,
          details: `Add to ${manifestPath}`
        });
      }
    }

    for (const hook of currentHooks) {
      if (!existingHooks.has(hook)) {
        isStale = true;
        this.errors.push({
          type: 'missing_dependency',
          file: manifestPath,
          message: `Hook ${hook} is used but not in manifest`,
          details: `Add to ${manifestPath}`
        });
      }
    }

    for (const table of currentTables) {
      if (!existingTables.has(table)) {
        isStale = true;
        this.errors.push({
          type: 'missing_dependency',
          file: manifestPath,
          message: `Database table '${table}' is used but not in manifest`,
          details: `Add to ${manifestPath}`
        });
      }
    }

    for (const func of currentEdgeFunctions) {
      if (!existingEdgeFunctions.has(func)) {
        isStale = true;
        this.errors.push({
          type: 'missing_dependency',
          file: manifestPath,
          message: `Edge function '${func}' is called but not in manifest`,
          details: `Add to ${manifestPath}`
        });
      }
    }

    // Check for extra dependencies (in manifest but not in code)
    for (const comp of existingComponents) {
      if (!currentComponents.has(comp)) {
        isStale = true;
        this.errors.push({
          type: 'extra_dependency',
          file: manifestPath,
          message: `Component ${comp} is in manifest but not used in code`,
          details: `Remove from ${manifestPath}`
        });
      }
    }

    for (const hook of existingHooks) {
      if (!currentHooks.has(hook)) {
        isStale = true;
        this.errors.push({
          type: 'extra_dependency',
          file: manifestPath,
          message: `Hook ${hook} is in manifest but not used in code`,
          details: `Remove from ${manifestPath}`
        });
      }
    }

    for (const table of existingTables) {
      if (!currentTables.has(table)) {
        this.warnings.push({
          type: 'unused_import',
          file: manifestPath,
          message: `Database table '${table}' in manifest may no longer be used`
        });
      }
    }

    if (isStale) {
      summary.staleManifests++;
    }

    // Check for unused imports (warnings only)
    for (const issue of current.issues) {
      if (issue.type === 'unused_import') {
        this.warnings.push({
          type: 'unused_import',
          file: current.page,
          message: issue.message
        });
      }
    }
  }

  private printReport(result: ValidationResult): void {
    console.log('\n' + '='.repeat(60));
    console.log('📊 VALIDATION REPORT');
    console.log('='.repeat(60) + '\n');

    // Summary
    console.log('Summary:');
    console.log(`  Pages checked:         ${result.summary.pagesChecked}`);
    console.log(`  Manifests found:       ${result.summary.manifestsFound}`);
    console.log(`  Manifests missing:     ${result.summary.manifestsMissing}`);
    console.log(`  Stale manifests:       ${result.summary.staleManifests}`);
    console.log(`  Orphaned files:        ${result.summary.orphanedFiles}`);
    console.log(`  Circular dependencies: ${result.summary.circularDependencies}`);
    console.log('');

    // Errors
    if (result.errors.length > 0) {
      console.log(`❌ ERRORS (${result.errors.length}):\n`);
      for (const error of result.errors) {
        console.log(`  [${error.type}] ${error.message}`);
        if (error.details) {
          console.log(`    → ${error.details}`);
        }
      }
      console.log('');
    }

    // Warnings
    if (result.warnings.length > 0) {
      console.log(`⚠️  WARNINGS (${result.warnings.length}):\n`);
      for (const warning of result.warnings) {
        console.log(`  [${warning.type}] ${warning.message}`);
      }
      console.log('');
    }

    // Final status
    console.log('='.repeat(60));
    if (result.passed) {
      console.log('✅ VALIDATION PASSED');
    } else {
      console.log('❌ VALIDATION FAILED');
      console.log('\nTo fix:');
      console.log('  1. Run: npm run generate:manifests');
      console.log('  2. Review and commit the updated CONTEXT.yaml files');
      console.log('  3. Remove any orphaned files or add them to .gitignore');
    }
    console.log('='.repeat(60) + '\n');
  }

  private normalizeTableNames(tables: unknown[]): string[] {
    return tables
      .map((table) => {
        if (typeof table === 'string') return table;
        if (table && typeof table === 'object' && 'name' in table) {
          const { name } = table as { name?: unknown };
          return typeof name === 'string' ? name : null;
        }
        return null;
      })
      .filter((name): name is string => Boolean(name));
  }
}

// CLI execution
if (require.main === module) {
  const config: Partial<AnalyzerConfig> = {
    rootDir: process.cwd(),
    pagesDir: process.env.PAGES_DIR || 'src/app',
    componentsDir: process.env.COMPONENTS_DIR || 'src/components',
    hooksDir: process.env.HOOKS_DIR || 'src/hooks',
    utilsDir: process.env.UTILS_DIR || 'src/lib',
    apiDir: process.env.API_DIR || 'src/app/api',
    edgeFunctionsDir: process.env.EDGE_FUNCTIONS_DIR || 'supabase/functions',
  };

  const validator = new ManifestValidator(config);
  
  validator.validate().then(result => {
    process.exit(result.passed ? 0 : 1);
  }).catch(error => {
    console.error('Validation failed with error:', error);
    process.exit(1);
  });
}
