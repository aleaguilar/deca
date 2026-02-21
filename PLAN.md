# Librarian: Proactive Code Coordination Layer for DECA

## Concept

The Librarian sits between Taskmaster (task assignment) and agent coding. It acts as a **deterministic code registry** — not AI judgment — that prevents duplicate work, enables code reuse, and coordinates parallel agents.

```
Taskmaster assigns tasks
         ↓
  ┌──────────────┐
  │  LIBRARIAN    │ ← Guardian of the baseline/ledger
  │               │
  │  1. Query     │ "I need auth" → exists? reuse it
  │  2. Reserve   │ "I'll build useAuth" → locked for agent 1
  │  3. Wait      │ Agent 2 asks for useAuth → "wait for agent 1"
  │  4. Release   │ Agent 1 done → useAuth now available
  └──────────────┘
         ↓
  Agent codes (only what's needed)
         ↓
  DECA reconcile (unchanged)
```

**Key principle: Proactive maintenance, not reactive repair.**

---

## Architecture

### Where It Lives

| File | Purpose |
|------|---------|
| `deca-extension/src/types/librarian.ts` | Type definitions |
| `deca-extension/src/engine/librarian.ts` | Core engine (deterministic) |
| `deca-extension/src/cli/commands/librarian.ts` | CLI interface |
| `deca-extension/src/DecaEngine.ts` | Facade additions (thin delegations) |
| `deca-extension/src/cli/commands/agent.ts` | Integration point (Step 2.5) |
| `.deca/librarian/registry.json` | Persisted registry state |
| `.deca/librarian/reservations.json` | Active build reservations |

### What The Librarian Knows (Registry)

Built deterministically from existing DECA data — no new scanning needed:

1. **From Scanner** (`scanModules`): All files, their types, imports, exports
2. **From Manifests** (`CONTEXT.yaml`): Export details — functions, components, hooks, types, constants
3. **From Detection** (`detectHotFiles`, `detectOrphanedFiles`): Risk signals
4. **From Baseline** (`DECA_BASELINE.json`): Integrity-verified snapshot

The registry is essentially a **searchable index** of:
```typescript
{
  functions: Map<name, { file, async, params, returnType }>
  components: Map<name, { file, props }>
  hooks: Map<name, { file, params, returns }>
  types: Map<name, { file, kind }>
  constants: Map<name, { file }>
  endpoints: Map<"METHOD /path", { file, handler }>
  tables: Map<tableName, { files[], operations[] }>
}
```

### Reservation System

Like the ledger's `acquireStateLock` pattern but for build coordination:

```typescript
interface Reservation {
  id: string;                    // RES-00001
  agentId: string;               // WI-00042 (work item)
  sessionId: string;             // Session tag
  category: 'function' | 'component' | 'hook' | 'type' | 'endpoint';
  name: string;                  // "useAuth"
  targetFile?: string;           // Where it will be built
  status: 'reserved' | 'building' | 'completed' | 'abandoned';
  reservedAt: string;            // ISO timestamp
  completedAt?: string;
  ttlMinutes: number;            // Auto-abandon if exceeded (default: 60)
}
```

File-based locking prevents concurrent reservation conflicts (same pattern as `ledger.ts:acquireStateLock`).

---

## Implementation Steps

### Step 1: Types (`types/librarian.ts`)

```typescript
// Registry entry types
export interface RegistryEntry {
  name: string;
  file: string;
  category: RegistryCategory;
  metadata: Record<string, unknown>;
  lastVerifiedAt: string;
}

export type RegistryCategory =
  | 'function' | 'component' | 'hook'
  | 'type' | 'constant' | 'endpoint' | 'table';

// Query/Response
export interface LibrarianQuery {
  need: string;              // What the agent needs: "auth", "useAuth", "login form"
  category?: RegistryCategory;  // Optional filter
  agentId: string;           // Which work item is asking
}

export interface LibrarianResponse {
  found: RegistryEntry[];    // Existing code to reuse
  reserved: Reservation[];   // Being built by other agents — WAIT
  buildList: string[];       // Not found, not reserved — BUILD these
}

// Reservation
export interface Reservation { /* as above */ }

// Config
export interface LibrarianConfig {
  enabled: boolean;
  reservationTtlMinutes: number;  // Default: 60
  autoIndex: boolean;             // Rebuild index on query if stale
  staleTtlMinutes: number;        // Max age before re-indexing
}
```

### Step 2: Engine (`engine/librarian.ts`)

Core functions — all deterministic, no AI:

