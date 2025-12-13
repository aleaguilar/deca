# DECA Final Recommendation (Code-Grounded)

- **Model**: GPT-5.2
- **Timestamp**: 2025-12-12T00:00:00Z
- **Repo/worktree**: `accounting-based-coding/fpf`

## What DECA is (based on code)

DECA is a **deterministic counter-balance** to an AI agent: it records “truth” (baseline + session snapshots), enforces “ledger vs reality” reconciliation, and flags drift via reproducible checks.

- **Baseline truth**: `DECA_BASELINE.json` (hashes + coverage + counts)
- **Session truth**: `.deca_session.json` (hash snapshot at session start)
- **Audit trail**: `.deca_audit.json` (what changed during session)
- **Ledger vs reality**: reconcile code imports/files/routes against manifests
- **Boundary enforcement**: verify changed files remain within manifest permissions (via git diff)

## What DECA is NOT

DECA does **not** make the AI model “reliable”. It only increases trustworthiness when **enforced by automation** (pre-commit/CI) and **governed by policy** (baseline & manifest approvals).

## Recommendation: How to run DECA so it actually constrains AI

### 1) Make DECA non-optional (CI gate)

- **Require** both:
  - `deca:reconcile` (ledger vs reality)
  - `verify-deca-compliance` (no NEW violations vs baseline)
- **Fail builds** on NEW violations; allow existing issues only if baselined.

### 2) Treat baseline changes as privileged

Baseline updates redefine “truth”. Enforce:

- **Human approval required** for:
  - changes to `DECA_BASELINE.json`
  - changes to any `CONTEXT.yaml`
- **Separate PR category**: “Baseline/Manifest update” with explicit rationale.

### 3) Disable “auto-fix” for agents by default

If an AI can run `--fix` or auto-regenerate manifests, it can launder drift into the ledger.

- **Policy**: agents may propose a manifest change, but must not auto-apply it without approval.
- **CI**: run reconcile in **audit/read-only** mode by default.

### 4) Narrow permission scopes in manifests

`verify-ai-work` enforces boundaries from manifest patterns. Over-broad patterns reduce safety.

- **Prefer** small `allowed_to_modify` scopes per feature/module.
- **Explicitly forbid** sensitive areas (build scripts, CI configs, security-critical files) unless needed.

### 5) Acknowledge surface-area limits (and compensate)

DECA primarily detects drift that shows up in:
- import graphs
- module/file inventories
- dependency/architecture rules

It can miss behavior-only changes that don’t alter imports or don’t violate architecture rules.

- **Compensate** with:
  - tests (unit/integration)
  - type-check (ensure `npm run build` is green in the target repo)
  - runtime smoke tests where applicable

## How an AI can make DECA fail (threat model)

### Operational bypass
- **Not running** DECA checks (no enforcement, no safety).
- Running outside git or without diffs, weakening “changed files” detection.

### Ledger manipulation
- Updating `CONTEXT.yaml` + regenerating `DECA_BASELINE.json` to make drift “truth”.
- Broadening permissions so out-of-scope edits become “allowed”.

### Check evasion
- Making harmful changes that don’t affect imports/architecture (logic-only drift).
- Using patterns not captured by the repo’s import parsing (especially in regex-based flows).

## Current repo notes (this worktree)

- `deca-extension` implements the multi-file/feature-scoped manifest model and has a passing Jest suite.
- Root tooling (`src/`, `scripts/`) currently does not compile cleanly in this workspace; treat it as separate from extension validity.
- The referenced technical report file (`deca-technical-report-v030 (1).md`) was not present in the workspace at the time of analysis.

## Bottom line

DECA helps prevent hallucinations/drift **only when it is enforced as a deterministic guardrail**: baseline + session snapshots + reconcile/verify gates + strict governance on manifest/baseline edits. The AI is not the source of truth; **the manifests + baseline are**.


