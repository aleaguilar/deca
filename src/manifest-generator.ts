/**
 * Manifest Generator
 * 
 * Generates CONTEXT.yaml files for each page/feature in the codebase.
 * These manifests serve as the "source of truth" for AI agents.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { CodebaseAnalyzer, PageManifest, AnalyzerConfig } from './analyzer';

export interface ManifestGeneratorConfig {
  analyzerConfig: Partial<AnalyzerConfig>;
  outputDir?: string;          // Where to write manifests (default: alongside source)
  singleFile?: boolean;        // Generate one big manifest vs per-page files
  includeLineNumbers?: boolean; // Include line numbers for each reference
  generateMasterIndex?: boolean; // Generate a master CODEBASE_INDEX.yaml
}

export interface MasterIndex {
  generatedAt: string;
  totalPages: number;
  totalComponents: number;
  totalHooks: number;
  totalTables: number;
  totalEdgeFunctions: number;
  orphanedFiles: string[];
  pages: PageSummary[];
  componentUsage: Record<string, string[]>;  // component -> pages using it
  tableUsage: Record<string, string[]>;      // table -> pages using it
  hookUsage: Record<string, string[]>;       // hook -> pages using it
  edgeFunctionUsage: Record<string, string[]>; // function -> pages using it
}

export interface PageSummary {
  page: string;
  route: string;
  manifestPath: string;
  componentCount: number;
  hookCount: number;
  tableCount: number;
  issueCount: number;
}

export class ManifestGenerator {
  private analyzer: CodebaseAnalyzer;
  private config: ManifestGeneratorConfig;
  private manifests: PageManifest[] = [];

  constructor(config: ManifestGeneratorConfig = { analyzerConfig: {} }) {
    this.config = {
      singleFile: false,
      includeLineNumbers: false,
      generateMasterIndex: true,
      ...config
    };
    this.analyzer = new CodebaseAnalyzer(this.config.analyzerConfig);
  }

  async generate(): Promise<void> {
    console.log('🚀 Starting manifest generation...\n');
    
    // Initialize analyzer
    await this.analyzer.initialize();
    
    // Analyze all pages
    console.log('\n📊 Analyzing pages...');
    this.manifests = await this.analyzer.analyzeDirectory(
      this.config.analyzerConfig.pagesDir || 'src/app'
    );
    
    // Generate manifests
    if (this.config.singleFile) {
      await this.generateSingleManifest();
    } else {
      await this.generatePerPageManifests();
    }
    
    // Generate master index
    if (this.config.generateMasterIndex) {
      await this.generateMasterIndex();
    }
    
    console.log('\n✅ Manifest generation complete!');
  }

  private async generatePerPageManifests(): Promise<void> {
    console.log('\n📝 Generating per-page CONTEXT.yaml files...');
    
    for (const manifest of this.manifests) {
      const pageDir = path.dirname(manifest.page);
      const outputPath = path.join(
        this.config.outputDir || process.cwd(),
        pageDir,
        'CONTEXT.yaml'
      );
      
      // Ensure directory exists
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      
      // Convert to YAML-friendly format
      const yamlContent = this.manifestToYaml(manifest);
      
      fs.writeFileSync(outputPath, yamlContent);
      console.log(`   ✓ ${outputPath}`);
    }
  }

  private async generateSingleManifest(): Promise<void> {
    const outputPath = path.join(
      this.config.outputDir || process.cwd(),
      'CODEBASE_MANIFEST.yaml'
    );
    
    console.log(`\n📝 Generating single manifest: ${outputPath}`);
    
    const fullManifest = {
      generatedAt: new Date().toISOString(),
      pages: this.manifests.map(m => this.manifestToObject(m))
    };
    
    const yamlContent = yaml.stringify(fullManifest, {
      lineWidth: 120,
      defaultKeyType: 'PLAIN',
      defaultStringType: 'QUOTE_DOUBLE'
    });
    
    fs.writeFileSync(outputPath, yamlContent);
  }

  private async generateMasterIndex(): Promise<void> {
    const outputPath = path.join(
      this.config.outputDir || process.cwd(),
      'CODEBASE_INDEX.yaml'
    );
    
    console.log(`\n📇 Generating master index: ${outputPath}`);
    
    // Build reverse mappings
    const componentUsage: Record<string, string[]> = {};
    const tableUsage: Record<string, string[]> = {};
    const hookUsage: Record<string, string[]> = {};
    const edgeFunctionUsage: Record<string, string[]> = {};
    
    const allComponents = new Set<string>();
    const allHooks = new Set<string>();
    const allTables = new Set<string>();
    const allEdgeFunctions = new Set<string>();
    
    for (const manifest of this.manifests) {
      // Components
      for (const comp of manifest.components) {
        allComponents.add(comp.path);
        if (!componentUsage[comp.path]) componentUsage[comp.path] = [];
        componentUsage[comp.path].push(manifest.page);
      }
      
      // Hooks
      for (const hook of manifest.hooks) {
        allHooks.add(hook.path);
        if (!hookUsage[hook.path]) hookUsage[hook.path] = [];
        hookUsage[hook.path].push(manifest.page);
      }
      
      // Tables
      for (const table of manifest.databaseTables) {
        allTables.add(table.name);
        if (!tableUsage[table.name]) tableUsage[table.name] = [];
        tableUsage[table.name].push(manifest.page);
      }
      
      // Edge Functions
      for (const func of manifest.edgeFunctions) {
        allEdgeFunctions.add(func);
        if (!edgeFunctionUsage[func]) edgeFunctionUsage[func] = [];
        edgeFunctionUsage[func].push(manifest.page);
      }
    }
    
    const orphanedFiles = this.analyzer.findOrphanedFiles();
    
    const masterIndex: MasterIndex = {
      generatedAt: new Date().toISOString(),
      totalPages: this.manifests.length,
      totalComponents: allComponents.size,
      totalHooks: allHooks.size,
      totalTables: allTables.size,
      totalEdgeFunctions: allEdgeFunctions.size,
      orphanedFiles,
      pages: this.manifests.map(m => ({
        page: m.page,
        route: m.route,
        manifestPath: path.join(path.dirname(m.page), 'CONTEXT.yaml'),
        componentCount: m.components.length,
        hookCount: m.hooks.length,
        tableCount: m.databaseTables.length,
        issueCount: m.issues.length
      })),
      componentUsage,
      tableUsage,
      hookUsage,
      edgeFunctionUsage
    };
    
    const yamlContent = yaml.stringify(masterIndex, {
      lineWidth: 120,
      defaultKeyType: 'PLAIN'
    });
    
    fs.writeFileSync(outputPath, yamlContent);
    
    // Print summary
    console.log('\n📊 Codebase Summary:');
    console.log(`   Pages: ${masterIndex.totalPages}`);
    console.log(`   Components: ${masterIndex.totalComponents}`);
    console.log(`   Hooks: ${masterIndex.totalHooks}`);
    console.log(`   Database Tables: ${masterIndex.totalTables}`);
    console.log(`   Edge Functions: ${masterIndex.totalEdgeFunctions}`);
    console.log(`   Orphaned Files: ${orphanedFiles.length}`);
    
    // Report issues
    const totalIssues = this.manifests.reduce((sum, m) => sum + m.issues.length, 0);
    if (totalIssues > 0) {
      console.log(`\n⚠️  Found ${totalIssues} issues across all pages`);
    }
  }

  private manifestToObject(manifest: PageManifest): Record<string, unknown> {
    return {
      page: manifest.page,
      route: manifest.route,
      lastAnalyzed: manifest.lastAnalyzed,
      dependencies: {
        components: manifest.components.map(c => ({
          name: c.name,
          path: c.path,
          usageCount: c.usageCount
        })),
        hooks: manifest.hooks.map(h => ({
          name: h.name,
          path: h.path,
          usageCount: h.usageCount
        })),
        utils: manifest.utils.map(u => ({
          name: u.name,
          path: u.path,
          usageCount: u.usageCount
        })),
        apiRoutes: manifest.apiRoutes.map(a => ({
          name: a.name,
          path: a.path
        }))
      },
      backend: {
        edgeFunctions: manifest.edgeFunctions,
        databaseTables: manifest.databaseTables
      },
      packages: manifest.externalPackages,
      exports: manifest.exports,
      issues: manifest.issues.length > 0 ? manifest.issues : undefined
    };
  }

  private manifestToYaml(manifest: PageManifest): string {
    const obj = this.manifestToObject(manifest);
    
    // Add header comment
    const header = `# CONTEXT.yaml - Auto-generated manifest for AI agents
# DO NOT EDIT MANUALLY - Run 'npm run generate:manifests' to regenerate
# Last analyzed: ${manifest.lastAnalyzed}
#
# This file describes all dependencies for: ${manifest.route}
# AI agents should use ONLY these files when working on this page.
#
`;
    
    return header + yaml.stringify(obj, {
      lineWidth: 100,
      defaultKeyType: 'PLAIN'
    });
  }
}

// CLI execution
if (require.main === module) {
  const config: ManifestGeneratorConfig = {
    analyzerConfig: {
      rootDir: process.cwd(),
      pagesDir: process.env.PAGES_DIR || 'src/app',
      componentsDir: process.env.COMPONENTS_DIR || 'src/components',
      hooksDir: process.env.HOOKS_DIR || 'src/hooks',
      utilsDir: process.env.UTILS_DIR || 'src/lib',
      apiDir: process.env.API_DIR || 'src/app/api',
      edgeFunctionsDir: process.env.EDGE_FUNCTIONS_DIR || 'supabase/functions',
    },
    generateMasterIndex: true,
    singleFile: false
  };
  
  const generator = new ManifestGenerator(config);
  generator.generate().catch(console.error);
}
