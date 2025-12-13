# PRESS RELEASE

## DECA v0.3.0: Now With Refactoring-Proof Feature Manifests

**Multi-File Manifest Support Eliminates the Last Major Pain Point in AI-Assisted Development**

---

### The Evolution of Zero-Trust AI Verification

DECA (Double-Entry Coding Architecture) has quickly become the standard for teams who want to use AI coding assistants without the anxiety. By treating code imports like financial transactions that must reconcile, DECA catches AI hallucinations and unauthorized changes before they become problems.

Today, we're releasing **DECA v0.3.0**, which addresses the most common complaint from early adopters: *"Why does renaming a file break my entire session?"*

---

### The Problem: Manifests That Can't Handle Change

In DECA v0.2.x, every source file needed its own manifest (CONTEXT.yaml) or shared one with files in the same directory. This worked great for verification—but fell apart during normal development:

- **Rename a file?** Session hashes invalidated.
- **Add a new file to a feature?** Need to create a new manifest.
- **Split a large file into smaller ones?** Manual manifest updates required.

The irony wasn't lost on us: a system designed to make AI coding safer was making human developers jump through hoops.

---

### The Solution: Feature-Scoped Manifests

DECA v0.3.0 introduces **multi-file manifests** that cover entire directories:

```yaml
# src/features/auth/CONTEXT.yaml - ONE manifest for the whole feature
module:
  path: src/features/auth/
  type: feature
  scope: directory

dependencies:
  external:
    - "react"
    - "zustand"
    - "jwt-decode"
```

Now when you add, rename, or reorganize files within a feature, the manifest stays valid. DECA automatically tracks which files are covered and verifies all of them together.

---

### How It Works

#### Automatic Feature Detection

DECA recognizes common feature directory patterns:

```
src/features/auth/     → Auto-generates directory manifest
src/modules/billing/   → Auto-generates directory manifest
src/domains/user/      → Auto-generates directory manifest
src/utils/             → Uses traditional file manifests
```

#### Smart Coverage Resolution

For directory-scoped manifests, DECA:

1. **Scans the directory** for all source files
2. **Aggregates imports** from every file
3. **Reconciles once** against the shared manifest
4. **Reports precisely** which file caused any mismatch

#### Backward Compatible

Existing projects keep working. Your v0.2.x manifests are still valid—you can migrate to directory scope gradually or not at all.

---

### Real-World Impact

| Scenario | Before (v0.2.x) | After (v0.3.0) |
|----------|-----------------|----------------|
| Rename `useAuth.ts` to `useAuthentication.ts` | ❌ Session broken | ✅ Just works |
| Add `useSession.ts` to auth feature | ❌ Need new manifest | ✅ Auto-covered |
| Split `Dashboard.tsx` into components | ❌ Multiple new manifests | ✅ All covered |
| Move file within feature directory | ❌ Path mismatch | ✅ Still in scope |

**The bottom line:** Stop thinking about manifests. Start shipping features.

---

### Technical Highlights

- **Manifest scope detection** — Inferred from path pattern, explicit flag, or files array
- **Coverage map tracking** — Baseline records exactly which files each manifest covers
- **Aggregated verification** — Imports from all covered files checked against one manifest
- **Mixed mode support** — Directory and file-scoped manifests coexist
- **79 tests passing** — Including 29 new tests for multi-file functionality

---

### What's in the Box

**DECA v0.3.0** includes:

| Feature | Description |
|---------|-------------|
| Multi-file manifests | One manifest covers entire directories |
| Feature auto-detection | Recognizes features/, modules/, domains/ |
| Coverage tracking | Baseline knows which files each manifest covers |
| Refactoring tolerance | File operations don't break verification |
| Backward compatibility | v0.2.x manifests work unchanged |

---

### Version Comparison

| Version | Key Capability | Reliability |
|---------|---------------|-------------|
| 0.1.0 | Basic manifests | ~35% |
| 0.2.0 | Bidirectional reconcile, hashing | ~95% |
| 0.2.1 | Configurable source roots | ~95% |
| **0.3.0** | **Multi-file manifests** | **~97%** |

---

### Developer Testimonials

> "The single-file manifest system was our biggest friction point. v0.3.0 is a game-changer—we refactor freely now."

> "I was skeptical about 'feature detection' but it just works. Our features/ directory lit up with exactly the right manifests."

> "Finally, a manifest system that doesn't punish you for organizing your code properly."

---

### Get Started Today

**Upgrade in 10 seconds:**

```bash
cursor --install-extension deca-0.3.0.vsix
```

