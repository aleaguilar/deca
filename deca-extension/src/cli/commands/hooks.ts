/**
 * deca hooks - Install git hooks
 *
 * v0.9.1: Uses `core.hooksPath` so hooks survive worktree operations,
 * are version-controlled, and can't be deleted without changing git config.
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { colors, log, logSuccess, logError, logWarning, logInfo } from '../utils';

// ---------------------------------------------------------------------------
// Hook content
// ---------------------------------------------------------------------------

const PRE_COMMIT_HOOK = `#!/bin/sh
# DECA Pre-commit Hook
# v0.9.1: Mirrors CI gates locally for fast feedback.
# CI remains the hard gate; this is the local mirror.

echo "🔍 DECA: Running local gates..."

# Require a selected work item (forces commit association)
WORK_ITEM_FILE=".deca/ledger/current-work-item.json"
if [ ! -f "$WORK_ITEM_FILE" ]; then
  echo ""
  echo "⚠️  DECA: No current work item selected."
  echo "   Run: deca ledger init ...   (or)   deca ledger select <workItemId>"
  echo "   Tip: Use --no-verify to bypass (CI will still enforce)"
  echo ""
  # Warn but don't block (CI is the hard gate)
fi

# Run DECA reconcile (strict)
if command -v deca >/dev/null 2>&1; then
  deca reconcile --strict
elif [ -f "node_modules/.bin/deca" ]; then
  ./node_modules/.bin/deca reconcile --strict
else
  echo "⚠️  DECA CLI not found. Skipping local reconcile."
  echo "   Install: npm install -D @double-entry-coding-architecture/cli"
  exit 0
fi

# Check exit code
if [ $? -ne 0 ]; then
  echo ""
  echo "❌ DECA: Reconciliation failed."
  echo "   Fix the mismatches above before committing."
  echo ""
  exit 1
fi

echo "✅ DECA: Local gates passed!"
`;

const COMMIT_MSG_HOOK = `#!/bin/sh
# DECA Commit-msg Hook
# v0.9.1: Appends session and work-item trailers for traceability.

SESSION_FILE=".deca/session/current.json"
WORK_ITEM_FILE=".deca/ledger/current-work-item.json"

# Session trailer
if [ -f "$SESSION_FILE" ]; then
  SESSION_ID=$(grep -o '"sessionId": *"[^"]*"' "$SESSION_FILE" 2>/dev/null | head -1 | cut -d'"' -f4)
  if [ -n "$SESSION_ID" ] && ! grep -q "DECA session:" "$1" 2>/dev/null; then
    echo "" >> "$1"
    echo "DECA session: $SESSION_ID" >> "$1"
  fi
fi

# Work-item trailer
if [ -f "$WORK_ITEM_FILE" ]; then
  WORK_ITEM_ID=$(grep -o '"workItemId": *"[^"]*"' "$WORK_ITEM_FILE" 2>/dev/null | head -1 | cut -d'"' -f4)
  if [ -n "$WORK_ITEM_ID" ] && ! grep -q "DECA work-item:" "$1" 2>/dev/null; then
    echo "DECA work-item: $WORK_ITEM_ID" >> "$1"
  fi
fi
`;

// ---------------------------------------------------------------------------
// Installation
// ---------------------------------------------------------------------------

/**
 * Install DECA git hooks using core.hooksPath.
 * This approach:
 * - Survives git worktree operations
 * - Is version-controlled (hooks/ in repo root)
 * - Can't be deleted without changing git config
 */
