#!/bin/bash

# DECA Hook Installer
#
# Installs git hooks that enforce DECA automatically.
# The agent CANNOT bypass these - they run on every commit.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
HOOKS_SOURCE="$PROJECT_ROOT/hooks"
HOOKS_TARGET="$PROJECT_ROOT/.git/hooks"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo " DECA Git Hooks Installer"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# Check if we're in a git repo
if [ ! -d "$PROJECT_ROOT/.git" ]; then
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

# Create hooks target if it doesn't exist
mkdir -p "$HOOKS_TARGET"

# Install pre-commit hook
if [ -f "$HOOKS_SOURCE/pre-commit" ]; then
    cp "$HOOKS_SOURCE/pre-commit" "$HOOKS_TARGET/pre-commit"
    chmod +x "$HOOKS_TARGET/pre-commit"
    echo -e "${GREEN}✓${NC} Installed pre-commit hook"
else
    echo -e "${YELLOW}⚠${NC} pre-commit hook not found, skipping"
fi

# Install commit-msg hook
if [ -f "$HOOKS_SOURCE/commit-msg" ]; then
    cp "$HOOKS_SOURCE/commit-msg" "$HOOKS_TARGET/commit-msg"
    chmod +x "$HOOKS_TARGET/commit-msg"
    echo -e "${GREEN}✓${NC} Installed commit-msg hook"
else
    echo -e "${YELLOW}⚠${NC} commit-msg hook not found, skipping"
fi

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
