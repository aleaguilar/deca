# DECA as GitHub-Native Enforcement (18-Step Mapping)

DECA enforcement is centralized in one active workflow:

- `.github/workflows/deca-enforcement.yml`

This workflow reads policy from `.github/deca-ci-steps.json` and enforces all 18 workflow steps using a hybrid model:

- **automated_required**: hard CI merge gate
- **automated_advisory**: non-blocking CI signal
- **manual_required**: hard gate via PR-body checklist attestation tokens

## 18-step process map (documented + enforced)

| Step | Process | Enforcement |
|---|---|---|
| 1 | PRD created (when required) | manual_required (`deca:step-01-prd`) |
| 2 | Taskmaster parse + expand | manual_required (`deca:step-02-taskmaster`) |
| 3 | Run DECA in order | manual_required (`deca:step-03-order`) |
| 4 | Code simplifier pass | manual_required (`deca:step-04-simplifier`) |
| 5 | Refactor policy review | manual_required (`deca:step-05-refactor`) |
| 6 | AI review loop + triage | manual_required (`deca:step-06-ai-review`) |
| 7 | ESLint | automated_required |
| 8 | Playwright / E2E where applicable | automated_required |
| 9 | Automated tests + touched coverage | automated_required |
| 10 | User-led tests executed | manual_required (`deca:step-10-user-tests`) |
| 11 | Reverse-debug narrative | manual_required (`deca:step-11-reverse-debug`) |
| 12 | User confirmation | manual_required (`deca:step-12-confirm`) |
| 13 | DECA reconcile (strict) | automated_required |
| 14 | Evidence Ledger (merge mode) | automated_required |
| 15 | Security audit (high risk) | automated_required |
| 16 | Codebase X-Ray (full analysis) | automated_advisory |
| 17 | Deploy + health verification | manual_required (`deca:step-17-deploy`) |
| 18 | DEV_LOG documentation completed | manual_required (`deca:step-18-devlog`) |

## Required branch-protection checks

Require these checks in GitHub branch protection:

- `DECA Required / Step 7 / ESLint`
- `DECA Required / Step 8 / Playwright / E2E where applicable`
- `DECA Required / Step 9 / Automated tests + touched coverage`
- `DECA Required / Step 13 / DECA reconcile (strict)`
- `DECA Required / Step 14 / Evidence Ledger (merge mode)`
- `DECA Required / Step 15 / Security audit (high risk)`
- `DECA Manual Attestations (required)`

Optional (non-blocking) signal:

- `DECA Advisory / Step 16 / Codebase X-Ray (full analysis)`

## PR checklist format for manual steps

For PRs, include attestation tokens in the body as checked boxes:

```md
- [x] deca:step-01-prd
- [x] deca:step-02-taskmaster
- [x] deca:step-03-order
- [x] deca:step-04-simplifier
- [x] deca:step-05-refactor
- [x] deca:step-06-ai-review
- [x] deca:step-10-user-tests
- [x] deca:step-11-reverse-debug
- [x] deca:step-12-confirm
- [x] deca:step-17-deploy
- [x] deca:step-18-devlog
```

If any required token is missing, `DECA Manual Attestations (required)` fails.
