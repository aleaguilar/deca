#!/usr/bin/env node

/**
 * DECA Postinstall Script
 * 
 * Displays first-time setup hints after npm install.
 * No prompts, just informational output.
 */

const path = require('path');
const fs = require('fs');

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const GREEN = '\x1b[32m';
const CYAN = '\x1b[36m';
const DIM = '\x1b[2m';

// Get repository URL from package.json
let repoUrl = '';
let issuesUrl = '';
try {
  const pkgPath = path.join(__dirname, '..', 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    // Handle repository as string or object
    if (typeof pkg.repository === 'string') {
      repoUrl = pkg.repository;
    } else if (pkg.repository && pkg.repository.url) {
      // Convert git+https://... or git://... to https://...
      repoUrl = pkg.repository.url
        .replace(/^git\+/, '')
        .replace(/^git:\/\//, 'https://')
        .replace(/\.git$/, '');
    }
    // Use bugs.url if available, otherwise derive from repo URL
    if (pkg.bugs && pkg.bugs.url) {
      issuesUrl = pkg.bugs.url;
    } else if (repoUrl) {
      issuesUrl = `${repoUrl}/issues`;
    }
  }
} catch {
  // Silently ignore - URLs will just be empty
}

// Build documentation lines only if URLs are available
const docLine = repoUrl ? `${DIM}Documentation: ${repoUrl}${RESET}` : '';
const issuesLine = issuesUrl ? `${DIM}Issues: ${issuesUrl}${RESET}` : '';
const linksSection = [docLine, issuesLine].filter(Boolean).join('\n');

console.log(`
${CYAN}╔══════════════════════════════════════════════════════════════════════╗${RESET}
${CYAN}║${RESET}  ${BOLD}DECA${RESET} - Double-Entry Coding Architecture                           ${CYAN}║${RESET}
${CYAN}║${RESET}  ${DIM}Zero-trust AI verification for codebases${RESET}                           ${CYAN}║${RESET}
${CYAN}╚══════════════════════════════════════════════════════════════════════╝${RESET}

${GREEN}✓${RESET} Installation complete!

${BOLD}Quick Start:${RESET}

  ${CYAN}deca init${RESET}              Initialize DECA in your project
  ${CYAN}deca start${RESET}             Start a development session
  ${CYAN}deca reconcile${RESET}         Verify code matches manifests
  ${CYAN}deca audit${RESET}             Run security & quality scan
  ${CYAN}deca --help${RESET}            Show all commands

${BOLD}What DECA Does:${RESET}

  1. Creates CONTEXT.yaml manifests to track dependencies
  2. Verifies AI-generated code matches declared dependencies
  3. Detects undeclared imports, orphaned files, and security issues
  4. Provides session tracking for AI-assisted development
${linksSection ? '\n' + linksSection : ''}
`);

