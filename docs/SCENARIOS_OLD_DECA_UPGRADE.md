## Scenarios: Running DECA on an Existing Project with an Older DECA Version

This guide is written for a **non-technical user**. It tells you what to do, what you’ll see, and how to fix common issues.

### What you’re trying to achieve

You want an existing project (already using DECA in some form) to become “trustable” again:

- DECA can read the project
- DECA can regenerate/update its baseline/manifests
- DECA can reconcile in strict mode
- DECA can enforce gates (CI + local hooks)

---

## Scenario 0 — “Before you touch anything”

### Step 0.1 — Make sure you’re in the right folder

- You should be at your project root (where `package.json` and/or `.git` is).

### Step 0.2 — Don’t panic about failures

When you upgrade, it is normal to see failures like:

- “baseline tampered”
- “manifest tampered”
- “uncovered file”
- “undeclared import/export”

These are not “you broke the app.” They usually mean “DECA’s bookkeeping is out of date.”

---

## Scenario 1 — You have an old DECA installed, you want to upgrade safely

### Step 1.1 — Check DECA status

Run:

- `deca status`

What you’ll see (typical):

- whether DECA thinks it’s installed
- whether a baseline exists
- whether a session is active

If you see “DECA not installed,” skip to **Scenario 2**.

### Step 1.2 — Update DECA to the latest

Run:

- `deca update`

What to expect:

- DECA may install a newer CLI version.
- You may be prompted to confirm in some environments.

If your environment doesn’t support `deca update`, you can reinstall the CLI via your normal package workflow (your team can standardize this later).

### Step 1.3 — Regenerate baseline + manifests

Run:

- `deca install`

What this does:

- regenerates `DECA_BASELINE.json`
- regenerates `CONTEXT.yaml` manifests
- refreshes analysis outputs DECA uses for verification

### Step 1.4 — Verify reconciliation (strict)

Run:

- `deca reconcile --strict`

Expected result:

- **PASS** means DECA’s “books balance.”
- **FAIL** means DECA found mismatches (the most common upgrade situation).

If it fails, go to **Scenario 3** (Fixing common failures).

---

## Scenario 2 — Project has DECA files, but DECA isn’t installed (or is half-installed)

### Step 2.1 — Initialize DECA (if needed)

Run:

- `deca init`

What to expect:

- DECA may generate baseline/manifests and optionally CI/hook files depending on your config and flags.

If you already have DECA files and you just want to “refresh,” you can run:

- `deca install`

Then proceed to:

- `deca reconcile --strict`

---

## Scenario 3 — “Reconcile strict failed”: the common upgrade failures and fixes

This section is intentionally copy/paste friendly: match the error you see, do the fix, rerun reconcile.

### 3.A — Baseline tampered / integrity failure

What it means:

- DECA detects that `DECA_BASELINE.json` does not match what it expects.
- This often happens after upgrades or manual edits.

Fix:

1. Run `deca install`
2. Run `deca reconcile --strict`

If it still fails:

- Check if you’re running DECA in the correct project root (wrong folder is a common cause).

### 3.B — Manifest tampered (CONTEXT.yaml modified)

What it means:

- `CONTEXT.yaml` changed outside DECA’s normal flow, or DECA is comparing against an older snapshot.

Fix:

1. Run `deca install` (this regenerates manifests)
2. Run `deca reconcile --strict`

### 3.C — Undeclared imports

What it means:

- Code imports something that the manifest doesn’t list.
- In old DECA versions, manifests were often incomplete.

Fix:

1. Run `deca install`
2. Run `deca reconcile --strict`

If it persists, it may be:

- a custom folder excluded from scanning
- an unusual build layout

Fix (advanced, but safe):

- Add/adjust `sourceRoots` in `deca.config.json` (then rerun `deca install`).

### 3.D — Undeclared exports / export mismatch

What it means:

- A file exports something not recorded in the manifest, or the manifest thinks it exports something that doesn’t exist.

Fix:

1. Run `deca install`
2. Run `deca reconcile --strict`

If it persists, it may be:

- legacy manifests that were hand-written
- a build artifact being scanned incorrectly

Fix:

- Ensure `dist/`, `build/`, `.next/` are excluded (DECA normally excludes these).
- Ensure you’re scanning source directories, not compiled output.

### 3.E — “Uncovered file” (no manifest coverage)

What it means:

- DECA sees a source file that isn’t covered by any `CONTEXT.yaml`.

Fix:

1. Run `deca install`
2. Run `deca reconcile --strict`

If it persists:

- The file may be outside DECA’s configured source roots. Update `deca.config.json` then re-run install.

### 3.F — Missing analysis tools

What it means:

- DECA uses analysis tools (dependency graphs, unused exports, etc.) for better manifests.
- If those tools aren’t installed, DECA can still run, but may be less accurate.

Fix:

- Run `deca init` again, or install dependencies in the project as your team’s setup expects.

---

## Scenario 4 — Hooks are installed but annoying / blocking / conflicting

### 4.A — “I can’t commit” after upgrade

What it means:

- Local hooks are mirroring CI gates.
- Hooks may require a work item selection and a clean reconcile.

Fix:

1. Run `deca ledger init minor_fix "Upgrade cleanup"` (or select an existing work item)
2. Run `deca reconcile --strict`
3. Try commit again

If your project uses custom hooks and DECA hooks at the same time:

- Decide which hook system is canonical (DECA-managed is recommended for consistent enforcement).

### 4.B — “Commit message rejected”

What it means:

- A hook requires DECA session/work-item bindings in the commit message.

Fix:

1. Start a session: `deca start --direct --description "..."` (or with sandbox)
2. Create/select a work item: `deca ledger init ...` or `deca ledger select ...`
3. Commit again (the hook should append DECA metadata)

---

## Scenario 5 — Your project is “old DECA,” but you want the v0.9 workflow gates

This is the “upgrade to DECA-as-a-system” path.

### Step 5.1 — Refresh DECA bookkeeping

- `deca install`
- `deca reconcile --strict`

### Step 5.2 — Start a session (fail-fast)

- `deca start --description "Upgrading DECA enforcement" --direct`

What to expect:

- If reconcile fails, **start will not proceed** (fail-fast).

### Step 5.3 — Create a work item

- `deca ledger init minor_fix "DECA upgrade enforcement"`

What to expect:

- DECA creates `.deca/ledger/items/<id>/ledger.json`
- DECA selects that work item for you

### Step 5.4 — Begin satisfying gates incrementally

Your ledger will fail until steps are completed. That’s normal.

You can record progress deterministically using:

- `deca ledger step pass <stepId> --note "..."`  

### Step 5.5 — Validate merge-gate

- `deca ledger validate --mode merge`

Expected:

- It fails until required steps are marked passed and evidence exists.

---

## “What should I run if I’m lost?”

Use this minimal rescue sequence:

1. `deca status`
2. `deca install`
3. `deca reconcile --strict`

If you still can’t proceed, the most helpful thing to share is the exact reconcile failure list (copy/paste).

