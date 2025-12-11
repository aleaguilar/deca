# Tool Stack

## Quick Reference

| Tool | Purpose | Command |
|------|---------|---------|
| **dependency-cruiser** | Import rules | `npx depcruise --output-type err src/` |
| **madge** | Circular deps | `npx madge --circular src/` |
| **knip** | Unused code | `npx knip` |
| **ts-prune** | TS exports | `npx ts-prune` |
| **ast-grep** | Patterns | `npx sg scan` |

---

## Installation

```bash
npm install -D dependency-cruiser knip madge ts-prune @ast-grep/cli
```

---

## dependency-cruiser

**Purpose:** Trace imports and enforce architectural rules.

### Configuration

See `templates/dependency-cruiser.js` for full config.

Key rules:
- No circular dependencies
- Pages can't import other pages
- Components can't import pages
- No legacy imports
- Admin isolation
- No DB in components

### Usage

```bash
npx depcruise --config .dependency-cruiser.js --output-type err src/
npx depcruise --output-type json src/ > deps.json  # For manifests
npx depcruise --output-type dot src/ | dot -T svg > deps.svg  # Visual
```

---

## madge

**Purpose:** Fast circular detection.

### Usage

```bash
npx madge --circular src/           # Find cycles
npx madge --circular --json src/    # JSON output
npx madge --orphans src/            # Find orphans
npx madge --depends src/Button.tsx src/  # Reverse deps
npx madge --image graph.svg src/    # Visual
```

---

## knip

**Purpose:** Find unused code.

### Configuration

See `templates/knip.json`.

### Usage

```bash
npx knip                    # Find unused
npx knip --reporter json    # JSON output
npx knip --fix              # Auto-remove
```

---

## ts-prune

**Purpose:** TypeScript-specific unused exports.

### Usage

```bash
npx ts-prune
npx ts-prune -p tsconfig.json
```

---

## ast-grep

**Purpose:** Structural pattern search with custom rules.

### Configuration

ast-grep requires a configuration file (`sgconfig.yml`) and rules in `.ast-grep/rules/`:

```yaml
# sgconfig.yml
ruleDirs:
  - .ast-grep/rules
```

### Creating Rules

Rules are YAML files in `.ast-grep/rules/`:

```yaml
# .ast-grep/rules/no-console-log.yml
id: no-console-log
message: "Remove console.log before committing"
severity: warning
language: typescript
rule:
  pattern: console.log($$$ARGS)
files:
  - "src/**/*.ts"
ignores:
  - "**/*.test.ts"
```

### Included Rules

| Rule | Severity | Purpose |
|------|----------|---------|
| `no-supabase-in-components` | error | No direct DB in React components |
| `no-direct-fetch` | warning | Use API client, not raw fetch |
| `no-console-log` | warning | Remove debug logs |
| `no-service-imports-controller` | error | Services can't import controllers |
| `no-hardcoded-secrets` | error | No API keys in code |
| `no-db-in-routes` | error | Routes delegate to services |

### Usage

```bash
# Run all rules
npx sg scan --config sgconfig.yml

# JSON output
npx sg scan --config sgconfig.yml --json

# Test a specific pattern
npx sg -p 'console.log($$$)' src/

# Interactive mode
npx sg scan --interactive
```

---

## npm Scripts

```json
{
  "scripts": {
    "analyze": "npm run analyze:circular && npm run analyze:deps",
    "analyze:deps": "depcruise --config .dependency-cruiser.js --output-type err src/",
    "analyze:circular": "madge --circular src/",
    "analyze:orphans": "madge --orphans src/",
    "analyze:unused": "knip"
  }
}
```

---

## CI Order

1. **Fast checks** (< 5s): `madge --circular`, `depcruise --err`
2. **Thorough** (< 30s): `knip`, `ts-prune`, `sg scan`
3. **Reconciliation**: Generate manifest, compare, verify hash
