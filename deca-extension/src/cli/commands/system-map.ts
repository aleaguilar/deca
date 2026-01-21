/**
 * deca system-map - Generate a DECA-repo System Map (anti-drift)
 *
 * This is intentionally DECA-repo-only: it documents DECA itself from registries/code,
 * plus a small human "Vision" section at the top.
 */

import * as fs from 'fs';
import * as path from 'path';

import { colors, log, logError, logSuccess, logWarning } from '../utils';
import { allRules } from '../../audit';
import { getBuiltInRecipes } from '../recipes';

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf-8');
}

function extractCliCommands(cliIndexTs: string): string[] {
  // Extract case labels: case 'x':
  const re = /case\s+'([^']+)'\s*:/g;
  const commands = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(cliIndexTs)) !== null) {
    commands.add(m[1]);
  }
  return [...commands].sort();
}

function listToolFiles(workspacePath: string): string[] {
  const toolsDir = path.join(workspacePath, 'src', 'tools');
  if (!fs.existsSync(toolsDir)) return [];
  return fs
    .readdirSync(toolsDir)
    .filter((f) => f.endsWith('.ts'))
    .sort();
}

export async function runSystemMap(workspacePath: string, args: string[]): Promise<void> {
  const outIdx = args.indexOf('--out');
  const outPathArg = outIdx !== -1 ? args[outIdx + 1] : undefined;
  const outPath = outPathArg
    ? (path.isAbsolute(outPathArg) ? outPathArg : path.join(workspacePath, outPathArg))
    : path.join(workspacePath, 'DECA_SYSTEM_MAP.md');

  // Read CLI source for registry extraction
  const cliIndexPath = path.join(workspacePath, 'src', 'cli', 'index.ts');
  if (!fs.existsSync(cliIndexPath)) {
    logError(`System map generator expects a DECA repo workspace. Missing: ${cliIndexPath}`);
    process.exit(1);
  }

  const cliIndex = readText(cliIndexPath);
  const cliCommands = extractCliCommands(cliIndex);

  const recipes = getBuiltInRecipes();
  const toolFiles = listToolFiles(workspacePath);

  const now = new Date().toISOString();

  const md: string[] = [];
  md.push('<!-- AUTO-GENERATED FILE: DO NOT EDIT BY HAND -->');
  md.push(`<!-- Generated: ${now} -->`);
  md.push('');
  md.push('## Vision (Human)');
  md.push('');
  md.push('- DECA is a non-technical person’s answer to AI-agent drift: **AI writes, DECA audits**.');
  md.push('- Core MOAT: **non-AI deterministic verification** (reconcile/verify) + **enforced workflow**.');
  md.push('- This System Map covers **the DECA repo only** and is generated from registries to prevent drift.');
  md.push('');
  md.push('## System Map (Generated)');
  md.push('');
  md.push('### CLI Surface');
  md.push('');
  md.push(`- **Commands** (${cliCommands.length}):`);
  for (const c of cliCommands) md.push(`  - \`${c}\``);
  md.push('');
  md.push('### Recipes (Built-in)');
  md.push('');
  for (const [name, r] of Object.entries(recipes).sort(([a], [b]) => a.localeCompare(b))) {
    md.push(`- **\`${name}\`**: ${r.description ?? ''}`.trim());
    md.push(`  - Commands: \`${r.commands.join(' → ')}\``);
  }
  md.push('');
  md.push('### Audit Rules Registry');
  md.push('');
  md.push(`- **Rules** (${allRules.length}):`);
  for (const rule of allRules) {
    md.push(`  - \`${rule.id}\` — \`${rule.name}\` (${rule.category}/${rule.severity})`);
  }
  md.push('');
  md.push('### Evidence & Artifacts');
  md.push('');
  md.push('- **Baseline**: `DECA_BASELINE.json` (signed snapshot + coverage + tool metadata)');
  md.push('- **Manifests**: `CONTEXT.yaml` (per-directory module manifests)');
  md.push('- **Sessions**: `.deca/session/current.json` (active session context)');
  md.push('- **Evidence ledger**: `.deca/ledger/items/<workItemId>/ledger.json`');
  md.push('- **Evidence schemas**:');
  md.push('  - `src/ledger/schemas/ledger.schema.json`');
  md.push('  - `src/ledger/schemas/ai-review.schema.json`');
  md.push('  - `src/ledger/schemas/deploy-log.schema.json`');
  md.push('');
  md.push('### Tool Integrations');
  md.push('');
  if (toolFiles.length === 0) {
    md.push('- No `src/tools/*.ts` found (unexpected).');
  } else {
    md.push('- **Tool adapters** (by file):');
    for (const f of toolFiles) md.push(`  - \`src/tools/${f}\``);
  }
  md.push('');
  md.push('### Notes for Maintainers');
  md.push('');
  md.push('- This file is generated to prevent documentation drift. Update registries/code, then regenerate.');
  md.push(`- Regenerate: \`deca system-map\``);
  md.push('');

  fs.writeFileSync(outPath, md.join('\n'));
  logSuccess(`System map written: ${path.relative(workspacePath, outPath)}`);

  // Friendly warning if command list seems incomplete vs help docs
  if (!cliCommands.includes('ledger') || !cliCommands.includes('framework')) {
    logWarning('CLI command extraction may be missing v0.9 commands; verify cli/index.ts parsing logic.');
  }
}

