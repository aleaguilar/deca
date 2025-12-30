# DECA v0.7.0 Technical Report

**Double-Entry Coding Architecture — Implementation Specification**

---

## Executive Summary

DECA v0.7.0 introduces **DEV_LOG** — a development journal system that provides session continuity for AI-assisted development. This release focuses on enabling AI agents to understand context from previous sessions, document their reasoning, and hand off cleanly to future sessions.

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│                         DECA System v0.7.0                     │
├────────────────────────────────────────────────────────────────┤
│                                                                │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐       │
│  │     CLI      │   │  VS Code Ext │   │   CI/CD      │       │
│  └──────┬───────┘   └──────┬───────┘   └──────┬───────┘       │
│         │                  │                  │                │
│         └─────────┬────────┴─────────┬────────┘                │
│                   ▼                  ▼                         │
│         ┌─────────────────────────────────────┐                │
│         │           DecaEngine                │                │
│         │  ┌─────────────────────────────┐    │                │
│         │  │      DevLogManager          │ ◄──┼── NEW v0.7.0  │
│         │  │  • Session tracking         │    │                │
│         │  │  • Decision records         │    │                │
│         │  │  • Tech debt tracking       │    │                │
│         │  │  • Context generation       │    │                │
│         │  └─────────────────────────────┘    │                │
│         │  ┌─────────────────────────────┐    │                │
│         │  │     ToolIntegration         │    │                │
│         │  │  (dep-cruiser, madge, etc)  │    │                │
│         │  └─────────────────────────────┘    │                │
│         └─────────────────────────────────────┘                │
│                           │                                    │
│                           ▼                                    │
│         ┌─────────────────────────────────────┐                │
│         │           File System               │                │
│         │  • CONTEXT.yaml (manifests)         │                │
│         │  • DEV_LOG.yaml (journals) ◄────────┼── NEW v0.7.0  │
│         │  • DECA_BASELINE.json (ledger)      │                │
│         └─────────────────────────────────────┘                │
│                                                                │
└────────────────────────────────────────────────────────────────┘
```

---

## Component Specifications

### 1. DevLogManager

**Location:** `deca-extension/src/DevLog.ts`

Core class for managing DEV_LOG files:

```typescript
class DevLogManager {
  constructor(workspacePath: string)
  
  // File operations
  getDevLogPath(modulePath: string): string
  exists(modulePath: string): boolean
  read(modulePath: string): DevLog | null
  write(modulePath: string, devLog: DevLog): void
  initialize(modulePath: string, name?: string): DevLog
  
  // Session operations
  generateSessionId(): string  // YYYYMMDD_HHMMSS_XXXX
  addSession(modulePath: string, session: Partial<DevLogSession>): DevLogSession
  updateSession(modulePath: string, sessionId: string, updates: Partial<DevLogSession>): boolean
  getLastSession(modulePath: string): DevLogSession | null
  getSessionContext(modulePath: string): DevLogContext
  
  // Decision operations
  addDecision(modulePath: string, decision: Partial<DevLogDecision>): DevLogDecision
  
  // Tech debt operations
  addDebt(modulePath: string, debt: Partial<DevLogDebt>): DevLogDebt
  resolveDebt(modulePath: string, debtId: string, sessionId: string): boolean
  
  // Roadmap operations
  addRoadmapItem(modulePath: string, item: DevLogRoadmapItem): void
  removeRoadmapItem(modulePath: string, feature: string): boolean
  
  // Discovery
  findAll(): string[]
  findMissingDevLogs(): string[]
  
  // Formatting
  formatForDisplay(devLog: DevLog): string
  formatContextForPrompt(context: DevLogContext, modulePath: string): string
}
```

### 2. DEV_LOG.yaml Schema

**Schema Version:** 1.0.0

```yaml
# DECA Development Log (v1.0.0)
# Generated: 2025-12-29T10:30:00.000Z
#
# This file tracks the development history of this module.
# It provides context for AI agents across sessions.

module:
  path: src/features/auth         # Module directory path
  name: Authentication Module     # Human-readable name
  owner: team-identity            # Optional team/person owner

current_state:
  status: stable                  # stable | in-progress | needs-review | deprecated
  version: "1.2.0"                # Semantic version (optional)
  last_updated: "2025-12-29T10:30:00Z"
  description: |
    Handles user authentication including login, logout,
    session management, and OAuth integrations.

sessions:
  - id: "20251229_103052_A7B2"    # Session ID (YYYYMMDD_HHMMSS_XXXX)
    date: "2025-12-29"            # Date (YYYY-MM-DD)
    category: feature             # Session category
    description: "Add Google OAuth integration"
    agent: claude                 # Which AI agent (optional)
    
    prd:                          # Product Requirements Document
      goal: "Enable users to sign in with Google"
      acceptance_criteria:
        - Google OAuth button on login page
        - Token exchange with backend
        - Session creation after OAuth callback
      affected_modules:
        - src/features/auth
        - src/components/LoginForm
    
    tasks:                        # Tasks from PRD
      - id: TASK-A1B2C3
        title: Add GoogleAuthProvider
        status: complete          # pending | in-progress | complete | blocked
        files_changed:
          - src/features/auth/providers/google.ts
          - src/features/auth/index.ts
    
    reasoning: |                  # Agent's reasoning
      Chose to use NextAuth.js pattern for OAuth because:
      1. It handles token refresh automatically
      2. Consistent with existing session management
      3. Good TypeScript support
    
    handoff_notes: |              # Notes for next session
      - Google OAuth is working but needs Apple OAuth next
      - The callback URL is hardcoded - should use env var
      - Consider adding error boundary around OAuth flow
    
    outcome:                      # Session result
      reconcile_passed: true
      files_added: 1
      files_modified: 2
      tests_passing: true

