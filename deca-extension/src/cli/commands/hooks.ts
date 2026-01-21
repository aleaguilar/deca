/**
 * deca hooks - Install git hooks
 */

import * as fs from 'fs';
import * as path from 'path';
import { colors, log, logSuccess, logError, logWarning } from '../utils';

/**
 * Install DECA git hooks (pre-commit, commit-msg)
 */
export function installGitHooks(workspacePath: string): void {
  const gitDir = path.join(workspacePath, '.git');
  const hooksDir = path.join(gitDir, 'hooks');
  
  if (!fs.existsSync(gitDir)) {
    logWarning('Not a git repository. Run "git init" first.');
    return;
  }
  
  // Ensure hooks directory exists
  fs.mkdirSync(hooksDir, { recursive: true });
  
  // Pre-commit hook
  const preCommitPath = path.join(hooksDir, 'pre-commit');
  const preCommitContent = `#!/bin/sh
# DECA Pre-commit Hook
# v0.9: Mirrors CI gates locally for fast feedback.
# CI remains the hard gate; this is the local mirror.

echo "🔍 DECA: Running local gates..."

# Require a selected work item (forces commit association)
WORK_ITEM_FILE=".deca/ledger/current-work-item.json"
if [ ! -f "$WORK_ITEM_FILE" ]; then
  echo ""
  echo "❌ DECA: No current work item selected."
  echo "   Run: deca ledger init ...   (or)   deca ledger select <workItemId>"
  echo ""
  exit 1
fi

# Run DECA reconcile (strict)
if command -v deca >/dev/null 2>&1; then
  deca reconcile --strict
else
  npx --yes @deca-dev/cli deca reconcile --strict
fi

# Check exit code
if [ $? -ne 0 ]; then
  echo ""
  echo "❌ DECA: Reconciliation failed."
  echo "   Fix the mismatches above before committing."
  echo ""
  exit 1
fi

# Ledger gate (merge mode)
if command -v deca >/dev/null 2>&1; then
  deca ledger validate --mode merge
else
  npx --yes @deca-dev/cli deca ledger validate --mode merge
fi

if [ $? -ne 0 ]; then
  echo ""
  echo "❌ DECA: Evidence ledger is not valid for merge gate."
  echo "   Fill required steps/evidence (or mark deferrals) before committing."
  echo ""
  exit 1
fi

echo "✅ DECA: Local gates passed!"
`;

  fs.writeFileSync(preCommitPath, preCommitContent);
  fs.chmodSync(preCommitPath, '755');
  
  // Commit-msg hook (adds session ID)
  const commitMsgPath = path.join(hooksDir, 'commit-msg');
  const commitMsgContent = `#!/bin/sh
# DECA Commit-msg Hook
# v0.9: Ensures commits are bound to BOTH:
# - session id
# - work item id

SESSION_FILE=".deca/session/current.json"
WORK_ITEM_FILE=".deca/ledger/current-work-item.json"

if [ ! -f "$SESSION_FILE" ]; then
  echo "❌ DECA: No active session. Run: deca start"
  exit 1
fi
if [ ! -f "$WORK_ITEM_FILE" ]; then
  echo "❌ DECA: No current work item selected. Run: deca ledger init ... (or) deca ledger select <id>"
  exit 1
fi

SESSION_ID=$(grep -o '"sessionId": *"[^"]*"' "$SESSION_FILE" | head -1 | cut -d'"' -f4)
WORK_ITEM_ID=$(grep -o '"workItemId": *"[^"]*"' "$WORK_ITEM_FILE" | head -1 | cut -d'"' -f4)

if [ -z "$SESSION_ID" ]; then
  echo "❌ DECA: Could not read sessionId from $SESSION_FILE"
  exit 1
fi
if [ -z "$WORK_ITEM_ID" ]; then
  echo "❌ DECA: Could not read workItemId from $WORK_ITEM_FILE"
  exit 1
fi

# Append binding if not present
if ! grep -q "DECA session:" "$1"; then
  echo "" >> "$1"
  echo "DECA session: $SESSION_ID" >> "$1"
fi
if ! grep -q "DECA work-item:" "$1"; then
  echo "DECA work-item: $WORK_ITEM_ID" >> "$1"
fi
`;

  fs.writeFileSync(commitMsgPath, commitMsgContent);
  fs.chmodSync(commitMsgPath, '755');
}

export async function runHooks(workspacePath: string): Promise<void> {
  log('\nInstalling DECA git hooks...', colors.cyan);
  
  const gitDir = path.join(workspacePath, '.git');
  
  if (!fs.existsSync(gitDir)) {
    logError('Not a git repository. Run "git init" first.');
    process.exit(1);
  }
  
  installGitHooks(workspacePath);
  
  logSuccess('Git hooks installed successfully!');
  log('  Pre-commit: Runs deca reconcile before each commit', colors.dim);
  log('  Commit-msg: Appends DECA session ID to commit messages', colors.dim);
}

