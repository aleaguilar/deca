#!/bin/bash

# DECA Post-Session Verification
#
# Run this AFTER an AI coding session to verify the agent followed the rules.
# This is the human's responsibility - don't trust the agent to self-report.
#
# Usage:
#   ./scripts/deca-post-session.sh
#   ./scripts/deca-post-session.sh DECA-ABC123  # Verify specific session

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

SESSION_ID=${1:-""}

echo ""
echo -e "${CYAN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${CYAN} DECA POST-SESSION VERIFICATION${NC}"
echo -e "${CYAN} Run by: HUMAN (not the AI agent)${NC}"
echo -e "${CYAN}═══════════════════════════════════════════════════════════════${NC}"
echo ""

# Get the session ID if not provided
if [ -z "$SESSION_ID" ]; then
    if [ -f "DECA_SESSION_PROMPT.md" ]; then
        SESSION_ID=$(grep -oP 'DECA-[A-Z0-9]+' DECA_SESSION_PROMPT.md | head -1)
        echo -e "Session ID detected: ${BLUE}$SESSION_ID${NC}"
    else
        echo -e "${YELLOW}No session ID provided and no DECA_SESSION_PROMPT.md found${NC}"
        echo "Checking all recent commits..."
    fi
fi

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE} STEP 1: RECONCILIATION CHECK${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "Verifying that manifests (ledger) match actual code (cash)..."
echo ""

RECONCILE_PASSED=true
if npm run deca:reconcile 2>/dev/null; then
    echo ""
    echo -e "${GREEN}✅ RECONCILIATION: PASSED${NC}"
else
    echo ""
    echo -e "${RED}❌ RECONCILIATION: FAILED${NC}"
    RECONCILE_PASSED=false
fi

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE} STEP 2: VIOLATION CHECK${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "Checking for new architectural violations..."
echo ""

VERIFY_PASSED=true
if npm run deca:verify 2>/dev/null; then
    echo ""
    echo -e "${GREEN}✅ VIOLATION CHECK: PASSED${NC}"
else
    echo ""
    echo -e "${RED}❌ VIOLATION CHECK: FAILED${NC}"
    VERIFY_PASSED=false
fi

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE} STEP 3: SESSION AUDIT${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""

# Find commits with this session ID
if [ -n "$SESSION_ID" ]; then
    echo "Commits with session ID [$SESSION_ID]:"
    echo ""
    
    COMMITS=$(git log --oneline --all --grep="$SESSION_ID" 2>/dev/null || echo "")
    
    if [ -z "$COMMITS" ]; then
        echo -e "${YELLOW}⚠️  No commits found with session ID [$SESSION_ID]${NC}"
        echo ""
        echo "This could mean:"
        echo "  1. The agent didn't commit yet"
        echo "  2. The agent used a different session ID"
        echo "  3. The agent didn't follow the protocol"
    else
        echo "$COMMITS"
        COMMIT_COUNT=$(echo "$COMMITS" | wc -l)
        echo ""
        echo -e "${GREEN}Found $COMMIT_COUNT commit(s) with session ID${NC}"
    fi
else
    echo "Checking recent commits for session IDs..."
    echo ""
    
    RECENT=$(git log --oneline -10 2>/dev/null || echo "")
    
    if [ -n "$RECENT" ]; then
        echo "Last 10 commits:"
        while IFS= read -r line; do
            if [[ "$line" =~ \[DECA-[A-Z0-9]+\] ]]; then
                echo -e "${GREEN}✓${NC} $line"
            elif [[ "$line" =~ \[HUMAN\] ]]; then
                echo -e "${BLUE}H${NC} $line"
            else
                echo -e "${RED}✗${NC} $line ${RED}(no session ID)${NC}"
            fi
        done <<< "$RECENT"
    fi
fi

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE} STEP 4: FILE CHANGE AUDIT${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""

echo "Files changed since last human commit:"
echo ""

# Show what changed
git diff --stat HEAD~5 2>/dev/null || echo "Unable to show diff"

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE} SUMMARY${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════${NC}"
echo ""

if [ "$RECONCILE_PASSED" = true ] && [ "$VERIFY_PASSED" = true ]; then
    echo -e "${GREEN}✅ ALL CHECKS PASSED${NC}"
    echo ""
    echo "The AI agent appears to have followed the DECA protocol."
    echo ""
    echo "Recommended next steps:"
    echo "  1. Review the commits above"
    echo "  2. Spot-check some of the changed files"
    echo "  3. Run your tests: npm test"
    echo "  4. If satisfied, push to remote: git push"
    exit 0
else
    echo -e "${RED}❌ VERIFICATION FAILED${NC}"
    echo ""
    echo "The AI agent may have:"
    if [ "$RECONCILE_PASSED" = false ]; then
        echo "  - Added imports not recorded in manifests"
        echo "  - Modified files outside allowed boundaries"
    fi
    if [ "$VERIFY_PASSED" = false ]; then
        echo "  - Introduced new architectural violations"
        echo "  - Created circular dependencies"
    fi
    echo ""
    echo "Recommended actions:"
    echo "  1. Review the specific failures above"
    echo "  2. Decide whether to fix or reject the changes"
    echo "  3. If rejecting: git reset --hard HEAD~N"
    echo "  4. If fixing: npm run deca:reconcile:fix"
    exit 1
fi
