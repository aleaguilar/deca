# DECA Statement of Promise v0.5.0

## Core Problem

AI coding assistants (Cursor, Claude, Copilot) accelerate development but operate without deterministic verification. They:

- Hallucinate about completed work
- Add undeclared dependencies
- Modify files outside their scope
- **Build from scratch when existing modules could be reused (AI "slop")**
- **Create duplicate logic instead of following Single Source of Truth**
- Create regressions
- Claim tasks complete that aren't
- Provide unreliable context about the codebase
- **Reference deleted or renamed files (broken imports)**
- **Make high-impact changes without understanding blast radius**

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

### Foundation (v0.4.0 - Implemented)

#### P1: Deterministic Import Verification ✅

**Promise:** Every import in code must be declared in a manifest. Undeclared imports are detected with 99%+ accuracy.

**Mechanism:**
- Bidirectional reconciliation: Code → Manifest AND Manifest → Code
- AST-based extraction using TypeScript compiler API
- Detects: static imports, dynamic imports, re-exports, require()

**Verification:** Run `reconcile` on any codebase. Any undeclared import should produce a `undeclared_import` mismatch.

---

#### P2: Tamper Detection ✅

**Promise:** If an AI (or human) modifies DECA's "truth files" to legitimize unauthorized changes, this tampering is detected.

**Mechanism:**
- HMAC-SHA256 signature on baseline tied to git state
- Separate `.deca_baseline.sha256` hash file
- Session snapshots capture state before AI works
- Manifest hash comparison during reconciliation

**Verification:** Manually edit `DECA_BASELINE.json` or `CONTEXT.yaml`, then run `reconcile`. Should produce `baseline_tampered` or `manifest_tampered` error.

---

#### P3: Complete Coverage Enforcement ✅

**Promise:** No source file can escape verification. Files without manifest coverage are flagged.

**Mechanism:**
- Coverage map tracks which files each manifest covers
- Standard mode: warns on uncovered files
- Strict mode: fails on uncovered files

**Verification:** Create a new `.ts` file outside any manifest scope, run `reconcile`. Should produce `uncovered_file` warning/error.

---

#### P4: Boundary Enforcement ✅

**Promise:** AI can only modify files explicitly permitted in `allowed_to_modify` patterns.

**Mechanism:**
- Session start captures file hashes
- Session end compares hashes to find modified files
- Modified files cross-referenced with manifest permissions
- Violations reported in session summary

**Verification:** Start session, modify a file not in `allowed_to_modify`, end session. Should report boundary violation.

---

#### P5: Dangerous Pattern Detection ✅

**Promise:** Runtime code execution patterns that could bypass static analysis are detected and warned.

**Mechanism:**
- Regex detection for: `eval()`, `new Function()`, dynamic `require(variable)`, dynamic `import(variable)`
- Standard mode: warnings
- Strict mode: errors

**Verification:** Add `eval('code')` to a file, run `reconcile`. Should produce `dangerous_pattern` warning/error.

---

#### P6: Forensic Audit Trail ✅

**Promise:** All DECA operations are logged for post-incident analysis.

**Mechanism:**
- Append-only `.deca_audit.log` file
- Logs: install, reconcile, verify, session_start, session_end
- Includes timestamps, results, violations

**Verification:** Run several DECA operations, check `.deca_audit.log` contains entries for each.

---

#### P7: CI/CD Enforcement ✅

**Promise:** Verification cannot be bypassed by skipping local checks or using `--no-verify`.

**Mechanism:**
- GitHub Actions workflow runs reconcile/verify on every PR
- CODEOWNERS protects truth files (baseline, manifests)
- Server-side enforcement is mandatory

**Verification:** GitHub Actions should block PR if DECA checks fail.

---

#### P8: Multi-File Manifest Support ✅

**Promise:** A single manifest can cover an entire feature directory, tolerating file additions/renames.

**Mechanism:**
- `scope: directory` in manifest
- Auto-detection of `features/`, `modules/`, `domains/` patterns
- Coverage includes all non-test files in directory tree

**Verification:** Create a feature manifest, add/rename files within feature, run `reconcile`. Should pass without manifest updates.

---

#### P9: Backward Compatibility ✅

**Promise:** Older baselines and single-file manifests continue to work.

**Mechanism:**
- Version detection in baseline loading
- Automatic migration from v2.0.0+ baselines
- Legacy security mode disables new checks
- Single-file manifests treated as `scope: file`

**Verification:** Use a v0.3.0 or v0.2.0 baseline, run operations. Should work without errors.

---

#### P10: Zero False Positives ✅

**Promise:** When the manifest accurately reflects the code, reconcile passes with no false alarms.

**Mechanism:**
- Import normalization handles path aliases, extensions, index files
- Manifest-to-code matching accounts for subpath imports

**Verification:** Run `install` on a clean project, immediately run `reconcile`. Should pass.

---

### Code Intelligence (v0.5.0 - Planned)

#### P11: Dead Code Detection (Orphan Analysis) 🔜

**Promise:** Files that are never imported by any other module are detected as potential dead code or AI "slop."

**Mechanism:**
- Build `imported_by` reverse dependency map during scan
- Files with `imported_by.length === 0` flagged as orphans
- Configurable exclusions for entry points (pages, app roots, main.ts)
- Test files automatically excluded

**Verification:** Create a file that nothing imports, run `reconcile`. Should produce `orphaned_file` warning.

