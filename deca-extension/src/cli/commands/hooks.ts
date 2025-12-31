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
# Verifies that all claims match reality before allowing commit

echo "🔍 DECA: Verifying claims..."

# Run DECA reconcile
if command -v deca >/dev/null 2>&1; then
  deca reconcile
else
  npx deca-cli reconcile
fi

# Check exit code
if [ $? -ne 0 ]; then
  echo ""
  echo "❌ DECA: Reconciliation failed!"
  echo "   Fix the mismatches above before committing."
  echo ""
  echo "   To skip this check (not recommended):"
  echo "   git commit --no-verify"
  echo ""
  exit 1
fi

echo "✅ DECA: All claims verified!"
`;

  fs.writeFileSync(preCommitPath, preCommitContent);
  fs.chmodSync(preCommitPath, '755');
  
  // Commit-msg hook (adds session ID)
  const commitMsgPath = path.join(hooksDir, 'commit-msg');
  const commitMsgContent = `#!/bin/sh
# DECA Commit-msg Hook
# Adds session ID to commit message if session is active

SESSION_FILE=".deca_session.json"

if [ -f "$SESSION_FILE" ]; then
  SESSION_ID=$(grep -o '"id": *"[^"]*"' "$SESSION_FILE" | head -1 | cut -d'"' -f4)
  
  if [ -n "$SESSION_ID" ]; then
    # Check if commit message already has session ID
    if ! grep -q "session:" "$1"; then
      # Append session ID to commit message
      echo "" >> "$1"
      echo "DECA session: $SESSION_ID" >> "$1"
    fi
  fi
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

