# DECA as GitHub-Native Enforcement (Blueprint)

DECA enforcement is now centralized in **one active PR/push workflow**:

- `.github/workflows/deca-enforcement.yml`

Legacy workflows are retained as **manual-only** forensic reruns:

- `.github/workflows/deca-verify.yml` (`workflow_dispatch` only)
- `.github/workflows/security-audit.yml` (`workflow_dispatch` only)

## Active enforcement model

The active workflow reads DECA policy from `.github/deca-ci-steps.json`.

- `required` = hard merge gates
- `advisory` = signal checks (non-blocking)

### Required checks (current)

1. Reconcile (strict)
2. Evidence Ledger (merge mode)
3. Verify (CI)
4. Security audit (high risk)

### Advisory checks (current)

1. Codebase X-Ray (full analysis)
2. Workflow discovery
3. Database impact report

## Branch protection setup

In GitHub branch protection, require checks named:

- `DECA Required / Reconcile (strict)`
- `DECA Required / Evidence Ledger (merge mode)`
- `DECA Required / Verify (CI)`
- `DECA Required / Security audit (high risk)`

Do **not** require advisory checks unless intentionally promoting them.

## Why this resolves merge-block confusion

- One authoritative enforcement pipeline for PRs.
- Legacy DECA workflows no longer auto-trigger on PR/push.
- X-ray/impact checks remain visible without immediately blocking merge.

## How to evolve

- Promote advisory checks to required as signal quality improves.
- Add branch-specific policy by generating a different matrix per branch.
- Add artifact retention for audit/analyze/impact reports if long-term forensics are needed.
