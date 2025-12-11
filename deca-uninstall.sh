#!/bin/bash
# DECA Uninstaller - Bash wrapper
# 
# Usage:
#   ./deca-uninstall.sh           # Interactive mode
#   ./deca-uninstall.sh --force   # No confirmation
#   ./deca-uninstall.sh --dry-run # Preview only
#
# This wraps deca-uninstall.ts for convenience

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ -f "$SCRIPT_DIR/deca-uninstall.ts" ]; then
    npx ts-node "$SCRIPT_DIR/deca-uninstall.ts" "$@"
elif [ -f "scripts/deca-uninstall.ts" ]; then
    npx ts-node scripts/deca-uninstall.ts "$@"
elif [ -f "deca-uninstall.ts" ]; then
    npx ts-node deca-uninstall.ts "$@"
else
    echo "Error: deca-uninstall.ts not found"
    echo "Place it in: ./scripts/deca-uninstall.ts or project root"
    exit 1
fi
