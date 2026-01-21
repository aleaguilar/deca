<!-- AUTO-GENERATED FILE: DO NOT EDIT BY HAND -->
<!-- Generated: 2026-01-19T02:32:15.418Z -->

## Vision (Human)

- DECA is a non-technical person’s answer to AI-agent drift: **AI writes, DECA audits**.
- Core MOAT: **non-AI deterministic verification** (reconcile/verify) + **enforced workflow**.
- This System Map covers **the DECA repo only** and is generated from registries to prevent drift.

## System Map (Generated)

### CLI Surface

- **Commands** (31):
  - `analyze`
  - `audit`
  - `baseline`
  - `checklist`
  - `ci`
  - `discard`
  - `end`
  - `field-impact`
  - `framework`
  - `hooks`
  - `impact`
  - `init`
  - `install`
  - `ledger`
  - `log`
  - `map`
  - `merge`
  - `new`
  - `recipe`
  - `reconcile`
  - `review`
  - `run`
  - `sandbox`
  - `start`
  - `status`
  - `system-map`
  - `task`
  - `tools`
  - `uninstall`
  - `update`
  - `workflow`

### Recipes (Built-in)

- **`ci`**: CI pipeline: strict reconcile and audit
  - Commands: `reconcile --strict → audit`
- **`evening`**: End your day: strict reconcile, close session
  - Commands: `reconcile --strict → end`
- **`full`**: Full check: reconcile, audit, and status
  - Commands: `reconcile → audit → status`
- **`morning`**: Start your day: begin session, check state, run audit
  - Commands: `start → reconcile → audit`
- **`quick`**: Quick check: status and reconcile
  - Commands: `status → reconcile`

### Audit Rules Registry

- **Rules** (51):
  - `SQL-001` — `sql-injection/string-concat` (security/critical)
  - `SQL-002` — `sql-injection/template-literal` (security/critical)
  - `SQL-003` — `sql-injection/raw-query` (security/warning)
  - `SQL-004` — `sql-injection/dynamic-table` (security/critical)
  - `SQL-005` — `sql-injection/order-by` (security/warning)
  - `OWASP-A02-001` — `crypto/weak-hash` (security/critical)
  - `OWASP-A02-002` — `crypto/weak-cipher` (security/critical)
  - `OWASP-A02-003` — `crypto/hardcoded-key` (security/critical)
  - `OWASP-A05-001` — `config/cors-wildcard` (security/warning)
  - `OWASP-A05-002` — `config/debug-enabled` (security/warning)
  - `OWASP-A07-001` — `auth/plaintext-password` (security/critical)
  - `OWASP-A07-002` — `auth/jwt-none-algorithm` (security/critical)
  - `OWASP-A09-001` — `logging/sensitive-data` (security/warning)
  - `OWASP-A09-002` — `logging/no-error-handling` (security/info)
  - `OWASP-A03-001` — `injection/dangerous-html` (security/critical)
  - `OWASP-A03-002` — `injection/command-execution` (security/critical)
  - `OWASP-A03-003` — `injection/eval-usage` (security/critical)
  - `MOD-001` — `modularization/large-file` (maintainability/warning)
  - `MOD-002` — `modularization/large-function` (maintainability/warning)
  - `MOD-003` — `modularization/too-many-imports` (maintainability/info)
  - `MOD-004` — `modularization/deep-nesting` (maintainability/warning)
  - `MOD-005` — `modularization/no-default-export` (maintainability/info)
  - `MOD-006` — `modularization/magic-numbers` (maintainability/info)
  - `MOD-007` — `modularization/todo-fixme` (maintainability/info)
  - `SEC-001` — `command-injection/execSync-interpolation` (security/critical)
  - `SEC-002` — `command-injection/exec-interpolation` (security/critical)
  - `SEC-003` — `command-injection/shell-true` (security/warning)
  - `SEC-010` — `path-traversal/join-user-input` (security/critical)
  - `SEC-011` — `path-traversal/fs-user-input` (security/warning)
  - `SEC-020` — `crypto/insecure-random` (security/warning)
  - `SEC-030` — `data-exposure/hardcoded-secret` (security/critical)
  - `SEC-031` — `data-exposure/console-sensitive` (security/warning)
  - `SEC-040` — `prototype-pollution/object-merge` (security/warning)
  - `SEC-050` — `deserialization/json-parse-unsafe` (security/warning)
  - `SEC-060` — `redos/user-regex` (security/critical)
  - `SEC-070` — `timing/string-compare-secret` (security/warning)
  - `SEC-HDR-001` — `security/missing-helmet` (security/warning)
  - `SEC-HDR-002` — `security/cors-wildcard` (security/critical)
  - `SEC-HDR-003` — `security/missing-csp` (security/warning)
  - `SEC-HDR-004` — `security/insecure-cookies` (security/warning)
  - `SEC-HDR-005` — `security/clickjacking-vulnerable` (security/warning)
  - `SEC-HDR-006` — `security/missing-rate-limiting` (security/info)
  - `SEC-HDR-007` — `security/exposed-server-info` (security/info)
  - `DB-SEC-001` — `database/hardcoded-credentials` (security/critical)
  - `DB-SEC-002` — `database/missing-ssl` (security/warning)
  - `DB-SEC-003` — `database/credentials-in-logs` (security/critical)
  - `DB-SEC-004` — `database/missing-connection-pool` (security/info)
  - `DB-SEC-005` — `database/exposed-error-details` (security/warning)
  - `DB-SEC-006` — `database/env-file-committed` (security/critical)
  - `DB-SEC-007` — `database/supabase-anon-key-exposure` (security/warning)
  - `DB-SEC-008` — `database/prisma-raw-query` (security/warning)

### Evidence & Artifacts

- **Baseline**: `DECA_BASELINE.json` (signed snapshot + coverage + tool metadata)
- **Manifests**: `CONTEXT.yaml` (per-directory module manifests)
- **Sessions**: `.deca/session/current.json` (active session context)
- **Evidence ledger**: `.deca/ledger/items/<workItemId>/ledger.json`
- **Evidence schemas**:
  - `src/ledger/schemas/ledger.schema.json`
  - `src/ledger/schemas/ai-review.schema.json`
  - `src/ledger/schemas/deploy-log.schema.json`

### Tool Integrations

- **Tool adapters** (by file):
  - `src/tools/depcruiser.ts`
  - `src/tools/index.ts`
  - `src/tools/knip.ts`
  - `src/tools/madge.ts`
  - `src/tools/runner.ts`
  - `src/tools/ts-prune.ts`
  - `src/tools/ts-visitor.ts`
  - `src/tools/types.ts`

### Notes for Maintainers

- This file is generated to prevent documentation drift. Update registries/code, then regenerate.
- Regenerate: `deca system-map`
