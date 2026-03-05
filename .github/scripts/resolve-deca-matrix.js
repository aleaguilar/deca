#!/usr/bin/env node
const fs = require('fs');

const file = process.argv[2] || '.github/deca-ci-steps.json';
const raw = fs.readFileSync(file, 'utf8');
const parsed = JSON.parse(raw);

function normalize(steps = []) {
  return steps.map((step) => ({
    id: step.id,
    name: step.name,
    command: step.command,
    workingDirectory: step.workingDirectory || '.',
  }));
}

const required = normalize(parsed.required || []);
const advisory = normalize(parsed.advisory || []);

const outPath = process.env.GITHUB_OUTPUT;
if (!outPath) {
  console.log(JSON.stringify({ required, advisory }, null, 2));
  process.exit(0);
}

fs.appendFileSync(outPath, `required=${JSON.stringify(required)}\n`);
fs.appendFileSync(outPath, `advisory=${JSON.stringify(advisory)}\n`);
