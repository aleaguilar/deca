#!/usr/bin/env node
const fs = require('fs');

const file = process.argv[2] || '.github/deca-ci-steps.json';
const raw = fs.readFileSync(file, 'utf8');
const parsed = JSON.parse(raw);

function normalize(steps = []) {
  return steps.map((step) => ({
    id: step.id,
    number: step.number ?? null,
    name: step.name,
    command: step.command,
    tier: step.tier || 'advisory',
    workingDirectory: step.workingDirectory || '.',
  }));
}

const explicitSteps = Array.isArray(parsed.steps) ? parsed.steps : null;
const requiredLegacy = Array.isArray(parsed.required) ? parsed.required : [];
const advisoryLegacy = Array.isArray(parsed.advisory) ? parsed.advisory : [];

const steps = explicitSteps
  ? normalize(explicitSteps)
  : [
      ...normalize(requiredLegacy).map((step) => ({ ...step, tier: 'required' })),
      ...normalize(advisoryLegacy).map((step) => ({ ...step, tier: 'advisory' })),
    ];

const required = steps.filter((step) => step.tier === 'required');
const advisory = steps.filter((step) => step.tier !== 'required');

const outPath = process.env.GITHUB_OUTPUT;
if (!outPath) {
  console.log(JSON.stringify({ steps, required, advisory }, null, 2));
  process.exit(0);
}

fs.appendFileSync(outPath, `steps=${JSON.stringify(steps)}\n`);
fs.appendFileSync(outPath, `required=${JSON.stringify(required)}\n`);
fs.appendFileSync(outPath, `advisory=${JSON.stringify(advisory)}\n`);
