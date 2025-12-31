#!/usr/bin/env node

/**
 * DECA Bootstrap - First-time setup for existing codebases
 * 
 * This script:
 * 1. Runs all analysis tools
 * 2. Captures existing violations as a baseline
 * 3. Generates manifests if they don't exist
 * 4. Creates a findings report for triage
 * 
 * Usage:
 *   npx ts-node scripts/deca-bootstrap.ts
 *   npx ts-node scripts/deca-bootstrap.ts --src src/
 *   npx ts-node scripts/deca-bootstrap.ts --output ./deca-output/
 */

import { execSync, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

// Safe JSON parse helper to prevent crashes on malformed output
function safeJsonParse<T>(json: string, fallback: T, context: string): T {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    console.warn(`[WARN] Failed to parse JSON from ${context}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
}

// ANSI colors
const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

interface CircularDependency {
  cycle: string[];
  id: string;
}

interface ArchitecturalViolation {
  rule: string;
  from: string;
  to: string;
  severity: string;
  message?: string;
  id: string;
}

interface PatternViolation {
  rule: string;
  file: string;
  line: number;
  column: number;
  message: string;
  severity: string;
  id: string;
}

interface Baseline {
  version: "1.0";
  generated_at: string;
  source_dir: string;
  known_issues: {
    circular_dependencies: CircularDependency[];
    architectural_violations: ArchitecturalViolation[];
    pattern_violations: PatternViolation[];
  };
  counts: {
    circular: number;
    architectural: number;
    patterns: number;
    total: number;
  };
  tools_used: {
    madge: boolean;
    dependency_cruiser: boolean;
    ast_grep: boolean;
  };
}

function log(message: string, color = RESET) {
  console.log(`${color}${message}${RESET}`);
}

function header(title: string) {
  console.log('\n' + '═'.repeat(70));
  log(` ${title}`, BOLD);
  console.log('═'.repeat(70));
}

function subheader(title: string) {
  console.log('\n' + '─'.repeat(50));
  log(` ${title}`, CYAN);
  console.log('─'.repeat(50));
}

function generateId(parts: string[]): string {
  // Create a stable ID from the parts
  const str = parts.join('|');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

function runCommand(cmd: string, ignoreError = false): string {
  try {
    return execSync(cmd, { 
      encoding: 'utf-8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe']
    });
  } catch (error: any) {
    if (ignoreError) {
      return error.stdout || error.stderr || '';
    }
    throw error;
  }
}

function checkToolAvailable(tool: string): boolean {
  // Whitelist of allowed tools to prevent command injection
  const allowedTools = ['madge', 'depcruise', 'knip', 'ts-prune', 'sg'];
  if (!allowedTools.includes(tool)) {
    return false;
  }
  
  try {
    // Try 'which' first (secure: uses spawnSync with array args)
    const whichResult = spawnSync('which', [tool], { 
      stdio: 'pipe',
      shell: false
    });
    if (whichResult.status === 0) return true;
    
    // Fall back to npx version check
    const npxResult = spawnSync('npx', [tool, '--version'], { 
      stdio: 'pipe',
      shell: false
    });
    return npxResult.status === 0;
  } catch {
    return false;
  }
}

function findCircularDependencies(srcDir: string): CircularDependency[] {
  log('\nRunning madge for circular dependencies...', DIM);
  
  try {
    const output = runCommand(`npx madge --circular --json ${srcDir} 2>/dev/null`, true);
    if (!output.trim()) return [];
    
    const cycles = safeJsonParse<string[][]>(output, [], 'madge circular');
    return cycles.map(cycle => ({
      cycle,
      id: generateId(cycle)
    }));
  } catch (error) {
    log('  madge not available or failed', YELLOW);
    return [];
  }
}

function findArchitecturalViolations(srcDir: string): ArchitecturalViolation[] {
  log('\nRunning dependency-cruiser for architectural violations...', DIM);
  
  const configPath = '.dependency-cruiser.js';
  if (!fs.existsSync(configPath)) {
    log('  No .dependency-cruiser.js config found, skipping', YELLOW);
    return [];
  }
  
  try {
    const output = runCommand(
      `npx depcruise --config ${configPath} --output-type json ${srcDir} 2>/dev/null`,
      true
    );
    if (!output.trim()) return [];
    
    const result = safeJsonParse<{ modules?: any[] }>(output, { modules: [] }, 'dependency-cruiser');
    const violations: ArchitecturalViolation[] = [];
    
    for (const module of result.modules || []) {
      for (const dep of module.dependencies || []) {
        for (const rule of dep.rules || []) {
          violations.push({
            rule: rule.name,
            from: module.source,
            to: dep.resolved || dep.module,
            severity: rule.severity,
            message: rule.comment,
            id: generateId([rule.name, module.source, dep.resolved || dep.module])
          });
        }
      }
    }
    
    return violations;
  } catch (error) {
    log('  dependency-cruiser failed', YELLOW);
    return [];
  }
}

function findPatternViolations(srcDir: string): PatternViolation[] {
  log('\nRunning ast-grep for pattern violations...', DIM);
  
  const configPath = 'sgconfig.yml';
  if (!fs.existsSync(configPath)) {
    log('  No sgconfig.yml config found, skipping', YELLOW);
    return [];
  }
  
  try {
    const output = runCommand(
      `npx sg scan --config ${configPath} --json ${srcDir} 2>/dev/null`,
      true
    );
    if (!output.trim() || output.trim() === '[]') return [];
    
    const results = safeJsonParse<any[]>(output, [], 'ast-grep');
    return results.map((r: any) => ({
      rule: r.ruleId || r.rule || 'unknown',
      file: r.file || r.path,
      line: r.range?.start?.line || r.line || 0,
      column: r.range?.start?.column || r.column || 0,
      message: r.message,
      severity: r.severity || 'warning',
      id: generateId([r.ruleId || r.rule, r.file || r.path, String(r.range?.start?.line || r.line || 0)])
    }));
  } catch (error) {
    log('  ast-grep failed or no violations found', YELLOW);
    return [];
  }
}

function generateFindingsReport(baseline: Baseline): string {
  const lines: string[] = [];
  
  lines.push('# DECA Findings Report');
  lines.push('');
  lines.push(`Generated: ${baseline.generated_at}`);
  lines.push(`Source: ${baseline.source_dir}`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Category | Count | Action |');
  lines.push('|----------|-------|--------|');
  lines.push(`| Circular Dependencies | ${baseline.counts.circular} | Fix or document |`);
  lines.push(`| Architectural Violations | ${baseline.counts.architectural} | Fix or add to allowed |`);
  lines.push(`| Pattern Violations | ${baseline.counts.patterns} | Fix or disable rule |`);
  lines.push(`| **Total** | **${baseline.counts.total}** | |`);
  lines.push('');
  
  // Circular Dependencies
  if (baseline.known_issues.circular_dependencies.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push('## Circular Dependencies');
    lines.push('');
    lines.push('These files import each other in a cycle. This can cause runtime issues.');
    lines.push('');
    
    for (const { cycle, id } of baseline.known_issues.circular_dependencies) {
      lines.push(`### Cycle \`${id}\``);
      lines.push('```');
      lines.push(cycle.join(' → ') + ' → ' + cycle[0]);
      lines.push('```');
      lines.push('');
      lines.push('**Options:**');
      lines.push('- [ ] Refactor to break the cycle');
      lines.push('- [ ] Extract shared code to a new module');
      lines.push('- [ ] Document as intentional (add to baseline)');
      lines.push('');
    }
  }
  
  // Architectural Violations
  if (baseline.known_issues.architectural_violations.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push('## Architectural Violations');
    lines.push('');
    lines.push('These imports violate the defined architectural rules.');
    lines.push('');
    
    // Group by rule
    const byRule = new Map<string, ArchitecturalViolation[]>();
    for (const v of baseline.known_issues.architectural_violations) {
      const existing = byRule.get(v.rule) || [];
      existing.push(v);
      byRule.set(v.rule, existing);
    }
    
    for (const [rule, violations] of byRule) {
      lines.push(`### Rule: \`${rule}\``);
      lines.push('');
      if (violations[0].message) {
        lines.push(`> ${violations[0].message}`);
        lines.push('');
      }
      lines.push('| From | To | ID |');
      lines.push('|------|----|----|');
      for (const v of violations) {
        lines.push(`| \`${v.from}\` | \`${v.to}\` | \`${v.id}\` |`);
      }
      lines.push('');
      lines.push('**Options:**');
      lines.push('- [ ] Fix the import structure');
      lines.push('- [ ] Modify the rule if too strict');
      lines.push('- [ ] Add exception to baseline');
      lines.push('');
    }
  }
  
  // Pattern Violations
  if (baseline.known_issues.pattern_violations.length > 0) {
    lines.push('---');
    lines.push('');
    lines.push('## Pattern Violations');
    lines.push('');
    lines.push('These code patterns were flagged by ast-grep rules.');
    lines.push('');
    
    // Group by rule
    const byRule = new Map<string, PatternViolation[]>();
    for (const v of baseline.known_issues.pattern_violations) {
      const existing = byRule.get(v.rule) || [];
      existing.push(v);
      byRule.set(v.rule, existing);
    }
    
    for (const [rule, violations] of byRule) {
      lines.push(`### Rule: \`${rule}\``);
      lines.push('');
      lines.push('| File | Line | ID |');
      lines.push('|------|------|----|');
      for (const v of violations) {
        lines.push(`| \`${v.file}\` | ${v.line} | \`${v.id}\` |`);
      }
      lines.push('');
      lines.push(`**Message:** ${violations[0].message || 'No message'}`);
      lines.push('');
      lines.push('**Options:**');
      lines.push('- [ ] Fix the code pattern');
      lines.push('- [ ] Disable rule if not applicable');
      lines.push('- [ ] Add to baseline if intentional');
      lines.push('');
    }
  }
  
  // Next Steps
  lines.push('---');
  lines.push('');
  lines.push('## Next Steps');
  lines.push('');
  lines.push('1. **Review this report** and decide action for each finding');
  lines.push('2. **Fix what you can** - reduce the baseline');
  lines.push('3. **Document exceptions** - update baseline with justifications');
  lines.push('4. **Commit the baseline** - `DECA_BASELINE.json` should be in version control');
  lines.push('5. **Enable enforcement** - future violations will fail CI');
  lines.push('');
  lines.push('```bash');
  lines.push('# After fixing issues, regenerate baseline:');
  lines.push('npm run deca:bootstrap');
  lines.push('');
  lines.push('# Verify no new issues:');
  lines.push('npm run deca:verify');
  lines.push('```');
  
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  let srcDir = 'src/';
  let outputDir = '.';
  
  // Parse arguments
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--src' && args[i + 1]) {
      srcDir = args[i + 1];
      i++;
    } else if (args[i] === '--output' && args[i + 1]) {
      outputDir = args[i + 1];
      i++;
    }
  }
  
  // Ensure directories exist
  if (!fs.existsSync(srcDir)) {
    log(`\n❌ Source directory not found: ${srcDir}`, RED);
    process.exit(1);
  }
  
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  header('DECA BOOTSTRAP');
  log(`\nSource: ${srcDir}`, BLUE);
  log(`Output: ${outputDir}`, BLUE);
  
  // Check for existing baseline
  const baselinePath = path.join(outputDir, 'DECA_BASELINE.json');
  if (fs.existsSync(baselinePath)) {
    log('\n⚠️  Existing DECA_BASELINE.json found', YELLOW);
    log('   This will be overwritten with fresh analysis', YELLOW);
  }
  
  // Run analysis
  header('ANALYZING CODEBASE');
  
  const circularDeps = findCircularDependencies(srcDir);
  log(`  Found ${circularDeps.length} circular dependency cycles`, 
    circularDeps.length > 0 ? YELLOW : GREEN);
  
  const archViolations = findArchitecturalViolations(srcDir);
  log(`  Found ${archViolations.length} architectural violations`,
    archViolations.length > 0 ? YELLOW : GREEN);
  
  const patternViolations = findPatternViolations(srcDir);
  log(`  Found ${patternViolations.length} pattern violations`,
    patternViolations.length > 0 ? YELLOW : GREEN);
  
  // Build baseline
  const baseline: Baseline = {
    version: "1.0",
    generated_at: new Date().toISOString(),
    source_dir: srcDir,
    known_issues: {
      circular_dependencies: circularDeps,
      architectural_violations: archViolations,
      pattern_violations: patternViolations
    },
    counts: {
      circular: circularDeps.length,
      architectural: archViolations.length,
      patterns: patternViolations.length,
      total: circularDeps.length + archViolations.length + patternViolations.length
    },
    tools_used: {
      madge: circularDeps.length > 0 || fs.existsSync('node_modules/.bin/madge'),
      dependency_cruiser: archViolations.length > 0 || fs.existsSync('.dependency-cruiser.js'),
      ast_grep: patternViolations.length > 0 || fs.existsSync('sgconfig.yml')
    }
  };
  
  // Write baseline
  header('GENERATING OUTPUT');
  
  const baselineJson = JSON.stringify(baseline, null, 2);
  fs.writeFileSync(baselinePath, baselineJson);
  log(`\n✅ Created ${baselinePath}`, GREEN);
  
  // Write findings report
  const findingsPath = path.join(outputDir, 'DECA_FINDINGS.md');
  const findingsReport = generateFindingsReport(baseline);
  fs.writeFileSync(findingsPath, findingsReport);
  log(`✅ Created ${findingsPath}`, GREEN);
  
  // Summary
  header('BOOTSTRAP COMPLETE');
  
  if (baseline.counts.total === 0) {
    log('\n🎉 No issues found! Your codebase is clean.', GREEN);
    log('   DECA enforcement is ready to use.', GREEN);
  } else {
    log(`\n⚠️  Found ${baseline.counts.total} existing issues`, YELLOW);
    log('', RESET);
    log('   These are now tracked in DECA_BASELINE.json', RESET);
    log('   Review DECA_FINDINGS.md for triage guidance', RESET);
    log('', RESET);
    log('   Future runs of deca:verify will:', RESET);
    log('   - PASS if no NEW issues are introduced', GREEN);
    log('   - FAIL if NEW issues appear', RED);
    log('   - WARN about existing baselined issues', YELLOW);
  }
  
  log('\nNext steps:', BOLD);
  log('  1. Review DECA_FINDINGS.md');
  log('  2. Fix issues or accept them in baseline');
  log('  3. Commit DECA_BASELINE.json to version control');
  log('  4. Run `npm run deca:verify` to confirm setup');
  log('');
}

main().catch(error => {
  log(`\n❌ Bootstrap failed: ${error.message}`, RED);
  process.exit(1);
});
