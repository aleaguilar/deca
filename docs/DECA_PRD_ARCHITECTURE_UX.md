# PRD: DECA Architecture + UX Fixes

Status: Draft
Owner: DECA Core
Date: 2026-01-20

## 1) Background

DECA currently runs a set of architecture and hygiene checks (e.g., manifest
validation, dependency analysis, unused code checks). The output is accurate
but not actionable: users receive lists of violations without guided fixes,
setup diagnostics, or a consistent troubleshooting experience.

This PRD defines improvements to DECA tooling and UX to make findings
actionable, repeatable, and easier to adopt.

## 2) Problem Statement

Users receive large, unprioritized lists of issues. The system lacks:
- fix suggestions and prompts
- setup and environment diagnostics
- standardized output suitable for handoff or automation

## 3) Goals

- Provide actionable fix suggestions alongside findings.
- Provide a formal, machine-readable "fixes report" output.
- Add setup diagnostics and an installation/compatibility check flow.
- Standardize output for both CLI and CI.

## 4) Non-Goals

- Fully automated code modifications.
- Replacing existing lint or static analysis tools.
- Deep IDE integration (out of scope for this PRD).

## 5) Users and Use Cases

Primary users:
- CI pipelines
- Project maintainers
- Onboarding developers

Key use cases:
- Run DECA once and receive a prioritized fixes report.
- Identify missing dependencies, misconfiguration, or tool version problems.
- Generate a report that can be handed off to another engineer.

## 6) Functional Requirements

### 6.1 Fix Suggestions

Each issue must include:
- Summary
- Root cause guess
- Suggested fix
- Command or file path reference
- Severity and confidence

Examples:
- "Routes import service instead of controller"
- "Unlisted dependency detected in file X"
- "Madge processed 0 files; missing TypeScript config"

### 6.2 Fixes Report Output

Provide a new output mode:
- `deca report --format md` (human-friendly)
- `deca report --format json` (machine-readable)
- `deca report --format sarif` (optional future)

### 6.3 Diagnostics and Setup Checks

Add a diagnostic command:
- `deca doctor`

Checks:
- Tool availability (madge/depcruise/knip/ts-node)
- Node and npm versions
- tsconfig presence and path correctness
- Project root detection
- Workspace-specific configuration validation

### 6.4 Guided Output

Add optional prompt mode:
- `deca report --prompt`
- provides the exact fix prompt for a human or agent

## 7) UX and Output Format

### 7.1 CLI UX

Commands:
- `deca report` (new)
- `deca doctor` (new)

Common flags:
- `--format md|json`
- `--severity info|warn|error`
- `--include-fixes`
- `--prompt`

### 7.2 Sample "Fixes Report" Output (Markdown)

```
# DECA Fixes Report

## Summary
- 76 route boundary violations (info)
- 9 unused dependencies (warn)
- 3 setup issues (error)

## Fixes

### [info] Route boundary violation
File: backend/src/notification-api/ops-notification.routes.ts
Issue: Route imports service directly.
Suggested fix: Move logic into controller; route should call controller only.
Confidence: high

### [warn] Unused dependency
File: backend/package.json
Issue: `cookie-parser` is declared but unused.
Suggested fix: Remove dependency or add usage.
Confidence: medium

### [error] Madge processed 0 files
Issue: Madge did not resolve TypeScript files.
Suggested fix: Use `--extensions ts,tsx --ts-config backend/tsconfig.json`.
Confidence: high
```

### 7.3 Sample "Fixes Report" Output (JSON)

```
{
  "summary": {
    "total": 88,
    "bySeverity": { "error": 3, "warn": 9, "info": 76 }
  },
  "items": [
    {
      "id": "routes-import-controllers",
      "severity": "info",
      "file": "backend/src/notification-api/ops-notification.routes.ts",
      "message": "Route imports service directly",
      "suggestion": "Move logic into controller; route should call controller only",
      "confidence": "high"
    }
  ]
}
```

## 8) Architecture and Tooling Changes

- Add a report aggregator that merges outputs from:
  - depcruise
  - knip
  - madge
  - DECA internal manifest checks
- Implement a rules-to-fix mapping table
- Add standardized severity levels

## 9) Success Metrics

- 50% reduction in time-to-action for first-time users
- 80% of users can produce a fixes report without manual setup
- Fewer "processed 0 files" errors in madge runs

## 10) Risks and Mitigations

- False positives could erode trust.
  - Mitigation: Add confidence score and "verify" hints.
- Tool output changes might break parsing.
  - Mitigation: Pin tool versions and add integration tests.

## 11) Open Questions

- Do we include auto-fix in v1 (apply patch), or only suggestions?
- Should "prompt" output be optimized for LLMs or for humans?
- Do we ship SARIF output in v1?

## 12) Milestones

1. Diagnostic framework (`deca doctor`)
2. Report aggregator (JSON + MD)
3. Fix suggestion mapping
4. CLI UX polish and docs update
