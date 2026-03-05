#!/usr/bin/env node
const fs = require('fs');

const file = process.argv[2] || '.github/deca-ci-steps.json';
const raw = fs.readFileSync(file, 'utf8');
const parsed = JSON.parse(raw);

function normalizeCommands(steps = []) {
  return steps.map((step) => ({
    id: step.id,
    stepNumber: step.stepNumber,
    name: step.name,
    command: step.command,
    enforcement: step.enforcement,
    workingDirectory: step.workingDirectory || '.',
  }));
}

function normalizeManual(steps = []) {
  return steps.map((step) => ({
    id: step.id,
    stepNumber: step.stepNumber,
    name: step.name,
    attestationToken: step.attestationToken,
    enforcement: step.enforcement,
  }));
}

const required = normalizeCommands(parsed.required || []);
const advisory = normalizeCommands(parsed.advisory || []);
const manualRequired = normalizeManual(parsed.manualRequired || []);

const outPath = process.env.GITHUB_OUTPUT;
if (!outPath) {
  console.log(JSON.stringify({ required, advisory, manualRequired }, null, 2));
  process.exit(0);
}

fs.appendFileSync(outPath, `required=${JSON.stringify(required)}\n`);
fs.appendFileSync(outPath, `advisory=${JSON.stringify(advisory)}\n`);
fs.appendFileSync(outPath, `manual_required=${JSON.stringify(manualRequired)}\n`);