**Addresses:** AI "slop" - building from scratch instead of reusing

---

#### P12: Reverse Dependency Tracking 🔜

**Promise:** Know which files depend on each module to assess change impact.

**Mechanism:**
- Track `imported_by` for every module
- Store in `CONTEXT.yaml` or separate registry
- Update during reconciliation

**Verification:** Check any manifest's `imported_by` list to see dependents.

**Addresses:** Understanding blast radius of changes

---

#### P13: Broken Import Detection 🔜

**Promise:** Imports referencing non-existent files are caught before runtime.

**Mechanism:**
- Resolve each import path to absolute path
- Check if target file exists on disk
- Handle path aliases (@/, ~/) and extension resolution
- Report as `broken_import` mismatch

**Verification:** Add `import { x } from './deleted-file'`, run `reconcile`. Should produce `broken_import` error.

**Addresses:** AI referencing renamed or deleted files

---

#### P14: Hot File Detection 🔜

**Promise:** Files with high coupling (many dependents) are flagged for careful review.

**Mechanism:**
- Configurable threshold (default: 5 dependents)
- Files exceeding threshold marked as "hot files"
- Changes to hot files require extra scrutiny
- Listed in reconcile output

**Verification:** Identify a utility file imported by 5+ files, check it appears in hot files list.

**Addresses:** High-impact changes without understanding blast radius

---

#### P15: Single Source of Truth Enforcement 🔜

**Promise:** Duplicate database operations and API calls across files are detected.

**Mechanism:**
- Track database operations per file (RPC calls, table queries)
- Track external API calls per file
- Detect when same operation appears in multiple files
- Report as `ssot_violation`

**Verification:** Call same RPC from two different files, run `reconcile`. Should produce `ssot_violation` warning.

**Addresses:** AI creating duplicate logic instead of reusing

---

#### P16: Stale Manifest Detection 🔜

**Promise:** Manifests referencing non-existent files are detected.

**Mechanism:**
- Check each manifest's covered files against disk
- Report missing files as `stale_manifest`
- Suggest running `install` to regenerate

**Verification:** Delete a file listed in a manifest, run `reconcile`. Should produce `stale_manifest` warning.

---

### Safe AI Development (v0.5.0 - Planned)

#### P17: Sandbox Mode 🔜

**Promise:** AI changes can be isolated in a sandbox for safe review before affecting the original codebase.

**Mechanism:**
- `startSession({ sandbox: true })` creates isolated workspace
- Git worktree for efficiency (fallback: directory copy)
- `reviewSandbox()` shows diff between sandbox and original
- `mergeSandbox()` applies approved changes
- `discardSandbox()` removes sandbox without changes
- Auto-cleanup on session end (configurable)

**Verification:** Start sandbox session, make changes, review diff, then merge or discard.

**Addresses:** Preventing accidental damage to original codebase

---

## What DECA Does NOT Promise

| Not Promised | Why |
|--------------|-----|
| Prevent AI from writing bad code | DECA verifies structure, not logic |
| Catch all malicious behavior | Determined attacker with repo access can bypass |
| Replace code review | DECA is one layer of defense |
| Work without enforcement | CI/CD + CODEOWNERS required for full protection |
| Detect variable-based dynamic imports | `import(someVar)` cannot be statically resolved |
| Guarantee code quality | DECA checks dependencies, not implementation |
| Prevent all AI mistakes | Human review still required |

---

## Success Metrics

| Metric | Target | How to Verify | Status |
|--------|--------|---------------|--------|
| Test coverage | 150+ tests passing | `npm test` | 149 ✅ |
| Undeclared import detection | 99% | Add undeclared import, reconcile | ✅ |
| Baseline tampering detection | 99% | Modify baseline, reconcile | ✅ |
| Uncovered file detection | 100% | Add file outside manifest, reconcile | ✅ |
| False positive rate | <1% | Install + immediate reconcile = pass | ✅ |
| Backward compatibility | 100% | Use old baseline, operations work | ✅ |
| Orphan detection | 95% | Create orphan file, reconcile | 🔜 |
| Broken import detection | 100% | Add broken import, reconcile | 🔜 |
| Hot file identification | 100% | Check files with 5+ dependents | 🔜 |
| SSOT violation detection | 90% | Duplicate DB calls, reconcile | 🔜 |

---

## Promise Status Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Implemented and tested |
| 🔜 | Planned for v0.5.0 |
| ❌ | Not promised |

---

## Audit Instructions

1. **Clone the repo and install dependencies**

2. **Run the test suite** - verify 149+ tests pass

3. **For each Implemented Promise (P1-P10):**
   - Read the mechanism in the code
   - Perform the verification step
   - Confirm the expected behavior occurs

4. **For each Planned Promise (P11-P17):**
   - Review the PRD at `.taskmaster/docs/prd.txt`
   - Verify acceptance criteria are clear
   - Track implementation progress

5. **Attempt to bypass:**
   - Can you add an import without detection?
   - Can you modify baseline without detection?
   - Can you create an uncovered file without warning?

6. **Report:** Which promises are kept, which are broken, and what gaps remain

---

## Version History

| Version | Date | Promises |
|---------|------|----------|
| v0.4.0 | December 2025 | P1-P10 (Foundation) |
| v0.5.0 | Q1-Q2 2026 | P11-P17 (Code Intelligence + Sandbox) |

---

*DECA v0.5.0 Promise Document - December 2025*
