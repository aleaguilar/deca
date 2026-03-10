# DECA as GitHub-Native Enforcement (Blueprint)

DECA enforcement is now centralized in **one active PR/push workflow**:

- `.github/workflows/deca-enforcement.yml`

Legacy workflows are retained as **manual-only** forensic reruns:

- `.github/workflows/deca-verify.yml` (`workflow_dispatch` only)
- `.github/workflows/security-audit.yml` (`workflow_dispatch` only)

## Active enforcement model

The active workflow reads DECA policy from `.github/deca-ci-steps.json`.

- `steps` = full CI mapping (Step 1 through Step 18 + platform gates)
- `tier: required` = hard merge gate
- `tier: advisory` = non-blocking evidence/signal check

### 18-step CI mapping

The matrix explicitly maps every DECA workflow step:

1. PRD (when required)
2. Taskmaster parse + expand
3. DECA command sequence
4. Code simplifier (suggest-only)
5. Refactor hints + justification
6. DIP verification (no facade bypass)
7. AI review loop (Cursor/CodeRabbit/Sourcery/Sentry)
8. ESLint
9. Playwright
10. Automated tests + touched coverage
11. User-led tests (AI-authored, user-confirmed)
12. Reverse-debug
13. User confirmation
14. DECA reconcile (strict)
15. Learn — extract + apply lessons
16. Deploy (CI-only)
17. DEV_LOG entry
18. User acceptance tests (post-deploy)

Additional CI gates remain mapped as required:

- Evidence Ledger (merge mode)
- Verify (CI)
- Security audit (high risk)

## Branch protection setup

In GitHub branch protection, require checks that start with:

- `DECA Required /`

This captures required items while allowing advisory workflow-signal checks to stay non-blocking.

## Why this resolves merge-block confusion

- One authoritative enforcement pipeline for PRs.
- Every DECA workflow step is represented in CI status checks.
- Required vs advisory behavior is explicit at the matrix row level.
- Legacy DECA workflows no longer auto-trigger on PR/push.

## How to evolve

- Promote advisory step mappings to required as signal quality improves.
- Add branch-specific policy by generating a different matrix per branch.
- Replace advisory `echo` mappings with concrete deterministic verifiers as step-specific hooks are added.
