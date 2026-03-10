## DECA User Guide (Start Here)

DECA (Double-Entry Coding Architecture) is a system that helps you trust changes made by humans and AI agents by enforcing a repeatable process and producing evidence you can verify.

This guide is written for **non-technical users** who want to ship software with confidence.

### What DECA Does (in plain English)

- **Stops “AI slop” and drift**: no more skipping steps, missing tests, or undocumented “quick fixes.”
- **Forces a workflow**: DECA makes the required steps non-skippable at merge/deploy, and mirrors those checks locally for fast feedback.
- **Produces proof**: for each work item, DECA keeps a machine-checkable record of what ran and where the evidence is.
- **Verifies deterministically**: DECA’s core checks do not rely on AI “opinions.” They check files, manifests, structure, and integrity.

### What DECA is NOT

- DECA is **not** a code generator. (AI agents can generate code; DECA verifies the process around it.)
- DECA is **not** a “taste” tool. It doesn’t judge if code is “beautiful.” It checks if required steps ran and artifacts exist.
- DECA is **not** a hosted choke point. It is designed to be local-first, with lifetime licensing options.

---

## Quick Start (Non-Technical Flow)

### Your first 5 minutes

1. **Open the project folder** (the repo you want to work on).
2. **Start a DECA session** (time-based work period).
3. **Create a work item** (a feature or a minor fix) so DECA can track evidence.
4. **Do the work** (with an agent if you want).
5. **DECA will block merge/deploy until all required evidence exists.**

### The basic daily loop

- **Start** → **Create Work Item** → **Work + Evidence** → **Validate gates** → **Deploy** → **Document**

---

## The Big Idea: “Double-Entry” for Code

In accounting, you don’t “trust” a number—you reconcile it.

DECA applies that mindset to coding:

- **Claims / declarations** (manifests, rules, recorded steps) must match…
- **Reality** (the actual codebase, imports, files, reports, logs).

If they don’t match, DECA fails the check and tells you what to fix.

---

## Key Definitions (You’ll See These Everywhere)

### Session

A **time-based work period**. You “start a session,” work, then “end a session.”

- Sessions can contain multiple work items.
- Sessions help with continuity and traceability.

### Work Item

A **single unit of work** inside a session (example: “Add login rate-limiting” or “Fix alignment on invoice totals”).

DECA tracks work items because that’s how you prove “this change followed the workflow.”

### PRD (Product Requirements Document)

The PRD is a short, structured document describing what you’re building and how you’ll test it.

DECA enforces PRDs for **non-trivial** work (features/upgrades/high-risk changes). Minor fixes can skip the PRD **only when DECA classifies them as minor**.

### Evidence Ledger

The **Evidence Ledger** is DECA’s machine-checkable record of:

- which workflow steps are required,
- which steps were completed,
- and where the proof lives (files, reports, logs).

If a required step has no proof, DECA blocks merge/deploy.

### Artifact

An **artifact** is a file that proves a step happened.

Examples:

- a PRD markdown file
- a test report
- a deploy log
- a review report
- a written user-led test checklist

### Gate vs Warning

- **Gate**: blocks merge/deploy (and usually blocks local commits via hooks).
- **Warning**: allowed, but requires justification in documentation (so future-you understands why).

---

## How DECA Enforces “Non-Skippable”

DECA uses two layers:

### Hard Gates (CI / Deploy)

These are the “real locks.” You cannot merge or deploy unless:

- deterministic DECA checks pass, and
- required evidence exists and validates.

### Local Mirrors (Git Hooks)

Hooks run the same gate logic locally so you get fast feedback before wasting time on a failed PR.

---

## The DECA Workflow (15 Steps, Explained Simply)

This is the workflow DECA enforces. Some steps loop until acceptance criteria are proven.

### Step 1 — PRD (when required)

DECA requires an agent-authored PRD with at least:

- feature description
- error handling
- edge cases
- automated testing plan
- user-led testing plan

### Step 2 — Taskmaster parse + expand

DECA uses Taskmaster to:

- parse the PRD into tasks,
- analyze complexity,
- expand high-complexity tasks into subtasks.

### Step 3 — Run DECA in order

DECA enforces that the system was used, not bypassed.

### Step 4 — Code simplifier (suggest-only)

DECA requires a code simplification pass that:

- does **not** change behavior,
- produces suggestions,
- records a summary into documentation evidence.

### Step 5 — Refactor policy (manageable codebase)

DECA warns on:

- large files,
- large functions,
- too many imports,
- deep nesting.

Warnings require justification (so you don’t “over-refactor” unnecessarily).

### Step 6 — AI review loop (+ Sentry)

DECA runs reviewers and requires:

- findings triaged into tasks (Linear),
- fixes applied,
- reviewers rerun until clean (or explicitly deferred with reason).

### Step 7 — ESLint

Must pass.

### Step 8 — Playwright

Must pass (where applicable).

### Step 9 — Automated tests + touched coverage

DECA requires 100% coverage for:

- touched files, and
- intended functionality.

If tests fail, DECA requires auto-debug artifacts (retries/traces/logs) plus documentation.

### Step 10 — User-led tests

