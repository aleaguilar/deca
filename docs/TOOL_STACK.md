# DECA Tool Stack

## Overview

DECA integrates with multiple static analysis tools to provide comprehensive codebase verification. These tools are **optional but recommended** for maximum accuracy.

---

## Quick Reference

| Tool | Purpose | Command |
|------|---------|---------|
| **dependency-cruiser** | Import rules, architecture | `npx depcruise --output-type err src/` |
| **madge** | Circular dependency detection | `npx madge --circular src/` |
| **knip** | Unused code detection | `npx knip` |
| **ts-prune** | TypeScript unused exports | `npx ts-prune` |

---

## Installation

### Via DECA CLI (Recommended)

```bash
# Check what's installed
deca tools

# Install missing tools
deca tools --install
```

### Manual Installation

```bash
npm install -D dependency-cruiser knip madge ts-prune
```

---

## Tool Details

### dependency-cruiser

**Purpose:** Trace imports and enforce architectural rules.

**What DECA Uses It For:**
- Import graph generation
- Architecture rule enforcement
- Circular dependency detection (as backup)

**Configuration:**

DECA auto-generates `.dependency-cruiser.js`:

```javascript
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: { orphan: true },
      to: {}
    }
  ],
  options: {
    doNotFollow: {
      path: 'node_modules'
    }
  }
};
```

**Manual Usage:**

```bash
# Error output (CI)
npx depcruise --config .dependency-cruiser.js --output-type err src/

# JSON output (for analysis)
npx depcruise --output-type json src/ > deps.json

# SVG visualization
npx depcruise --output-type dot src/ | dot -T svg > deps.svg
```

---

### madge

**Purpose:** Fast circular dependency detection and orphan finding.

**What DECA Uses It For:**
- Orphan file detection (files not imported by anything)
- Reverse dependency graph (who imports what)
- Hot file detection (files with many dependents)

**Manual Usage:**

```bash
# Find circular dependencies
npx madge --circular src/

# JSON output
npx madge --circular --json src/

# Find orphan files
npx madge --orphans src/

# Find reverse dependencies (what imports Button.tsx)
npx madge --depends src/Button.tsx src/

# Generate visual graph
npx madge --image graph.svg src/
```

---

### knip

**Purpose:** Comprehensive unused code detection.

**What DECA Uses It For:**
- Unused file detection
- Unused export detection
- Dead code warnings

**Configuration:**

DECA works with default knip or custom `knip.json`:

```json
{
  "entry": ["src/index.ts", "src/app/**/page.tsx"],
  "project": ["src/**/*.ts", "src/**/*.tsx"],
  "ignore": ["**/*.test.ts", "**/__mocks__/**"]
}
```

**Manual Usage:**

```bash
# Find unused code
npx knip

# JSON output
npx knip --reporter json

# Auto-fix (removes unused)
npx knip --fix
```

---

### ts-prune

**Purpose:** TypeScript-specific unused exports detection.

**What DECA Uses It For:**
- More accurate TypeScript export analysis
- Complements knip for edge cases

**Manual Usage:**

```bash
# Find unused exports
npx ts-prune

# With specific tsconfig
npx ts-prune -p tsconfig.json
```

---

## DECA Tool Integration

### How DECA Uses Tools

```
┌─────────────────────────────────────────────────────────────────┐
│                    DECA TOOL ORCHESTRATION                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  deca install / deca reconcile                                  │
│         │                                                       │
│         ▼                                                       │
│  ┌─────────────────┐                                           │
│  │ Check Available │                                           │
│  │     Tools       │                                           │
│  └────────┬────────┘                                           │
│           │                                                     │
│     ┌─────┴─────┬─────────────┬─────────────┐                  │
│     ▼           ▼             ▼             ▼                  │
│  madge    depcruise        knip       ts-prune                 │
│     │           │             │             │                  │
│     ▼           ▼             ▼             ▼                  │
│  Orphans    Import       Unused        Unused                  │
│  Hot files   graph        code        exports                  │
│     │           │             │             │                  │
│     └─────┬─────┴─────────────┴─────────────┘                  │
│           ▼                                                     │
│  ┌─────────────────┐                                           │
│  │ Combine Results │                                           │
│  └────────┬────────┘                                           │
│           ▼                                                     │
│  CONTEXT.yaml + DECA_BASELINE.json                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Tool Detection

DECA automatically detects which tools are installed:

```bash
$ deca tools

Analysis Tools Status:
  ✓ dependency-cruiser (installed)
  ✓ madge (installed)
  ✓ knip (installed)
  ✗ ts-prune (not installed)

Run 'deca tools --install' to install missing tools.
```

### Graceful Degradation

If tools aren't installed, DECA falls back to built-in analysis:

| Tool Missing | Fallback |
|--------------|----------|
| madge | Built-in reverse dependency graph |
| depcruise | Built-in import extraction |
| knip | Skip unused code detection |
| ts-prune | Skip TypeScript export analysis |

---

## npm Scripts

Add these to your `package.json`:

```json
{
  "scripts": {
    "deca:reconcile": "deca reconcile",
    "deca:verify": "deca reconcile --strict",
    "deca:audit": "deca audit",
    
    "analyze": "npm run analyze:circular && npm run analyze:deps && npm run analyze:unused",
    "analyze:deps": "depcruise --config .dependency-cruiser.js --output-type err src/",
    "analyze:circular": "madge --circular src/",
    "analyze:orphans": "madge --orphans src/",
    "analyze:unused": "knip"
  }
}
```

---

## CI/CD Integration

### GitHub Actions

```yaml
name: DECA + Analysis
on: [pull_request]

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Install DECA + tools
        run: |
          npm ci --prefix deca-extension
          npm run --prefix deca-extension cli:build
          npm install -g ./deca-extension
          deca tools --install
      
      - name: DECA Reconcile
        run: deca reconcile --strict
      
      - name: Security Audit
        run: deca audit --fail-on critical
```

### Execution Order (Fast → Slow)

1. **Fast checks** (< 5s):
   - `madge --circular`
   - `depcruise --output-type err`

2. **Thorough checks** (< 30s):
   - `knip`
   - `ts-prune`
   - `deca audit`

3. **Full verification**:
   - `deca reconcile --strict`

---

## Troubleshooting

### "Command not found: depcruise"

```bash
npm install -D dependency-cruiser
# or
deca tools --install
```

### "madge --circular hangs"

Large codebases may need configuration:

```bash
npx madge --circular --no-spinner src/
```

### "knip reports false positives"

Configure entry points in `knip.json`:

```json
{
  "entry": ["src/index.ts", "src/pages/**/*.tsx"],
  "ignore": ["**/*.d.ts"]
}
```

### "Tools disagree with DECA"

DECA prioritizes its own AST analysis. Tool results are supplementary:

```bash
# Force DECA to use only built-in analysis
deca reconcile  # (tools enhance, not replace)
```

---

## Performance Tips

| Tip | Impact |
|-----|--------|
| Add `node_modules` to exclude | Prevents scanning dependencies |
| Use `.gitignore` patterns | Reduces file count |
| Run tools in parallel | CI speedup |
| Cache analysis results | Local dev speedup |

---

*Tools provide data. DECA provides verification.*