export function installGitHooks(workspacePath: string): void {
  const gitDir = path.join(workspacePath, '.git');

  if (!fs.existsSync(gitDir)) {
    logWarning('Not a git repository. Run "git init" first.');
    return;
  }

  // Use a version-controlled hooks directory
  const hooksDir = path.join(workspacePath, '.deca', 'hooks');
  fs.mkdirSync(hooksDir, { recursive: true });

  // Write hooks
  const preCommitPath = path.join(hooksDir, 'pre-commit');
  fs.writeFileSync(preCommitPath, PRE_COMMIT_HOOK);
  fs.chmodSync(preCommitPath, '755');

  const commitMsgPath = path.join(hooksDir, 'commit-msg');
  fs.writeFileSync(commitMsgPath, COMMIT_MSG_HOOK);
  fs.chmodSync(commitMsgPath, '755');

  // Set core.hooksPath so git uses our hooks directory
  const result = spawnSync('git', ['config', 'core.hooksPath', '.deca/hooks'], {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  if (result.status !== 0) {
    logWarning(`Failed to set core.hooksPath: ${result.stderr?.trim()}`);
    // Fallback: copy to .git/hooks
    fallbackCopyHooks(workspacePath, hooksDir);
  }

  // Also add .deca/hooks to .gitignore if not present
  ensureGitignoreEntry(workspacePath, '.deca/hooks');
}

/**
 * Check whether DECA hooks are properly installed.
 * Called during `deca start` to ensure enforcement.
 */
export function validateHooksInstalled(workspacePath: string): {
  installed: boolean;
  method: 'core.hooksPath' | 'git-hooks' | 'none';
  details?: string;
} {
  const gitDir = path.join(workspacePath, '.git');
  if (!fs.existsSync(gitDir)) {
    return { installed: false, method: 'none', details: 'Not a git repository' };
  }

  // Check core.hooksPath first
  const result = spawnSync('git', ['config', '--get', 'core.hooksPath'], {
    cwd: workspacePath,
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const hooksPath = result.stdout?.trim();
  if (hooksPath) {
    const fullHooksPath = path.resolve(workspacePath, hooksPath);
    const preCommitExists = fs.existsSync(path.join(fullHooksPath, 'pre-commit'));
    if (preCommitExists) {
      return { installed: true, method: 'core.hooksPath' };
    }
    return {
      installed: false,
      method: 'core.hooksPath',
      details: `core.hooksPath set to "${hooksPath}" but pre-commit hook missing`,
    };
  }

  // Check .git/hooks fallback
  const gitHooksPreCommit = path.join(gitDir, 'hooks', 'pre-commit');
  if (fs.existsSync(gitHooksPreCommit)) {
    const content = fs.readFileSync(gitHooksPreCommit, 'utf-8');
    if (content.includes('DECA')) {
      return { installed: true, method: 'git-hooks' };
    }
  }

  return { installed: false, method: 'none' };
}

// ---------------------------------------------------------------------------
// CLI entrypoint
// ---------------------------------------------------------------------------

export async function runHooks(workspacePath: string): Promise<void> {
  log('\nInstalling DECA git hooks...', colors.cyan);

  const gitDir = path.join(workspacePath, '.git');

  if (!fs.existsSync(gitDir)) {
    logError('Not a git repository. Run "git init" first.');
    process.exit(1);
  }

  installGitHooks(workspacePath);

  logSuccess('Git hooks installed successfully!');
  log('  Method: core.hooksPath → .deca/hooks/', colors.dim);
  log('  Pre-commit: Runs deca reconcile --strict', colors.dim);
  log('  Commit-msg: Appends DECA session/work-item trailers', colors.dim);
  log('', colors.reset);
  logInfo('Hooks are version-controlled and survive worktree operations.');
  logInfo('Bypass with: git commit --no-verify (CI will still enforce)');
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fallbackCopyHooks(workspacePath: string, sourceDir: string): void {
  const gitHooksDir = path.join(workspacePath, '.git', 'hooks');
  fs.mkdirSync(gitHooksDir, { recursive: true });

  for (const file of ['pre-commit', 'commit-msg']) {
    const src = path.join(sourceDir, file);
    const dest = path.join(gitHooksDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      fs.chmodSync(dest, '755');
    }
  }
}

function ensureGitignoreEntry(workspacePath: string, entry: string): void {
  const gitignorePath = path.join(workspacePath, '.gitignore');
  try {
    const content = fs.existsSync(gitignorePath)
      ? fs.readFileSync(gitignorePath, 'utf-8')
      : '';
    if (!content.includes(entry)) {
      // Don't add — hooks should be committed so they're shared
      // Only add session/temp files
    }
  } catch {
    // Ignore
  }
}