decisions:                        # Architecture decisions
  - date: "2025-12-20"
    decision: "Use JWT for session tokens instead of database sessions"
    rationale: |
      - Reduces database load
      - Enables stateless scaling
      - Faster verification
    alternatives_considered:
      - Database sessions (rejected: scaling concerns)
      - Redis sessions (rejected: added complexity)
    session_id: "20251220_091500_X9Y8"  # Optional

known_issues:                     # Tech debt / known issues
  - id: DEBT-001
    severity: medium              # low | medium | high | critical
    description: "OAuth callback URL hardcoded"
    added_session: "20251229_103052_A7B2"
    suggested_fix: "Move to NEXT_PUBLIC_OAUTH_CALLBACK env var"
    resolved_session: null        # Set when resolved

roadmap:                          # Future plans
  - priority: high
    feature: "Add Apple OAuth"
    notes: "User feedback requests this"
    category: feature
  - priority: medium
    feature: "Add 2FA support"
    notes: "Security audit recommendation"
```

### 3. Session Category Types

```typescript
type SessionCategory = 
  | 'feature'   // New functionality
  | 'upgrade'   // Improvements to existing code
  | 'debug'     // Bug fixes
  | 'refactor'  // Code restructuring
  | 'fix'       // Quick patches
  | 'plan'      // Architecture planning
  | 'docs';     // Documentation
```

### 4. Session Context Generation

When starting a session, DevLogManager generates context:

```typescript
interface DevLogContext {
  /** Last session's handoff notes */
  handoff_notes?: string;
  /** Unresolved known issues */
  known_issues: DevLogDebt[];
  /** Roadmap items (prioritized) */
  roadmap: DevLogRoadmapItem[];
  /** Decisions from last 30 days */
  recent_decisions: DevLogDecision[];
  /** Total session count */
  session_count: number;
}
```

This context is formatted for AI prompts:

```markdown
## Context from DEV_LOG

Previous sessions: 5

### Handoff Notes from Last Session

- Google OAuth is working but needs Apple OAuth next
- The callback URL is hardcoded - should use env var

### Known Issues

- **DEBT-001** (medium): OAuth callback URL hardcoded
  - Fix: Move to NEXT_PUBLIC_OAUTH_CALLBACK env var

### Roadmap

- [HIGH] Add Apple OAuth
- [MEDIUM] Add 2FA support

### Recent Decisions

- **Use JWT for sessions** (2025-12-20)
  - Rationale: Stateless scaling, reduced DB load
```

---

## CLI Commands

### Log Commands

```bash
# Show DEV_LOG for a module
deca log show <path>
deca log show src/features/auth

# Show all DEV_LOGs
deca log show --all

# Initialize DEV_LOG for a module
deca log init <path> [--name "Module Name"]
deca log init src/features/auth --name "Auth Module"

# Add architecture decision
deca log decision <decision> --rationale <rationale> [--path <module>]
deca log decision "Use JWT tokens" --rationale "Stateless scaling"

# Add tech debt
deca log debt <description> --severity <level> [--fix <suggestion>] [--path <module>]
deca log debt "Hardcoded URL" --severity medium --fix "Use env var"
```

### Enhanced Session Commands

```bash
# Start session with category
deca session start --category feature --description "Add OAuth"

# Continue from last session
deca session continue

