#!/bin/bash

# Accounting-Based Coding Setup Script
# 
# This script helps you adopt ABC in an existing project.
# Run: curl -fsSL https://raw.githubusercontent.com/aleaguilar/accounting-based-coding/main/setup.sh | bash

set -e

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  ACCOUNTING-BASED CODING: Setup"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Check if we're in a git repo
if [ ! -d ".git" ]; then
  echo "❌ Error: Not in a git repository."
  echo "   Please run this from your project root."
  exit 1
fi

# Check if package.json exists
if [ ! -f "package.json" ]; then
  echo "❌ Error: No package.json found."
  echo "   This tool is designed for Node.js projects."
  exit 1
fi

echo "📦 Installing analysis tools..."
npm install -D dependency-cruiser knip madge ts-prune @ast-grep/cli

echo ""
echo "📁 Creating directory structure..."
mkdir -p .manifests
mkdir -p scripts/abc
mkdir -p .github/workflows

echo ""
echo "📄 Downloading configuration files..."

# Download configs
REPO_URL="https://raw.githubusercontent.com/aleaguilar/accounting-based-coding/main"

curl -fsSL "$REPO_URL/configs/.dependency-cruiser.js" -o .dependency-cruiser.js
curl -fsSL "$REPO_URL/configs/knip.json" -o knip.json
curl -fsSL "$REPO_URL/configs/abc.config.yaml" -o abc.config.yaml

echo ""
echo "📜 Downloading scripts..."

curl -fsSL "$REPO_URL/scripts/analyze.ts" -o scripts/abc/analyze.ts
curl -fsSL "$REPO_URL/scripts/generate-manifests.ts" -o scripts/abc/generate-manifests.ts
curl -fsSL "$REPO_URL/scripts/ai-context.ts" -o scripts/abc/ai-context.ts

echo ""
echo "🔧 Downloading GitHub workflow..."

curl -fsSL "$REPO_URL/.github/workflows/manifest-audit.yml" -o .github/workflows/manifest-audit.yml

echo ""
echo "📝 Adding scripts to package.json..."

# Add scripts using node
node -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));

pkg.scripts = pkg.scripts || {};
pkg.scripts['abc:analyze'] = 'ts-node scripts/abc/analyze.ts';
pkg.scripts['abc:generate'] = 'ts-node scripts/abc/generate-manifests.ts';
pkg.scripts['abc:context'] = 'ts-node scripts/abc/ai-context.ts';
pkg.scripts['abc:deps'] = 'depcruise --config .dependency-cruiser.js --output-type err src/';
pkg.scripts['abc:circular'] = 'madge --circular src/';
pkg.scripts['abc:unused'] = 'knip';
pkg.scripts['abc:validate'] = 'npm run abc:deps && npm run abc:circular';

fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2));
"

echo ""
echo "🔍 Running initial analysis..."
npm run abc:analyze 2>/dev/null || echo "   (Some tools may need configuration)"

echo ""
echo "📊 Generating initial manifests..."
npm run abc:generate 2>/dev/null || echo "   (Will generate once src/ exists)"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  ✅ Setup Complete!"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Next steps:"
echo ""
echo "1. Review and customize abc.config.yaml for your project"
echo ""
echo "2. Generate manifests:"
echo "   npm run abc:generate"
echo ""
echo "3. Before AI work, load context:"
echo "   npm run abc:context -- --page /your-page"
echo ""
echo "4. Add to your CLAUDE.md or .cursorrules:"
echo "   'Read .manifests/ for context boundaries'"
echo ""
echo "5. Commit the setup:"
echo "   git add ."
echo "   git commit -m 'feat: add accounting-based coding'"
echo ""
echo "Documentation: https://github.com/aleaguilar/accounting-based-coding"
echo ""