AI writes step-by-step tests.

You (the user) follow them and confirm results.

### Step 11 — Reverse-debug

Input: **how it should behave** (not “it’s broken”).

Output: a narrative + traced workflow that proves behavior.

### Step 12 — Confirm

User confirmation is required to close the loop.

### Step 13 — DECA reconcile (strict)

Deterministic verification: “books balance.”

### Step 14 — Deploy (CI-only)

DECA deploys to production and verifies basic health checks.

### Step 15 — Document

DECA requires a DEV_LOG entry summarizing:

- what changed,
- what evidence exists,
- what was hard,
- what was deferred and why.


## Step-by-Step: Use DECA on a Brand-New Repository

Use this when you are setting up DECA in a repository for the first time.

### 1) Prepare your repository

- Create your repo and make sure it builds/runs normally before adding DECA.
- Ensure Git is initialized and you can make commits.

### 2) Install DECA tooling

From the repo root, install dependencies and initialize DECA:

```bash
npm install
npx deca init
```

What this does:

- creates DECA metadata folders/files,
- prepares baseline artifacts,
- enables deterministic checks in this repository.

### 3) Install local enforcement hooks

Set up local mirrors of CI gates so you catch issues before opening a PR:

```bash
bash scripts/install-hooks.sh
```

### 4) Create your first DECA session

Start a session so all work is tied to a tracked timeline:

```bash
npx deca session start
```

### 5) Create your first work item

Create a work item (feature/fix) before coding so evidence can be attached correctly:

```bash
npx deca task create
```

### 6) Decide if a PRD is required

- For non-trivial work, create the PRD first.
- For minor fixes, follow your policy for minor classification.

If needed:

```bash
npx deca task prd
```

### 7) Implement the change

Do your work normally (human + AI is fine), while keeping evidence-producing steps in order:

- linting and tests,
- AI review loop,
- user-led testing notes,
- documentation updates.

### 8) Reconcile before commit/PR

Run strict reconciliation to verify declarations and codebase reality are consistent:

```bash
npx deca reconcile --strict
```

### 9) Validate merge gate locally

Run the same class of checks CI will enforce:

```bash
npx deca ledger validate --gate merge
```

### 10) Open PR and pass CI

Push your branch and open a PR. CI should confirm:

- reconcile checks pass,
- ledger gate passes,
- required artifacts exist.

### 11) Confirm user-led acceptance

Before marking done, complete user-led validation and capture proof in artifacts/DEV_LOG.

### 12) End session and document

Close the session and ensure a clear DEV_LOG entry exists for traceability:

```bash
npx deca session end
```

If these 12 steps pass, your new repo is operating in DECA mode with non-skippable evidence gates.

---

---

## Where DECA Stores Evidence (What to Look For)

These paths may vary slightly by project, but the concepts stay the same.

### Evidence ledger

- `.deca/ledger/items/<workItemId>/ledger.json`

### Session context

- `.deca/session/current.json`

### Manifests (declared boundaries/dependencies)

- `CONTEXT.yaml` (colocated by directory/module)

### Baseline (integrity snapshot)

- `DECA_BASELINE.json`

---

## “Done” Means This (DECA Definition)

Work is only “done” when:

- the evidence ledger validates for the required gate (merge/deploy),
- CI gates are green,
- and the user explicitly confirms acceptance criteria.

If Linear is connected: **Linear is the source of truth for Done**, and DECA expects tasks to be synced/closed there.

---

## Troubleshooting (Common Non-Technical Issues)

### “DECA won’t let me commit”

Most common causes:

- you didn’t select/create a work item,
- reconcile failed,
- ledger validation failed.

Fix:

- create/select a work item,
- run the suggested command,
- attach or generate the missing evidence file.

### “My PR won’t merge”

CI is the hard gate. It typically means:

- reconcile strict failed, or
- ledger merge-gate failed.

Fix:

- follow CI logs,
- produce missing artifacts,
- re-run checks until clean.

### “DECA says I need a PRD, but this is ‘small’”

DECA classifies by risk/complexity. If it’s truly minor, you can:

- defer with a reason, or
- reclassify the work item as minor fix (if allowed by policy).

---

## Glossary (Quick Reference)

- **Session**: time-based work period (start → end)
- **Work Item**: unit of work inside a session (feature or minor fix)
- **PRD**: structured spec required for non-trivial changes
- **Ledger**: machine-checkable record of steps + artifacts
- **Artifact**: evidence file proving a step happened
- **Gate**: blocks merge/deploy
- **Warning**: allowed with justification
- **Reconcile**: deterministic “books balance” check
- **Verify**: deterministic policy checks
- **CI**: merge/deploy enforcement
- **Hook**: local mirror of CI gate checks

---

## Next Reading

- `docs/DECA_ADOPTION_SOP.md` — adoption playbook
- `docs/SCENARIOS_OLD_DECA_UPGRADE.md` — step-by-step upgrade scenarios (existing project on old DECA)
- `docs/ARCHITECTURE.md` — technical architecture (for advanced users)
- `docs/TOOL_STACK.md` — toolchain
- `docs/AI_INTEGRATION.md` — how AI fits without breaking determinism
