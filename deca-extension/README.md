# DECA Extension v0.3.0

**Double-Entry Coding Architecture** - Zero-trust AI verification for codebases.

## Installation

```bash
# Install in Cursor
cursor --install-extension deca-0.3.0.vsix

# Or in VS Code
code --install-extension deca-0.3.0.vsix
```

## Quick Start

1. **Open your project** in Cursor/VS Code
2. **Click the 📊 DECA icon** in the activity bar
3. **Click "Install DECA"** to initialize
4. **Click "Start AI Session"** when working with AI
5. **Click "Reconcile"** to verify AI's changes

## What's New in v0.3.0

### Multi-File Manifests

DECA now supports **feature-scoped manifests** that cover entire directories:

```yaml
# src/features/auth/CONTEXT.yaml
module:
  path: src/features/auth/
  type: feature
  scope: directory
  files:
    - index.ts
    - useAuth.ts
    - AuthProvider.tsx

dependencies:
  external:
    - "react"
    - "zustand"
```

**Benefits:**
- ✅ **Refactoring tolerance** - Rename/move files within feature without breaking
- ✅ **Less clutter** - One manifest per feature, not per file
- ✅ **Auto-detection** - `features/`, `modules/`, `domains/` get directory manifests
- ✅ **Backward compatible** - Existing single-file manifests continue working

### Feature Detection

DECA automatically creates directory-scoped manifests for:
- `src/features/*`
- `src/modules/*`
- `src/domains/*`

All other directories use single-file manifests (legacy behavior).

## Configuration (Optional)

```json
// deca.config.json
{
  "sourceRoots": ["app", "lib", "components"],
  "exclude": ["**/*.test.ts", "**/__tests__/**"]
}
```

**Auto-detects:** `src/`, `app/`, `lib/`, `pages/`, `components/`, `features/`, `modules/`

## Commands

| Command | Description |
|---------|-------------|
| **Install DECA** | Initialize project with baseline and manifests |
| **Start AI Session** | Begin tracked session, copy prompt to clipboard |
| **Reconcile** | Verify manifests match actual code |
| **Verify** | Check for architectural violations |
| **End Session** | Finalize session, save audit log |
| **Re-scan Baseline** | Update baseline after major changes |
| **Generate Workflow** | Create visual dependency diagram |
| **Uninstall** | Remove all DECA files |

## Files Created

```
your-project/
├── DECA_BASELINE.json      # Snapshot of known-good state
├── AGENT.md                # AI agent instructions
├── .cursorrules            # Cursor AI rules (appended)
├── .dependency-cruiser.js  # Static analysis config
└── src/
    ├── features/
    │   └── auth/
    │       └── CONTEXT.yaml  # Directory-scoped manifest
    └── utils/
        └── CONTEXT.yaml      # File-scoped manifest
```

## How It Works

1. **Manifests as Ledgers** - Every module declares its dependencies
2. **Session Snapshots** - State captured at session start
3. **Bidirectional Reconciliation** - Code↔Manifest verification
4. **Tamper Detection** - Hash-based integrity checking

## Security Features

- **Bidirectional reconciliation** - Catches undeclared AND unused imports
- **SHA-256 hashing** - Detects manifest tampering
- **Session snapshots** - Full state capture for audit trails
- **Git hooks** - Pre-commit verification
- **Multi-file coverage** - Feature-level tracking

## Test Suite

```bash
npm test               # Run all 79 tests
npm run test:coverage  # With coverage report
npm run test:watch     # Watch mode
```

## Development

```bash
npm install       # Install dependencies
npm run compile   # Build TypeScript
npm run watch     # Watch mode
npm run package   # Create .vsix file
```

## Version History

| Version | Key Features |
|---------|-------------|
| 0.1.0 | Basic manifests, session management |
| 0.2.0 | Security fixes (bidirectional reconcile, hashing) |
| 0.2.1 | Configurable source roots, test suite |
| **0.3.0** | **Multi-file manifests, feature detection** |

## License

MIT

## Links

- GitHub: https://github.com/aleaguilar/accounting-based-coding
