#!/bin/bash

# DECA Hook Installer
#
# Installs git hooks that enforce DECA automatically.
# The agent CANNOT bypass these - they run on every commit.
# Supports both regular repos and git worktrees.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
HOOKS_SOURCE="$PROJECT_ROOT/hooks"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo " DECA Git Hooks Installer"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Check if we're in a git repo (supports both regular repos and worktrees)
if [ ! -d "$PROJECT_ROOT/.git" ] && [ ! -f "$PROJECT_ROOT/.git" ]; then
    echo -e "${RED}Error: Not a git repository${NC}"
    echo "Run 'git init' first, then run this script again."
    exit 1
fi

# Check if hooks directory exists
if [ ! -d "$HOOKS_SOURCE" ]; then
    echo -e "${RED}Error: hooks/ directory not found${NC}"
    echo "Expected location: $HOOKS_SOURCE"
    exit 1
fi

# Use core.hooksPath to point at the hooks/ directory in the repo.
# This works for both regular repos and worktrees, and keeps hooks in version control.
cd "$PROJECT_ROOT"
git config core.hooksPath hooks
chmod +x "$HOOKS_SOURCE/pre-commit" "$HOOKS_SOURCE/commit-msg" 2>/dev/null

echo -e "${GREEN}✓${NC} Set core.hooksPath → hooks/"
echo -e "${GREEN}✓${NC} pre-commit hook active"
echo -e "${GREEN}✓${NC} commit-msg hook active"

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN} DECA HOOKS INSTALLED${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "The following checks will run automatically on every commit:"
echo ""
echo "  pre-commit:"
echo "    1. Double-entry reconciliation (manifests must match code)"
echo "    2. Violation check (no new architectural issues)"
echo ""
echo "  commit-msg:"
echo "    1. Session ID required (format: [DECA-XXXXXXXX])"
echo ""
echo "To bypass in emergencies (human only):"
echo "  git commit --no-verify -m '[HUMAN] Emergency fix'"
echo ""