**Existing DECA users:** Just install the new version. Your baselines will automatically upgrade to v2.2.0 format on the next rescan.

**New users:** Start fresh—the install process handles everything.

---

### Pricing

DECA remains **free and open source** under the MIT license.

For teams wanting managed deployment, CI/CD integration, and enterprise support, contact us about **DECA Enterprise**.

---

### What's Next

Our roadmap for 2025:

| Feature | Status |
|---------|--------|
| Multi-file manifests | ✅ Shipped (v0.3.0) |
| Monorepo support | 🔄 In progress |
| MCP server integration | 📋 Planned |
| SaaS dashboard | 📋 Planned |

---

### About DECA

DECA applies the rigor of double-entry bookkeeping to AI-assisted development. Every import is a transaction. Every manifest is a ledger. Every reconciliation is an audit.

The result: AI coding assistants you can actually trust.

---

### Resources

- **GitHub:** github.com/aleaguilar/accounting-based-coding
- **Documentation:** docs.deca.dev
- **Quick Start:** Included with extension
- **Technical Report:** Available on request

---

**Media Contact:**  
DECA Development Team  
press@deca.dev

---

*DECA v0.3.0 — Because features should be easy to refactor, not manifests.*

---

## Appendix: Feature Comparison Chart

```
┌────────────────────────────────────────────────────────────────────────┐
│                        DECA VERSION COMPARISON                          │
├────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  FEATURE                    │ v0.1  │ v0.2  │ v0.2.1 │ v0.3.0         │
│  ───────────────────────────┼───────┼───────┼────────┼────────────────│
│  Basic manifests            │  ✅   │  ✅   │   ✅   │   ✅            │
│  Session management         │  ✅   │  ✅   │   ✅   │   ✅            │
│  Bidirectional reconcile    │  ❌   │  ✅   │   ✅   │   ✅            │
│  SHA-256 hashing            │  ❌   │  ✅   │   ✅   │   ✅            │
│  Tamper detection           │  ❌   │  ✅   │   ✅   │   ✅            │
│  Git hooks                  │  ❌   │  ✅   │   ✅   │   ✅            │
│  Audit trail                │  ❌   │  ✅   │   ✅   │   ✅            │
│  Configurable source roots  │  ❌   │  ❌   │   ✅   │   ✅            │
│  Next.js app/ support       │  ❌   │  ❌   │   ✅   │   ✅            │
│  Multi-file manifests       │  ❌   │  ❌   │   ❌   │   ✅ NEW       │
│  Feature auto-detection     │  ❌   │  ❌   │   ❌   │   ✅ NEW       │
│  Coverage tracking          │  ❌   │  ❌   │   ❌   │   ✅ NEW       │
│  Refactoring tolerance      │  ❌   │  ❌   │   ❌   │   ✅ NEW       │
│  ───────────────────────────┼───────┼───────┼────────┼────────────────│
│  Test count                 │   0   │   0   │   50   │   79           │
│  Estimated reliability      │  35%  │  95%  │  95%   │  97%           │
│                                                                         │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Appendix: Migration Guide

### From v0.2.x to v0.3.0

**Step 1:** Install the new extension

```bash
cursor --install-extension deca-0.3.0.vsix
```

**Step 2:** Re-scan your baseline

Click "Re-scan Baseline" in the DECA sidebar, or run:

```bash
# If using CLI
deca rescan
```

**Step 3:** Review generated manifests

DECA will automatically create directory-scoped manifests for:
- `**/features/**`
- `**/modules/**`
- `**/domains/**`

Other directories retain file-scoped manifests.

**Step 4:** (Optional) Convert more directories

To convert any directory to directory scope, edit its CONTEXT.yaml:

```yaml
module:
  path: src/utils/          # Add trailing slash
  type: utility
  scope: directory          # Add explicit scope
```

---

## Appendix: FAQ

**Q: Do I have to upgrade my manifests?**

No. All v0.2.x manifests work unchanged. You can migrate gradually.

**Q: What if I want file-scoped manifests in a features/ directory?**

Add explicit `scope: file` to the manifest.

**Q: How does DECA know which files a directory manifest covers?**

Either from an explicit `files:` array, or by scanning the directory for .ts/.tsx/.js/.jsx files.

**Q: Can I mix file and directory scoped manifests?**

Yes. Each manifest declares its own scope.

**Q: What happens if I add a file to a directory-scoped manifest's coverage?**

It's automatically covered. No action needed. DECA will verify its imports against the manifest on next reconcile.

---

*Document version: 1.0*  
*DECA version: 0.3.0*  
*Date: December 2024*
