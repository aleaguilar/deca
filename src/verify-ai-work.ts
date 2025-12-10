#!/usr/bin/env node

/**
 * AI Work Verifier
 * 
 * Run AFTER every AI coding session to verify:
 * 1. AI only modified allowed files
 * 2. No forbidden imports were added
 * 3. Manifests still match reality
 * 4. No architectural violations
 * 
 * Usage:
 *   npx verify-ai-work --manifest src/app/checkout/CONTEXT.yaml
 *   npx verify-ai-work --page /checkout
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'yaml';
import { execSync } from 'child_process';
import { minimatch } from 'minimatch';
import chalk from 'chalk';
import { CodebaseAnalyzer, PageManifest } from './analyzer';

interface VerificationResult {
  passed: boolean;
  checks: CheckResult[];
  summary: string;
}

interface CheckResult {
  name: string;
  passed: boolean;
  message: string;
  details?: string[];
}

class AIWorkVerifier {
  private manifestPath: string;
  private manifest: PageManifest;
  private modifiedFiles: string[];
  private results: CheckResult[] = [];

  constructor(manifestPath: string) {
    this.manifestPath = manifestPath;
    this.manifest = this.loadManifest(manifestPath);
    this.modifiedFiles = this.getModifiedFiles();
  }

  private loadManifest(manifestPath: string): PageManifest {
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Manifest not found: ${manifestPath}`);
    }
    const content = fs.readFileSync(manifestPath, 'utf-8');
    return yaml.parse(content);
  }

  private getModifiedFiles(): string[] {
    try {
      // Get files modified since last commit
      const output = execSync('git diff --name-only HEAD', { encoding: 'utf-8' });
      return output.split('\n').filter(Boolean);
    } catch {
      // If not in git or no changes, check staged files
      try {
        const output = execSync('git diff --name-only --cached', { encoding: 'utf-8' });
        return output.split('\n').filter(Boolean);
      } catch {
        return [];
      }
    }
  }

  async verify(): Promise<VerificationResult> {
    console.log(chalk.blue('\n🔍 Verifying AI work...\n'));
    console.log(chalk.gray(`Manifest: ${this.manifestPath}`));
    console.log(chalk.gray(`Modified files: ${this.modifiedFiles.length}\n`));

    // Check 1: Permission boundaries
    await this.checkPermissionBoundaries();

    // Check 2: Forbidden imports
    await this.checkForbiddenImports();

    // Check 3: Manifest accuracy
    await this.checkManifestAccuracy();

    // Check 4: Hash integrity
    await this.checkHashIntegrity();

    // Check 5: Architectural rules (dependency-cruiser)
    await this.checkArchitecturalRules();

    // Check 6: Type safety
    await this.checkTypeSafety();

    // Generate summary
    const passed = this.results.every(r => r.passed);
    const summary = this.generateSummary();

    return { passed, checks: this.results, summary };
  }

  private async checkPermissionBoundaries(): Promise<void> {
    const violations: string[] = [];
    const { permissions } = this.manifest;

    for (const file of this.modifiedFiles) {
      // Check if file is in allowed_to_modify
      const isAllowed = permissions.allowedToModify.some(pattern => 
        minimatch(file, pattern, { matchBase: true })
      );

      // Check if file is explicitly forbidden
      const isForbidden = permissions.forbidden.some(pattern =>
        minimatch(file, pattern, { matchBase: true })
      );

      if (isForbidden) {
        violations.push(`${file} (FORBIDDEN - explicitly blocked)`);
      } else if (!isAllowed) {
        // Check if it's in read-only
        const isReadOnly = permissions.allowedToRead.some(pattern =>
          minimatch(file, pattern, { matchBase: true })
        );
        
        if (isReadOnly) {
          violations.push(`${file} (READ-ONLY - modification not allowed)`);
        } else {
          violations.push(`${file} (OUTSIDE SCOPE - not in any allowed pattern)`);
        }
      }
    }

    this.results.push({
      name: 'Permission Boundaries',
      passed: violations.length === 0,
      message: violations.length === 0 
        ? 'All modifications within allowed boundaries'
        : `${violations.length} permission violation(s) detected`,
      details: violations
    });
  }

  private async checkForbiddenImports(): Promise<void> {
    const violations: string[] = [];
    const { constraints } = this.manifest;

    for (const file of this.modifiedFiles) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
      if (!fs.existsSync(file)) continue;

      const content = fs.readFileSync(file, 'utf-8');

      for (const forbidden of constraints.forbiddenImports) {
        // Check for import statements matching the forbidden pattern
        const importRegex = new RegExp(
          `import\\s+.*?from\\s+['"]${forbidden.pattern.replace('*', '.*')}['"]`,
          'g'
        );

        if (importRegex.test(content)) {
          violations.push(`${file}: imports from '${forbidden.pattern}' - ${forbidden.reason}`);
        }
      }
    }

    this.results.push({
      name: 'Forbidden Imports',
      passed: violations.length === 0,
      message: violations.length === 0
        ? 'No forbidden imports detected'
        : `${violations.length} forbidden import(s) detected`,
      details: violations
    });
  }

  private async checkManifestAccuracy(): Promise<void> {
    const analyzer = new CodebaseAnalyzer();
    await analyzer.initialize();

    // Get the page file from manifest
    const pageFile = path.join(process.cwd(), this.manifest.page);
    
    if (!fs.existsSync(pageFile)) {
      this.results.push({
        name: 'Manifest Accuracy',
        passed: false,
        message: `Page file not found: ${this.manifest.page}`
      });
      return;
    }

    // Re-analyze the page
    const freshManifest = await analyzer.analyzeFile(pageFile);

    // Compare dependencies
    const discrepancies: string[] = [];

    // Check components
    const currentComponents = new Set(this.manifest.components.map(c => c.path));
    const freshComponents = new Set(freshManifest.components.map(c => c.path));

    for (const comp of freshComponents) {
      if (!currentComponents.has(comp)) {
        discrepancies.push(`NEW: Component ${comp} added but not in manifest`);
      }
    }
    for (const comp of currentComponents) {
      if (!freshComponents.has(comp)) {
        discrepancies.push(`REMOVED: Component ${comp} in manifest but no longer used`);
      }
    }

    // Check hooks
    const currentHooks = new Set(this.manifest.hooks.map(h => h.path));
    const freshHooks = new Set(freshManifest.hooks.map(h => h.path));

    for (const hook of freshHooks) {
      if (!currentHooks.has(hook)) {
        discrepancies.push(`NEW: Hook ${hook} added but not in manifest`);
      }
    }
    for (const hook of currentHooks) {
      if (!freshHooks.has(hook)) {
        discrepancies.push(`REMOVED: Hook ${hook} in manifest but no longer used`);
      }
    }

    // Check database tables
    const currentTables = new Set(this.manifest.databaseTables.map(t => 
      typeof t === 'string' ? t : t.name
    ));
    const freshTables = new Set(freshManifest.databaseTables.map(t =>
      typeof t === 'string' ? t : t.name
    ));

    for (const table of freshTables) {
      if (!currentTables.has(table)) {
        discrepancies.push(`NEW: Database table '${table}' used but not in manifest`);
      }
    }

    this.results.push({
      name: 'Manifest Accuracy',
      passed: discrepancies.length === 0,
      message: discrepancies.length === 0
        ? 'Manifest matches current code'
        : `${discrepancies.length} discrepancy(ies) found`,
      details: discrepancies
    });
  }

  private async checkHashIntegrity(): Promise<void> {
    if (!this.manifest.hash) {
      this.results.push({
        name: 'Hash Integrity',
        passed: true,
        message: 'No hash in manifest (skipped)'
      });
      return;
    }

    // Regenerate hash from current manifest content
    const crypto = await import('crypto');
    
    // Remove the hash field before computing
    const manifestForHash = { ...this.manifest };
    delete (manifestForHash as any).hash;
    
    const content = JSON.stringify(manifestForHash, Object.keys(manifestForHash).sort());
    const freshHash = crypto.createHash('sha256')
      .update(content)
      .digest('hex')
      .slice(0, 16);

    const passed = freshHash === this.manifest.hash;

    this.results.push({
      name: 'Hash Integrity',
      passed,
      message: passed
        ? 'Manifest hash matches content'
        : 'Manifest hash mismatch - manifest may be tampered or outdated',
      details: passed ? undefined : [
        `Expected: ${this.manifest.hash}`,
        `Computed: ${freshHash}`
      ]
    });
  }

  private async checkArchitecturalRules(): Promise<void> {
    try {
      // Run dependency-cruiser
      execSync('npx depcruise --config .dependency-cruiser.js --output-type err src/', {
        encoding: 'utf-8',
        stdio: 'pipe'
      });

      this.results.push({
        name: 'Architectural Rules',
        passed: true,
        message: 'No architectural violations detected'
      });
    } catch (error: any) {
      // dependency-cruiser returns non-zero on violations
      const output = error.stdout || error.message;
      
      this.results.push({
        name: 'Architectural Rules',
        passed: false,
        message: 'Architectural violations detected',
        details: output.split('\n').filter(Boolean).slice(0, 10)
      });
    }
  }

  private async checkTypeSafety(): Promise<void> {
    try {
      execSync('npx tsc --noEmit', {
        encoding: 'utf-8',
        stdio: 'pipe'
      });

      this.results.push({
        name: 'Type Safety',
        passed: true,
        message: 'TypeScript compilation passed'
      });
    } catch (error: any) {
      const output = error.stdout || error.message;
      const errors = output.split('\n').filter((line: string) => line.includes('error TS'));

      this.results.push({
        name: 'Type Safety',
        passed: false,
        message: `${errors.length} TypeScript error(s)`,
        details: errors.slice(0, 5)
      });
    }
  }

  private generateSummary(): string {
    const passed = this.results.filter(r => r.passed).length;
    const total = this.results.length;

    if (passed === total) {
      return '✅ All checks passed. AI work verified and safe to commit.';
    } else {
      const failed = this.results.filter(r => !r.passed).map(r => r.name);
      return `❌ ${total - passed} check(s) failed: ${failed.join(', ')}`;
    }
  }

  printReport(result: VerificationResult): void {
    console.log('\n' + '═'.repeat(60));
    console.log(chalk.bold('  AI WORK VERIFICATION REPORT'));
    console.log('═'.repeat(60) + '\n');

    for (const check of result.checks) {
      const icon = check.passed ? chalk.green('✓') : chalk.red('✗');
      const status = check.passed ? chalk.green('PASS') : chalk.red('FAIL');
      
      console.log(`${icon} ${chalk.bold(check.name)}: ${status}`);
      console.log(`  ${check.message}`);
      
      if (check.details && check.details.length > 0) {
        console.log(chalk.gray('  Details:'));
        for (const detail of check.details) {
          console.log(chalk.gray(`    • ${detail}`));
        }
      }
      console.log('');
    }

    console.log('═'.repeat(60));
    console.log(result.passed 
      ? chalk.green.bold(result.summary)
      : chalk.red.bold(result.summary)
    );
    console.log('═'.repeat(60) + '\n');

    if (!result.passed) {
      console.log(chalk.yellow('To fix:'));
      console.log(chalk.yellow('  1. Review the violations above'));
      console.log(chalk.yellow('  2. Either fix the code or update the manifest'));
      console.log(chalk.yellow('  3. Run: npm run manifest:generate'));
      console.log(chalk.yellow('  4. Re-run this verification\n'));
    }
  }
}

// CLI
async function main() {
  const args = process.argv.slice(2);
  let manifestPath: string | null = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--manifest' && args[i + 1]) {
      manifestPath = args[++i];
    } else if (args[i] === '--page' && args[i + 1]) {
      // Convert page route to manifest path
      const route = args[++i].replace(/^\//, '');
      manifestPath = `src/app/${route}/CONTEXT.yaml`;
    }
  }

  if (!manifestPath) {
    console.log('Usage:');
    console.log('  npx verify-ai-work --manifest src/app/checkout/CONTEXT.yaml');
    console.log('  npx verify-ai-work --page /checkout');
    process.exit(1);
  }

  const verifier = new AIWorkVerifier(manifestPath);
  const result = await verifier.verify();
  verifier.printReport(result);
  
  process.exit(result.passed ? 0 : 1);
}

main().catch(error => {
  console.error(chalk.red('Verification failed:'), error.message);
  process.exit(1);
});