```
buildRegistry(workspacePath)         → Registry
  Reads scanner output + manifests, builds searchable index

queryRegistry(workspacePath, query)  → LibrarianResponse
  Exact + fuzzy name matching across categories
  Checks reservations for conflicts
  Returns: found (reuse) / reserved (wait) / buildList (build)

reserveBuild(workspacePath, opts)    → Reservation
  File-locked write to reservations.json
  Prevents same name being reserved twice

releaseBuild(workspacePath, id)      → void
  Marks reservation as completed
  Updates registry with new entry

abandonStale(workspacePath)          → Reservation[]
  Finds reservations past TTL, marks abandoned

getRegistryStatus(workspacePath)     → RegistryStatus
  Counts, staleness, reservation summary
```

**Matching logic** (deterministic, not AI):
- Exact name match: `useAuth` → finds `useAuth` hook
- Category + name: `component:LoginForm` → finds LoginForm component
- Prefix/suffix: `auth` → finds useAuth, AuthProvider, authService
- Export scan: Checks `extractExportDetails` for function signatures

### Step 3: CLI Command (`cli/commands/librarian.ts`)

```bash
# Query what exists
deca librarian query "auth"
deca librarian query "useAuth" --category hook

# Reserve a build
deca librarian reserve "useAuth" --category hook --agent WI-00042

# Release after building
deca librarian release RES-00001

# Show status
deca librarian status

# Force re-index
deca librarian index
```

### Step 4: Facade (`DecaEngine.ts`)

Add thin delegations:

```typescript
// Librarian
buildLibrarianRegistry(workspacePath: string): LibrarianRegistry
queryLibrarian(workspacePath: string, query: LibrarianQuery): LibrarianResponse
reserveBuild(workspacePath: string, opts: ReserveBuildOptions): Reservation
releaseBuild(workspacePath: string, reservationId: string): void
getLibrarianStatus(workspacePath: string): RegistryStatus
```

### Step 5: Agent Integration (`agent.ts`)

Insert between Step 2 (Session) and Step 3 (Framework verify):

```
━━━ Step 2.5/7: Librarian Check ━━━
  Agent queries: "What exists for this task?"
  Librarian responds:
    - REUSE: These functions/components already exist
    - WAIT: Agent X is building this — poll until ready
    - BUILD: These don't exist yet — reserved for you
```

This is the critical integration point. The agent pipeline becomes:

```
1. Branch
2. Session
2.5. Librarian query + reserve    ← NEW
3. [Agent codes — only builds what's needed]
4. Verify (framework + reconcile)
4.5. Librarian release             ← NEW
5. Commit & Push
6. PR
7. Learn
```

### Step 6: Register in types index + engine index

- Add `export * from './librarian'` to `types/index.ts`
- Add `export * as LibrarianUtils from './librarian'` to `engine/index.ts`

### Step 7: Tests

Key test scenarios:
1. Registry builds correctly from manifests + scanner
2. Query finds exact matches, prefix matches, category-filtered matches
3. Reservation prevents duplicate builds
4. Concurrent reservation uses file lock correctly
5. Stale reservations auto-abandon after TTL
6. Agent pipeline queries librarian before coding
7. Second agent finds first agent's completed builds

---

## What Does NOT Change

- DECA reconcile — still 11 security checks, unchanged
- CONTEXT.yaml format — librarian reads, doesn't write
- Baseline integrity — HMAC-SHA256 validation unchanged
- Ledger system — evidence tracking unchanged
- Taskmaster integration — backward dependencies unchanged

The Librarian is **additive** — a new coordination layer that reads existing DECA data and adds reservation state.

---

## How It Prevents Waste

| Without Librarian | With Librarian |
|-------------------|----------------|
| Agent A builds useAuth | Agent A reserves useAuth, builds it |
| Agent B also builds useAuth | Agent B queries, sees reservation, WAITS |
| Reconcile catches duplicate | No duplicate ever created |
| Time wasted on duplicate + fix | Zero waste — proactive |
| Agent C builds what exists | Agent C finds existing code, REUSES |
| Builds then discovers conflict | Discovers before building |

---

## Parallel Agent Example

```
Agent A: "Build public API"          Agent B: "Build dashboard"
   │                                     │
   ├→ librarian query "api routes"       ├→ librarian query "dashboard"
   │   → nothing found                   │   → nothing found
   │                                     │
   ├→ reserve: createUser endpoint       ├→ reserve: DashboardLayout
   ├→ reserve: authMiddleware            ├→ reserve: useAnalytics
   │                                     │
   ├→ BUILD createUser                   ├→ query "authMiddleware"
   ├→ BUILD authMiddleware               │   → RESERVED by Agent A → WAIT
   │                                     │
   ├→ release: createUser ✓              ├→ [polling...]
   ├→ release: authMiddleware ✓          │
   │                                     ├→ authMiddleware now available → REUSE
   ├→ reconcile → PASS                   ├→ BUILD DashboardLayout
                                         ├→ BUILD useAnalytics
                                         ├→ release all ✓
                                         ├→ reconcile → PASS
```

No conflicts. No duplicates. No build-to-fix.
