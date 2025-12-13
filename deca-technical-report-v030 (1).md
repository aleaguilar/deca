# DECA Technical Functionality Report

**Version:** 0.3.0  
**Date:** December 2024  
**Purpose:** Comprehensive technical documentation for code review and security audit

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture](#2-architecture)
3. [Core Components](#3-core-components)
4. [Data Structures](#4-data-structures)
5. [Configuration System](#5-configuration-system)
6. [Multi-File Manifests](#6-multi-file-manifests) *(NEW in v0.3.0)*
7. [Command Reference](#7-command-reference)
8. [Security Model](#8-security-model)
9. [File Operations](#9-file-operations)
10. [Verification Algorithms](#10-verification-algorithms)
11. [Test Suite](#11-test-suite)
12. [Known Limitations](#12-known-limitations)
13. [Changelog](#13-changelog)

---

## 1. System Overview

### 1.1 Purpose

DECA (Double-Entry Coding Architecture) is a VS Code/Cursor extension that provides zero-trust verification for AI-assisted coding sessions. It prevents AI agents from:

- Adding undeclared imports
- Modifying files outside permitted boundaries
- Tampering with manifest files to self-authorize changes
- Hallucinating about changes that weren't made

### 1.2 Core Principle

Every import is treated as a financial transaction that must be:
1. **Declared** in a manifest (CONTEXT.yaml)
2. **Verified** through bidirectional reconciliation
3. **Audited** via session snapshots and hash verification

### 1.3 Technology Stack

| Component | Technology |
|-----------|------------|
| Extension Runtime | VS Code Extension API |
| Language | TypeScript 5.3+ |
| YAML Parsing | yaml (npm package) |
| Hashing | Node.js crypto (SHA-256) |
| Static Analysis | dependency-cruiser (optional) |
| Build Tool | tsc + vsce |
| Testing | Jest + ts-jest |

### 1.4 Version Summary

| Version | Key Feature |
|---------|-------------|
| 0.1.0 | Initial release with basic manifests |
| 0.2.0 | Security fixes (bidirectional reconcile, hashing) |
| 0.2.1 | Configurable source roots |
| **0.3.0** | **Multi-file manifests with feature detection** |

---

## 2. Architecture

### 2.1 Component Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    VS Code / Cursor                          │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              DECA Extension                          │    │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │    │
│  │  │  Sidebar    │  │  Commands   │  │  DecaEngine │  │    │
│  │  │  Provider   │  │  Registry   │  │  (Core)     │  │    │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  │    │
│  │         │                │                │         │    │
│  │         └────────────────┴────────────────┘         │    │
│  │                          │                          │    │
│  └──────────────────────────┼──────────────────────────┘    │
│                             │                               │
└─────────────────────────────┼───────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     File System                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ CONTEXT.yaml │  │ BASELINE.json│  │ Source Files │       │
│  │ (manifests)  │  │ (snapshots)  │  │ (.ts/.tsx)   │       │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow

```
Install → Scan Modules → Detect Features → Generate Manifests → Hash → Save Baseline
                              │
                              ▼
                    [Feature directories get
                     directory-scoped manifests]
                                                                    │
Start Session → Capture Snapshot → Generate Prompt → Copy to Clipboard
                      │
                      ▼
              AI Works (external)
                      │
                      ▼
Reconcile → Load Coverage Map → Check All Covered Files → Report
                                                                    │
End Session → Capture End State → Calculate Diff → Save Audit → Cleanup
```

### 2.3 Manifest Coverage Model (NEW in v0.3.0)

```
┌─────────────────────────────────────────────────────────────┐
│                    Manifest Coverage                         │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  FILE SCOPE (Legacy)              DIRECTORY SCOPE (New)      │
│  ┌─────────────────┐              ┌─────────────────┐       │
│  │ CONTEXT.yaml    │              │ CONTEXT.yaml    │       │
│  │   ↓             │              │   ↓             │       │
│  │ [single file]   │              │ [all files in   │       │
│  │                 │              │  directory]     │       │
│  └─────────────────┘              │   ├─ index.ts   │       │
│                                   │   ├─ useAuth.ts │       │
│  1 manifest = 1 file              │   └─ types.ts   │       │
│                                   └─────────────────┘       │
│                                                              │
│                                   1 manifest = N files       │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Core Components

### 3.1 DecaEngine Class

**Location:** `src/DecaEngine.ts`  
**Lines:** ~900 (expanded from ~700 in v0.2.1)

#### 3.1.1 Public Methods

| Method | Signature | Description |
|--------|-----------|-------------|
| `install` | `(workspacePath: string) => Promise<void>` | Full initialization with feature detection |
| `startSession` | `(workspacePath: string) => Promise<SessionInfo>` | Begin AI session with full state snapshot |
| `endSession` | `(workspacePath: string) => Promise<{session, changes}>` | End session, calculate changes, save audit |
| `reconcile` | `(workspacePath: string) => Promise<ReconcileResult>` | Bidirectional manifest/code verification |
| `verify` | `(workspacePath: string) => Promise<VerifyResult>` | Run dependency-cruiser, check for violations |
| `getStatus` | `(workspacePath: string) => Promise<StatusInfo>` | Get current DECA state |
| `rescan` | `(workspacePath: string) => Promise<void>` | Re-run install (update baseline) |
| `uninstall` | `(workspacePath: string) => Promise<{removed: string[]}>` | Remove all DECA files |
| `generateWorkflow` | `(workspacePath: string) => Promise<WorkflowData>` | Generate Mermaid diagram |
| `getManifestScope` | `(manifest: ParsedManifest) => ManifestScope` | Detect manifest scope (NEW) |
| `getManifestCoveredFiles` | `(...) => string[]` | Get files covered by manifest (NEW) |
| `buildManifestCoverageMap` | `(workspacePath: string) => Map<...>` | Build coverage map (NEW) |
| `findManifestForFile` | `(workspacePath: string, filePath: string) => string | null` | Find covering manifest (NEW) |
| `isFeatureDirectory` | `(dirPath: string) => boolean` | Check if path is feature directory (NEW) |

#### 3.1.2 Private Methods (NEW in v0.3.0)

| Method | Purpose |
|--------|---------|
| `getFeaturePath(filePath)` | Extract feature directory from file path |
| `generateFeatureManifest(...)` | Create directory-scoped manifest for feature |

#### 3.1.3 Private Methods (Existing)

| Method | Purpose |
|--------|---------|
| `generateSessionId()` | Creates DECA-XXXXXX format ID |
| `hashContent(content)` | SHA-256 hash, truncated to 32 chars |
| `hashFile(filePath)` | Hash file contents |
| `parseYaml(content)` | Safe YAML parsing with error handling |
| `importsMatch(actual, declared)` | Normalize and compare import paths |
| `findContextFiles(path)` | Recursive CONTEXT.yaml discovery |
| `scanModules(path)` | Find all .ts/.tsx files in source roots |
| `determineModuleType(path)` | Classify as page/hook/component/feature/etc |
| `extractImports(filePath)` | Comprehensive import extraction |
| `extractExports(filePath)` | Find named and default exports |
| `generateContextYaml(path, module)` | Create manifest for single-file module |
| `loadConfig(path)` | Load deca.config.json or auto-detect |

---

## 4. Data Structures

### 4.1 TypeScript Interfaces

```typescript
// Manifest scope - determines what the manifest covers
type ManifestScope = 'file' | 'directory';

interface ModuleInfo {
  path: string;
  imports: string[];
  exports: string[];
  type: 'page' | 'component' | 'hook' | 'utility' | 'store' | 'service' | 'module' | 'feature';
}

// Parsed manifest structure (v0.3.0)
interface ParsedManifest {
  module?: {
    path?: string;
    type?: string;
    scope?: ManifestScope;      // NEW: 'file' or 'directory'
    files?: string[];           // NEW: Explicit file list for directory scope
  };
  dependencies?: {
    internal?: string[];
    external?: string[];
  };
  permissions?: {
    allowed_to_modify?: string[];
    requires_approval?: string[];
  };
  constraints?: {
    max_imports?: number;
    max_files?: number;          // NEW: Max files in directory scope
    forbidden_imports?: string[];
  };
}

// Manifest coverage info (for reconciliation)
interface ManifestCoverage {
  manifestPath: string;
  scope: ManifestScope;
  coveredFiles: string[];
}

interface ReconcileResult {
  passed: boolean;
  mismatches: Array<{
    file: string;
    type: 'undeclared_import' | 'unused_declaration' | 'missing_in_code' | 'manifest_tampered';
    details: string;
  }>;
}

interface SessionSnapshot {
  id: string;
  startedAt: string;
  manifestHashes: Record<string, string>;
  fileHashes: Record<string, string>;
  importGraph: Record<string, string[]>;
}

// Baseline file format (v2.2.0)
interface BaselineData {
  version: string;               // "2.2.0"
  createdAt: string;
  config: DecaConfig;
  counts: {
    modules: number;
    issues: number;
    manifests: number;
    features?: number;           // NEW: Count of directory-scoped manifests
  };
  findings: any[];
  modules: string[];
  manifestHashes: Record<string, string>;
  manifestCoverage?: Record<string, string[]>;  // NEW: manifest → covered files
}
```

### 4.2 File Formats

#### 4.2.1 CONTEXT.yaml - File Scope (Legacy)

```yaml
module:
  path: src/utils/format.ts
  type: utility

dependencies:
  internal:
    - "./helpers"
  external:
    - "date-fns"

permissions:
  allowed_to_modify:
    - "src/utils/format.ts"
```

#### 4.2.2 CONTEXT.yaml - Directory Scope (NEW in v0.3.0)

```yaml
module:
  path: src/features/auth/
  type: feature
  scope: directory
  files:
    - "index.ts"
    - "useAuth.ts"
    - "AuthProvider.tsx"
    - "types.ts"

dependencies:
  internal:
    - "@/stores/userStore"
    - "@/hooks/useLocalStorage"
  external:
    - "react"
    - "zustand"
    - "jwt-decode"

permissions:
  allowed_to_modify:
    - "src/features/auth/*"
  requires_approval:
    - "new external imports"
    - "new files"

constraints:
  max_imports: 30
  max_files: 15
  forbidden_imports: []
```

#### 4.2.3 DECA_BASELINE.json (v2.2.0)

```json
{
  "version": "2.2.0",
  "createdAt": "2024-12-12T10:00:00.000Z",
  "config": {
    "sourceRoots": ["src"],
    "exclude": ["**/*.test.ts", "**/__tests__/**"],
    "manifestLocation": "colocated"
  },
  "counts": {
    "modules": 45,
    "issues": 2,
    "manifests": 12,
    "features": 4
  },
  "findings": [],
  "modules": ["src/index.ts", "src/features/auth/index.ts", ...],
  "manifestHashes": {
    "src/features/auth/CONTEXT.yaml": "a1b2c3d4e5f67890...",
    "src/utils/CONTEXT.yaml": "0987654321fedcba..."
  },
  "manifestCoverage": {
    "src/features/auth/CONTEXT.yaml": [
      "src/features/auth/index.ts",
      "src/features/auth/useAuth.ts",
      "src/features/auth/AuthProvider.tsx"
    ],
    "src/utils/CONTEXT.yaml": [
      "src/utils/format.ts"
    ]
  }
}
```

---

## 5. Configuration System

### 5.1 deca.config.json

```json
{
  "sourceRoots": ["app", "lib", "components"],
  "exclude": [
    "**/*.test.ts",
    "**/*.spec.ts",
    "**/__tests__/**",
    "**/__mocks__/**",
    "**/*.d.ts"
  ],
  "manifestLocation": "colocated"
}
```

### 5.2 Auto-Detection

When no config file exists, DECA scans for these directories:
- `src/` (default)
- `app/` (Next.js)
- `lib/`
- `pages/`
- `components/`
- `features/`
- `modules/`
- `packages/`

---

## 6. Multi-File Manifests

*NEW in v0.3.0*

### 6.1 Problem Statement

In v0.2.x, each source file required its own manifest or shared a manifest with sibling files in the same directory. This caused issues:

- **Refactoring breaks manifests** — Renaming a file invalidates session hashes
- **Manifest proliferation** — Large features need many manifests
- **File additions require new manifests** — Adding a file means creating another CONTEXT.yaml

### 6.2 Solution: Directory-Scoped Manifests

A single manifest can now cover an entire directory and its subdirectories:

```
src/features/auth/
├── CONTEXT.yaml     ← Covers ALL files below
├── index.ts         ✓ Covered
├── useAuth.ts       ✓ Covered
├── AuthProvider.tsx ✓ Covered
└── hooks/
    └── useSession.ts ✓ Covered (nested)
```

### 6.3 Scope Detection Algorithm

```typescript
getManifestScope(manifest: ParsedManifest): ManifestScope {
  // 1. Explicit scope takes precedence
  if (manifest.module?.scope) {
    return manifest.module.scope;  // 'file' or 'directory'
  }
  
  // 2. Infer from path pattern
  if (manifest.module?.path?.endsWith('/')) {
    return 'directory';
  }
  
  // 3. Infer from files array
  if (manifest.module?.files?.length) {
    return 'directory';
  }
  
  // 4. Default: legacy single-file
  return 'file';
}
```

### 6.4 Feature Detection

DECA automatically creates directory-scoped manifests for recognized patterns:

```typescript
isFeatureDirectory(dirPath: string): boolean {
  const patterns = [
    /[\/\\]features[\/\\]/,
    /[\/\\]modules[\/\\]/,
    /[\/\\]domains[\/\\]/,
  ];
  return patterns.some(p => p.test(dirPath));
}
```

### 6.5 Covered Files Resolution

```typescript
getManifestCoveredFiles(workspacePath, manifestPath, manifest): string[] {
  const scope = this.getManifestScope(manifest);
  
  if (scope === 'file') {
    // Legacy: single file
    return [manifest.module.path];
  }
  
  // Directory scope
  if (manifest.module.files?.length) {
    // Explicit file list
    return manifest.module.files.map(f => join(modulePath, f));
  }
  
  // Auto-scan directory
  return scanDirectory(modulePath, excludePatterns);
}
```

### 6.6 Reconciliation with Multi-File Manifests

The reconcile algorithm now:

1. **Builds coverage map** — Maps each manifest to its covered files
2. **Aggregates imports** — Collects imports from ALL covered files
3. **Checks bidirectionally**:
   - Code → Manifest: Every import from any covered file must be declared
   - Manifest → Code: Every declaration must be used by at least one covered file

```
Coverage Map:
┌──────────────────────────────────────────────────────────────┐
│ src/features/auth/CONTEXT.yaml                               │
│   → src/features/auth/index.ts                               │
│   → src/features/auth/useAuth.ts                             │
│   → src/features/auth/AuthProvider.tsx                       │
├──────────────────────────────────────────────────────────────┤
│ src/utils/CONTEXT.yaml                                       │
│   → src/utils/format.ts                                      │
└──────────────────────────────────────────────────────────────┘

Reconciliation:
1. For each manifest in coverage map:
   a. Aggregate all imports from covered files
   b. Check: every import declared in dependencies?
   c. Check: every declaration used by some file?
2. Report mismatches
```

### 6.7 Refactoring Tolerance

| Action | v0.2.x | v0.3.0 |
|--------|--------|--------|
| Rename file within feature | ❌ Breaks session hashes | ✅ Works (manifest unchanged) |
| Add file to feature | ❌ No manifest coverage | ✅ Auto-covered by directory manifest |
| Move file within feature | ❌ Breaks manifest path | ✅ Works (still in scope) |
| Split file into two | ❌ Need new manifest | ✅ Both covered automatically |

### 6.8 Backward Compatibility

- **Legacy manifests work unchanged** — File-scoped manifests continue to function
- **Mixed mode supported** — Some directories use file scope, others use directory scope
- **v2.0.0/v2.1.0 baselines load** — Older baselines work (missing fields default safely)

---

## 7. Command Reference

| Command ID | UI Label | Function |
|------------|----------|----------|
| `deca.install` | Install DECA | Run full installation with feature detection |
| `deca.startSession` | Start AI Session | Begin session, copy prompt |
| `deca.endSession` | End Session | Finalize, run checks, save audit |
| `deca.reconcile` | Reconcile | Check manifest/code match (multi-file aware) |
| `deca.verify` | Verify | Run architecture checks |
| `deca.rescan` | Re-scan Baseline | Update baseline |
| `deca.generateWorkflow` | Generate Workflow | Create diagram HTML |
| `deca.uninstall` | Uninstall DECA | Remove all files |

---

## 8. Security Model

### 8.1 Zero-Trust Principle

> "The AI cannot be trusted to report its own changes accurately. Verification must come from deterministic tools outside AI control."

### 8.2 Attack Vectors Addressed

| Attack | v0.1.0 | v0.2.0 | v0.3.0 |
|--------|--------|--------|--------|
| AI adds undeclared import | PASSES ❌ | CAUGHT ✅ | CAUGHT ✅ |
| AI pre-edits manifest then code | PASSES ❌ | CAUGHT ✅ | CAUGHT ✅ |
| AI edits unprotected module | PASSES ❌ | CAUGHT ✅ | CAUGHT ✅ |
| AI modifies CONTEXT.yaml | PASSES ❌ | CAUGHT ✅ | CAUGHT ✅ |
| AI adds file to feature | N/A | PASSES ❌ | CAUGHT ✅ |
| AI exploits file rename | N/A | PASSES ❌ | CAUGHT ✅ |

### 8.3 Reliability Estimate

| Version | Estimated Reliability |
|---------|----------------------|
| 0.1.0 | ~35% |
| 0.2.0 | ~95% |
| 0.2.1 | ~95% |
| **0.3.0** | **~97%** |

---

## 9. File Operations

### 9.1 Files Created by Install

| File | Purpose | Scope |
|------|---------|-------|
| `DECA_BASELINE.json` | Baseline snapshot | Workspace root |
| `CONTEXT.yaml` | Module manifest | Per module/feature |
| `AGENT.md` | AI instructions | Workspace root |
| `.cursorrules` (append) | Cursor AI rules | Workspace root |
| `.dependency-cruiser.js` | Static analysis config | Workspace root |
| `.git/hooks/pre-commit` | Git hook | Git directory |

### 9.2 Files Created by Session

| File | Purpose | Lifecycle |
|------|---------|-----------|
| `.deca_session.json` | Session snapshot | Deleted on end |
| `DECA_SESSION_PROMPT.md` | AI prompt | Overwritten each session |
| `.deca_audit.json` | Audit log | Persistent, append-only |

---

## 10. Verification Algorithms

### 10.1 Reconcile Algorithm (v0.3.0)

```
function reconcile(workspacePath):
  mismatches = []
  
  # Build coverage map
  coverageMap = buildManifestCoverageMap(workspacePath)
  
  for each (manifestPath, coverage) in coverageMap:
    # Check for tampering
    currentHash = hashFile(manifestPath)
    referenceHash = session.manifestHashes[manifestPath] || baseline.manifestHashes[manifestPath]
    
    if currentHash != referenceHash:
      mismatches.add(manifest_tampered)
    
    # Aggregate imports from all covered files
    allImports = Set()
    for each filePath in coverage.coveredFiles:
      imports = extractImports(filePath)
      allImports.addAll(imports)
    
    # Direction 1: Code → Manifest
    for each import in allImports:
      if not declared(import, manifest):
        mismatches.add(undeclared_import)
    
    # Direction 2: Manifest → Code
    for each declaration in manifest.dependencies:
      if not usedBy(declaration, allImports):
        mismatches.add(unused_declaration)
  
  return { passed: mismatches.empty(), mismatches }
```

### 10.2 Feature Detection Algorithm

```
function installWithFeatureDetection(workspacePath):
  modules = scanModules(workspacePath)
  
  # Group by feature directory
  featureGroups = Map<string, ModuleInfo[]>()
  standaloneModules = []
  
  for each module in modules:
    if isFeatureDirectory(module.path):
      featurePath = getFeaturePath(module.path)
      featureGroups[featurePath].add(module)
    else:
      standaloneModules.add(module)
  
  # Generate feature manifests (directory scope)
  for each (featurePath, files) in featureGroups:
    generateFeatureManifest(featurePath, files)
  
  # Generate single-file manifests (file scope)
  for each module in standaloneModules:
    generateContextYaml(module)
```

---

## 11. Test Suite

### 11.1 Test Infrastructure

| Component | Technology |
|-----------|------------|
| Test Runner | Jest |
| TypeScript Support | ts-jest |
| Mocking | Jest mocks + temp directories |
| VS Code API | Manual mock in `__mocks__/vscode.ts` |

### 11.2 Test Files

| File | Tests | Focus |
|------|-------|-------|
| `DecaEngine.test.ts` | 41 | Unit tests for core engine |
| `integration.test.ts` | 9 | Full workflow tests |
| `multifile-manifest.test.ts` | 29 | Multi-file manifest feature (NEW) |
| **Total** | **79** | |

### 11.3 Multi-File Manifest Tests (NEW)

```typescript
describe('Multi-File Manifest Support (L11)', () => {
  describe('getManifestScope', () => {
    test('returns "file" for legacy manifests without scope');
    test('returns "directory" when explicit scope: directory');
    test('returns "file" when explicit scope: file');
    test('infers "directory" from trailing slash');
    test('infers "directory" from files array');
  });

  describe('getManifestCoveredFiles', () => {
    test('returns single file for file-scoped manifest');
    test('returns explicit files list when provided');
    test('scans directory when no explicit files list');
    test('excludes test files from directory scan');
    test('includes nested files in directory scan');
  });

  describe('isFeatureDirectory', () => {
    test('detects features/ pattern');
    test('detects modules/ pattern');
    test('detects domains/ pattern');
    test('does not match regular directories');
  });

  describe('reconcile with directory-scoped manifests', () => {
    test('passes when all imports declared across feature files');
    test('fails when import undeclared in feature manifest');
    test('detects unused declaration in feature manifest');
    test('aggregates imports from multiple files');
  });

  describe('backward compatibility', () => {
    test('legacy single-file manifests still work');
    test('mixed single-file and directory manifests coexist');
  });

  describe('refactoring tolerance', () => {
    test('adding file to feature does not break reconcile');
    test('renaming file within feature does not break reconcile');
  });

  describe('install with feature detection', () => {
    test('generates directory manifest for features/');
    test('generates single-file manifests for non-feature directories');
    test('baseline includes feature count');
    test('baseline includes manifestCoverage');
  });
});
```

### 11.4 Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- multifile-manifest.test.ts

# Run with coverage
npm run test:coverage
```

### 11.5 Test Results Summary

```
Test Suites: 3 passed, 3 total
Tests:       79 passed, 79 total
Time:        ~6s
```

---

## 12. Known Limitations

### 12.1 Fixed in v0.3.0

| ID | Limitation | Status |
|----|------------|--------|
| L11 | Single-file manifests break on refactoring | ✅ FIXED |

### 12.2 Fixed in v0.2.1

| ID | Limitation | Status |
|----|------------|--------|
| L5 | Requires src/ directory | ✅ FIXED |

### 12.3 Remaining Limitations

| ID | Limitation | Severity | Notes |
|----|------------|----------|-------|
| L1 | Template literal imports not extracted | LOW | <1% of imports |
| L2 | Computed dynamic imports not extracted | LOW | Edge case |
| L8 | No monorepo support | MEDIUM | Future consideration |
| L9 | Regex-based import extraction | LOW | Handles 95%+ |

### 12.4 Accepted Limitations (Won't Fix)

| ID | Limitation | Reason |
|----|------------|--------|
| L3 | Conditional require | Dead pattern |
| L6 | JS-only projects | Intentional scope |
| L7 | Flat manifests | Works well |
| L12 | Hash truncation | 32 chars sufficient |

---

## 13. Changelog

### v0.3.0 (December 2024)

**New Features:**
- **Multi-file manifests** — Single manifest covers entire directory
- **Feature detection** — Auto-creates directory manifests for features/, modules/, domains/
- **Manifest coverage tracking** — Baseline tracks which files each manifest covers
- **Refactoring tolerance** — File operations within features don't break verification

**Improvements:**
- Baseline format v2.2.0 with `manifestCoverage` and `counts.features`
- 29 new tests for multi-file manifest functionality
- Better error messages for reconciliation failures

**Technical:**
- New types: `ManifestScope`, `ParsedManifest`, `ManifestCoverage`
- New methods: `getManifestScope()`, `getManifestCoveredFiles()`, `buildManifestCoverageMap()`
- Updated `reconcile()` for multi-file support
- Updated `install()` with feature grouping

### v0.2.1 (December 2024)

- Configurable source roots via `deca.config.json`
- Auto-detection of common project structures
- Support for Next.js app router projects
- Comprehensive test suite with Jest (50 tests)

### v0.2.0 (December 2024)

- Bidirectional reconciliation
- SHA-256 manifest hashing
- Pre-session state snapshots
- Fail-safe verification
- Full module coverage
- Git pre-commit hooks
- Audit trail persistence

### v0.1.0 (November 2024)

- Initial release
- Basic manifest generation
- Session management
- One-directional reconciliation

---

## Appendix A: File Manifest

```
deca-extension/
├── package.json
├── tsconfig.json
├── jest.config.js
├── LICENSE
├── README.md
├── docs/
│   └── L11-IMPLEMENTATION-PLAN.md
├── src/
│   ├── types.ts              # Shared interfaces (~150 LOC)
│   ├── DecaEngine.ts         # Core engine (~900 LOC)
│   ├── extension.ts          # VS Code integration (~400 LOC)
│   └── __tests__/
│       ├── __mocks__/
│       │   └── vscode.ts
│       ├── DecaEngine.test.ts
│       ├── integration.test.ts
│       └── multifile-manifest.test.ts  # NEW
└── dist/
    ├── types.js
    ├── types.d.ts
    ├── DecaEngine.js
    ├── DecaEngine.d.ts
    ├── extension.js
    └── extension.d.ts
```

---

## Appendix B: Glossary

| Term | Definition |
|------|------------|
| **Manifest** | CONTEXT.yaml file declaring module dependencies |
| **File Scope** | Manifest covers single file (legacy behavior) |
| **Directory Scope** | Manifest covers all files in directory (NEW) |
| **Feature** | Directory under features/, modules/, or domains/ |
| **Coverage Map** | Mapping of manifests to their covered files |
| **Baseline** | Snapshot of known-good state |
| **Session** | Time-bounded AI coding period |
| **Reconcile** | Verify manifests match actual code |
| **Bidirectional** | Checking code→manifest AND manifest→code |

---

*End of Technical Report v0.3.0*
