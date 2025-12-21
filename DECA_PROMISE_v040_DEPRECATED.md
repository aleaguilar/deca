# DECA Statement of Promise (v0.4.0)

> ⚠️ **DEPRECATED**: This document has been superseded by `DECA_PROMISE_v050.md`
> 
> This version is retained for historical reference. Please refer to the new promise document for current and planned capabilities.

---

## Core Problem

AI coding assistants (Cursor, Claude, Copilot) accelerate development but operate without deterministic verification. They:

- Hallucinate about completed work

- Add undeclared dependencies

- Modify files outside their scope

- Build from scratch when a simple refactoring would work

- Build multiple logics without considering single source of truth

- Create regressions

- Claim tasks complete that aren't

- Provide unreliable context about the codebase

**There is no "audit trail" or "source of truth" for AI-assisted changes.**

---

## DECA's Promise

> **"The AI is not the source of truth—the manifests are."**

DECA applies double-entry bookkeeping to code:

- Every import is a **transaction**

- The `CONTEXT.yaml` manifest is the **ledger**

- The actual code is **cash on hand**

- **The ledger must reconcile with cash, or the books don't balance**

- By using the Context files, an agent will know exactly what to work on, and isolate the rest of the codebase, just like a human would do

---

## Promised Capabilities

### P1: Deterministic Import Verification

**Promise:** Every import in code must be declared in a manifest. Undeclared imports are detected with 99%+ accuracy.

**Mechanism:**

- Bidirectional reconciliation: Code → Manifest AND Manifest → Code

- AST-based extraction using TypeScript compiler API

- Detects: static imports, dynamic imports, re-exports, require()

**Verification:** Run `reconcile` on any codebase. Any undeclared import should produce a `undeclared_import` mismatch.

---

### P2: Tamper Detection

**Promise:** If an AI (or human) modifies DECA's "truth files" to legitimize unauthorized changes, this tampering is detected.

**Mechanism:**

- HMAC-SHA256 signature on baseline tied to git state

- Separate `.deca_baseline.sha256` hash file

- Session snapshots capture state before AI works

- Manifest hash comparison during reconciliation

**Verification:** Manually edit `DECA_BASELINE.json` or `CONTEXT.yaml`, then run `reconcile`. Should produce `baseline_tampered` or `manifest_tampered` error.

---

### P3: Complete Coverage Enforcement

**Promise:** No source file can escape verification. Files without manifest coverage are flagged.

**Mechanism:**

- Coverage map tracks which files each manifest covers

- Standard mode: warns on uncovered files

- Strict mode: fails on uncovered files

**Verification:** Create a new `.ts` file outside any manifest scope, run `reconcile`. Should produce `uncovered_file` warning/error.

---

### P4: Boundary Enforcement

**Promise:** AI can only modify files explicitly permitted in `allowed_to_modify` patterns.

**Mechanism:**

- Session start captures file hashes

- Session end compares hashes to find modified files

- Modified files cross-referenced with manifest permissions

- Violations reported in session summary

**Verification:** Start session, modify a file not in `allowed_to_modify`, end session. Should report boundary violation.

---

### P5: Dangerous Pattern Detection

**Promise:** Runtime code execution patterns that could bypass static analysis are detected and warned.

**Mechanism:**

- Regex detection for: `eval()`, `new Function()`, dynamic `require(variable)`, dynamic `import(variable)`

- Standard mode: warnings

- Strict mode: errors

**Verification:** Add `eval('code')` to a file, run `reconcile`. Should produce `dangerous_pattern` warning/error.

---

### P6: Forensic Audit Trail

**Promise:** All DECA operations are logged for post-incident analysis.

**Mechanism:**

- Append-only `.deca_audit.log` file

- Logs: install, reconcile, verify, session_start, session_end

- Includes timestamps, results, violations

**Verification:** Run several DECA operations, check `.deca_audit.log` contains entries for each.

---

### P7: CI/CD Enforcement

**Promise:** Verification cannot be bypassed by skipping local checks or using `--no-verify`.

**Mechanism:**

- GitHub Actions workflow runs reconcile/verify on every PR

- CODEOWNERS protects truth files (baseline, manifests)

- Server-side enforcement is mandatory

**Verification:** GitHub Actions should block PR if DECA checks fail.

---

### P8: Multi-File Manifest Support

**Promise:** A single manifest can cover an entire feature directory, tolerating file additions/renames.

**Mechanism:**

- `scope: directory` in manifest

- Auto-detection of `features/`, `modules/`, `domains/` patterns

- Coverage includes all non-test files in directory tree

**Verification:** Create a feature manifest, add/rename files within feature, run `reconcile`. Should pass without manifest updates.

---

### P9: Backward Compatibility

**Promise:** Older baselines and single-file manifests continue to work.

**Mechanism:**

- Version detection in baseline loading

- Legacy security mode disables new checks

- Single-file manifests treated as `scope: file`

**Verification:** Use a v0.3.0 or v0.2.0 baseline, run operations. Should work without errors.

---

### P10: Zero False Positives in Standard Operation

**Promise:** When the manifest accurately reflects the code, reconcile passes with no false alarms.

**Mechanism:**

- Import normalization handles path aliases, extensions, index files

- Manifest-to-code matching accounts for subpath imports

**Verification:** Run `install` on a clean project, immediately run `reconcile`. Should pass.

---

## What DECA Does NOT Promise

| Not Promised | Why |
|--------------|-----|
| Prevent AI from writing bad code | DECA verifies structure, not logic |
| Catch all malicious behavior | Determined attacker with repo access can bypass |
| Replace code review | DECA is one layer of defense |
| Work without enforcement | CI/CD + CODEOWNERS required for full protection |
| Detect variable-based dynamic imports | `import(someVar)` cannot be statically resolved |

---

## Success Metrics

| Metric | Target | How to Verify |
|--------|--------|---------------|
| Test coverage | 111 tests passing | `npm test` |
| Undeclared import detection | 99% | Add undeclared import, reconcile |
| Baseline tampering detection | 99% | Modify baseline, reconcile |
| Uncovered file detection | 100% | Add file outside manifest, reconcile |
| False positive rate | <1% | Install + immediate reconcile = pass |
| Backward compatibility | 100% | Use old baseline, operations work |

---

## Audit Instructions for Cursor

1. **Clone the repo and install dependencies**

2. **Run the test suite** - verify 111 tests pass

3. **For each Promise (P1-P10):**

   - Read the mechanism in the code

   - Perform the verification step

   - Confirm the expected behavior occurs

4. **Attempt to bypass:**

   - Can you add an import without detection?

   - Can you modify baseline without detection?

   - Can you create an uncovered file without warning?

5. **Report:** Which promises are kept, which are broken, and what gaps remain

---

*DECA v0.4.0 - December 2025*