# End session (prompts for handoff notes)
deca session end
```

---

## Integration with DecaEngine

### Session Start Enhancement

```typescript
// Enhanced session start with DEV_LOG integration
async startSession(
  workspacePath: string,
  options: {
    description?: string;
    category?: SessionCategory;
    sandbox?: boolean;
    agent?: string;
  }
): Promise<SessionInfo> {
  // 1. Generate session ID
  const sessionId = this.generateSessionId();
  
  // 2. Find affected modules from description
  const affectedModules = this.analyzeAffectedModules(options.description);
  
  // 3. Load DEV_LOG context for each module
  const devLogManager = new DevLogManager(workspacePath);
  const contexts: Map<string, DevLogContext> = new Map();
  
  for (const modulePath of affectedModules) {
    const context = devLogManager.getSessionContext(modulePath);
    contexts.set(modulePath, context);
  }
  
  // 4. Create session entry in DEV_LOG
  for (const modulePath of affectedModules) {
    devLogManager.addSession(modulePath, {
      category: options.category || 'feature',
      description: options.description || 'No description',
      agent: options.agent
    });
  }
  
  // 5. Generate enhanced session prompt
  const prompt = this.generateEnhancedPrompt(sessionId, contexts);
  
  // 6. Continue with existing session logic...
  return { id: sessionId, prompt, ... };
}
```

### Session End Enhancement

```typescript
async endSession(
  workspacePath: string,
  handoffNotes?: string,
  reasoning?: string
): Promise<SessionEndResult> {
  // 1. Run reconcile
  const reconcileResult = await this.reconcile(workspacePath);
  
  // 2. Calculate changes
  const changes = this.calculateSessionChanges(workspacePath);
  
  // 3. Update DEV_LOG for affected modules
  const devLogManager = new DevLogManager(workspacePath);
  const session = this.loadCurrentSession(workspacePath);
  
  for (const modulePath of session.affectedModules) {
    devLogManager.updateSession(modulePath, session.id, {
      handoff_notes: handoffNotes,
      reasoning: reasoning,
      outcome: {
        reconcile_passed: reconcileResult.passed,
        files_added: changes.added.length,
        files_modified: changes.modified.length
      }
    });
  }
  
  // 4. Continue with existing end logic...
  return { ... };
}
```

---

## Reconcile Integration

DEV_LOG checks added to reconcile:

| Check | Type | Description |
|-------|------|-------------|
| `devlog_missing` | warning | CONTEXT.yaml exists but no DEV_LOG.yaml |
| `devlog_stale` | warning | DEV_LOG not updated in X days |
| `session_incomplete` | warning | Session started but no handoff_notes |
| `unresolved_critical_debt` | warning | Critical tech debt unresolved |

```typescript
// In reconcile():
if (config.devLogChecks?.enabled !== false) {
  const devLogManager = new DevLogManager(workspacePath);
  const missing = devLogManager.findMissingDevLogs();
  
  for (const modulePath of missing) {
    warnings.push(`DEV_LOG missing: ${modulePath} — FIX: Run 'deca log init ${modulePath}'`);
  }
}
```

---

## File System Layout

```
project/
├── DECA_BASELINE.json        # Ledger (signed snapshot)
├── .deca_baseline.sha256     # Integrity seal
├── .deca_audit.log           # Operation history
├── .deca_session.json        # Active session (if any)
├── .deca_sessions.log        # Session history
├── AGENT.md                  # AI instructions (updated)
├── .cursorrules              # Appended with DECA protocol
├── deca.config.json          # User config (optional)
└── src/
    ├── CONTEXT.yaml          # Manifest for src/
    ├── DEV_LOG.yaml          # Development log for src/ ← NEW
    ├── features/
    │   └── auth/
    │       ├── CONTEXT.yaml  # Manifest for auth/
    │       └── DEV_LOG.yaml  # Development log for auth/ ← NEW
    └── components/
        ├── CONTEXT.yaml
        └── DEV_LOG.yaml      # ← NEW
```

---

## Version Constants

```typescript
export const DECA_VERSION = '0.7.0';
export const BASELINE_VERSION_CURRENT = '2.7.0';
export const DEVLOG_VERSION = '1.0.0';
```

---

## Migration Path

### From v0.6.0

```bash
# Update DECA
npm install -g deca-cli@latest

# Initialize DEV_LOG for existing modules
deca log init src --name "Source Module"

# Existing sessions continue to work
# DEV_LOG is additive, not breaking
```

### New Projects

```bash
deca init
# Now also creates DEV_LOG.yaml alongside CONTEXT.yaml
```

---

## Performance Characteristics

| Operation | Typical Time | Notes |
|-----------|--------------|-------|
| `log show` | <100ms | Single file read |
| `log show --all` | 100-500ms | Directory scan |
| `log init` | <50ms | Single file write |
| `log decision` | <50ms | Read + write |
| `log debt` | <50ms | Read + write |
| Session start (enhanced) | 200-500ms | Multiple file reads |
| Session end (enhanced) | 200-500ms | Multiple file writes |

---

## Changelog

### v0.7.0 (Current)
- **DEV_LOG.yaml** — Development journal alongside manifests
- **Session categories** — feature, upgrade, debug, refactor, fix, plan, docs
- **Decision records** — Track architectural decisions with rationale
- **Tech debt tracking** — Known issues with severity and suggested fixes
- **Roadmap** — Future plans prioritized
- **Session context** — Handoff notes, decisions, issues for new sessions
- **CLI commands** — `deca log show`, `deca log init`, `deca log decision`, `deca log debt`

### v0.6.0
- Sandbox mode by default
- `deca start --direct` for non-sandbox
- Fix proposals in warnings
- Simplified CLI (`deca review`, `deca merge`, `deca discard`)

### v0.5.3
- Enhanced manifests (exports, endpoints, database, env vars)
- Tool integration layer
- `deca tools` and `deca analyze` commands

---

## Future Roadmap

- **v0.8.0:** AI-assisted PRD generation from description
- **v0.9.0:** Team collaboration (shared DEV_LOGs)
- **v1.0.0:** Stable API, backward compatibility guarantee

---

*Document Version: 0.7.0*
*Last Updated: 2025-12-29*

