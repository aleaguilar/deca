# PRD: DECA Workflow Compliance Hooks

Status: Draft
Owner: DECA Core
Date: 2026-01-20

## 1) Background

DECA defines a 15-step workflow in `docs/USER_GUIDE.md` that ensures quality,
traceability, and user confirmation. Today, most enforcement focuses on
architecture compliance (manifests, dependency claims, integrity), while the
workflow steps rely on documentation and habit. This PRD adds **workflow
compliance hooks** that guide users and verify evidence for each step.

## 2) Problem Statement

Teams can pass architecture checks while skipping workflow steps like tests,
review loops, user confirmation, or documentation. The system lacks step-level
hooks that:
- trigger at the right time,
- detect missing evidence,
- guide users to complete the workflow.

## 3) Goals

- Provide a **hook per workflow step** to guide and validate compliance.
- Separate **workflow compliance** from **architecture compliance** logic.
- Standardize evidence requirements and allow N/A with explicit reasons.
- Make hooks runnable locally and/or in CI.

## 4) Non-Goals

- Replacing manifest, dependency, or integrity checks.
- Auto-modifying code or auto-fixing workflow steps.
- Project-specific business rules beyond the 15 steps.

## 5) Users and Use Cases

Primary users:
- Engineers following the DECA workflow
- CI pipelines enforcing merge readiness
- Leads auditing compliance and evidence

Use cases:
- "Am I done?" checks all workflow steps and evidence.
- Missing steps produce actionable guidance, not silent passes.
- CI blocks merge/deploy if required workflow steps are incomplete.

## 6) Functional Requirements

### 6.1 Hook Definition Schema

Each hook must define:
- `id`
- `step`
- `trigger` (local | ci | both)
- `evidence` (required artifacts or checks)
- `guidance` (actions, commands, or files)
- `severity` (info | warn | error)
- `canWaive` (true | false)
- `waiverReasonRequired` (true | false)

### 6.2 Evidence Handling

- Evidence is recorded in the workflow ledger.
- Hooks must report missing evidence and next steps.
- If a step is "not applicable," a waiver reason is required where allowed.

### 6.3 Triggers

- Local: pre-commit, pre-push, `deca end`, or explicit hook run.
- CI: pull request checks, merge gates, deploy pipelines.
- Hooks must declare where they run to avoid duplicate failures.

### 6.4 Output

Hook results must include:
- step number and name,
- status (pass | missing | waived),
- evidence references (paths or ledger IDs),
- guidance if missing.

## 7) Hook Instances (15 Steps)

### Step 1 — PRD (when required)
Hook: `workflow.prd-required`  
Trigger: local, ci  
Evidence: PRD exists with required sections  
Guidance: Create PRD with feature, error handling, edge cases, test plan, user-led plan  
Severity: error  
Can waive: yes (waiver required when change is trivial)

### Step 2 — Taskmaster parse + expand
Hook: `workflow.taskmaster-sync`  
Trigger: local, ci  
Evidence: tasks parsed from PRD and expanded for high complexity  
Guidance: Run Taskmaster parse + expand and record result  
Severity: error  
Can waive: yes (waiver required for non-feature changes)

### Step 3 — Run DECA in order
Hook: `workflow.session-order`  
Trigger: local  
Evidence: active session and ordered steps in ledger  
Guidance: Run `deca start` or `deca recipe morning`  
Severity: warn  
Can waive: yes (waiver required)

### Step 4 — Code simplifier (suggest-only)
Hook: `workflow.simplifier-evidence`  
Trigger: local, ci  
Evidence: simplifier summary artifact recorded  
Guidance: Run simplifier and record suggestions summary  
Severity: warn  
Can waive: yes (waiver required)

### Step 5 — Refactor policy (manageable codebase)
Hook: `workflow.refactor-justification`  
Trigger: local, ci  
Evidence: refactor warnings resolved or justified  
Guidance: Refactor or add justification for warnings  
Severity: warn  
Can waive: yes (waiver required)

### Step 6 — AI review loop (+ Sentry)
Hook: `workflow.ai-review`  
Trigger: ci  
Evidence: review artifacts, triaged findings, rerun status  
Guidance: Run reviewers, triage, rerun until clean or defer with reason  
Severity: error  
Can waive: yes (waiver required)

### Step 7 — ESLint
Hook: `workflow.eslint`  
Trigger: local, ci  
Evidence: lint pass report  
Guidance: Fix lint errors  
Severity: error  
Can waive: no

### Step 8 — Playwright
Hook: `workflow.playwright`  
Trigger: ci  
Evidence: Playwright results (or N/A with reason)  
Guidance: Run E2E suite or record N/A with reason  
Severity: error  
Can waive: yes (waiver required when UI not touched)

### Step 9 — Automated tests + touched coverage
Hook: `workflow.tests-coverage`  
Trigger: ci  
Evidence: test report and 100% coverage for touched files  
Guidance: Add tests or increase coverage  
Severity: error  
Can waive: no

### Step 10 — User-led tests
Hook: `workflow.user-tests`  
Trigger: ci (pre-merge)  
Evidence: user test script + user-confirmed results  
Guidance: Write step-by-step tests and record results  
Severity: error  
Can waive: yes (waiver required for infra-only changes)

### Step 11 — Reverse-debug
Hook: `workflow.reverse-debug`  
Trigger: ci (bugfix/incident labeled)  
Evidence: reverse-debug narrative + trace  
Guidance: Document expected behavior narrative with trace  
Severity: warn  
Can waive: yes (waiver required if not a bugfix)

### Step 12 — Confirm
Hook: `workflow.user-confirm`  
Trigger: ci (pre-merge)  
Evidence: explicit user confirmation  
Guidance: Obtain user confirmation of acceptance criteria  
Severity: error  
Can waive: no

### Step 13 — DECA reconcile (strict)
Hook: `workflow.reconcile-strict`  
Trigger: local, ci  
Evidence: `deca reconcile --strict` pass  
Guidance: Fix mismatches and rerun strict reconcile  
Severity: error  
Can waive: no

### Step 14 — Deploy (CI-only)
Hook: `workflow.deploy-ci`  
Trigger: ci (deploy stage)  
Evidence: deploy + health check success  
Guidance: Deploy only in CI; verify health checks  
Severity: error  
Can waive: no

### Step 15 — Document
Hook: `workflow.devlog`  
Trigger: local, ci  
Evidence: DEV_LOG entry with summary, evidence, difficulty, deferrals  
Guidance: Add DEV_LOG entry  
Severity: error  
Can waive: no

## 8) Evidence Locations

Canonical locations (project-specific paths may vary):
- Evidence ledger: `.deca/ledger/items/<workItemId>/ledger.json`
- Session context: `.deca/session/current.json`
- DEV_LOG: `DEV_LOG.yaml` (or per-module DEV_LOG files)

## 9) Success Metrics

- 90% of merges include complete workflow evidence.
- 50% reduction in missing-step rework.
- Clear separation between workflow compliance and architecture compliance.

## 10) Risks and Mitigations

- Hooks feel too strict.  
  Mitigation: allow N/A with reason for specific steps.
- Evidence collection is inconsistent.  
  Mitigation: standardize evidence schema and required fields.

## 11) Open Questions

- Which steps can be waived, and by whom?
- What is the minimal evidence for each step?
- Should local hooks be advisory while CI hooks are blocking?

## 12) Milestones

1. Finalize hook schema and evidence requirements  
2. Implement hook runner (local + CI)  
3. Add 15 hook instances  
4. Document workflow compliance behavior
