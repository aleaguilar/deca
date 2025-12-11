# Example: Node.js/Express API Backend

This example shows how to apply Accounting-Based Coding to a Node.js/Express API with a modular structure.

## Typical Backend Structure

```
backend/
├── src/
│   ├── index.ts                    # Entry point
│   ├── middleware/                 # Express middleware
│   │   ├── auth.middleware.ts
│   │   ├── error-handler.middleware.ts
│   │   └── rate-limit.middleware.ts
│   ├── pricing-api/                # Feature module
│   │   ├── index.ts
│   │   ├── pricing.controller.ts
│   │   ├── pricing.service.ts
│   │   ├── pricing.routes.ts
│   │   ├── pricing.types.ts
│   │   └── CONTEXT.yaml           ← Module manifest
│   ├── shipment-api/               # Another module
│   │   ├── shipment.controller.ts
│   │   ├── shipment.service.ts
│   │   └── CONTEXT.yaml
│   ├── user-api/
│   ├── config/
│   ├── utils/
│   └── types/
├── CODEBASE_INDEX.yaml            ← Master index
└── package.json
```

## Key Difference from Frontend

In backend APIs, manifests are organized by **feature module** rather than by page:

| Frontend | Backend |
|----------|---------|
| Per page/route | Per API module |
| UI components | Services |
| Hooks | Middleware |
| Stores | Config/Database |

## Module-Level CONTEXT.yaml

Each API module gets its own manifest:

```yaml
# src/pricing-api/CONTEXT.yaml

meta:
  module: pricing-api
  description: "Pricing calculations, quotes, and FX rates"
  entry_point: src/pricing-api/index.ts

dependencies:
  internal:
    controllers:
      - path: src/pricing-api/pricing.controller.ts
    services:
      - path: src/pricing-api/pricing-calculation.service.ts
      - path: src/pricing-api/pricing-quote.service.ts
      - path: src/pricing-api/pricing-fx.service.ts
    routes:
      - path: src/pricing-api/pricing.routes.ts
    types:
      - path: src/pricing-api/pricing.types.ts
  
  shared:
    middleware:
      - path: src/middleware/auth.middleware.ts
      - path: src/middleware/rate-limit.middleware.ts
    utils:
      - path: src/utils/pagination.util.ts
      - path: src/utils/validation.util.ts
    config:
      - path: src/config/database.ts
      - path: src/config/redis.ts
    types:
      - path: src/types/error.types.ts

backend:
  database:
    tables:
      - name: pricing_rules
        operations: [select, insert, update]
      - name: quotes
        operations: [select, insert]
      - name: fx_rates
        operations: [select]
    redis:
      - key_pattern: "pricing:cache:*"
        operations: [get, set, del]
        ttl: 3600
  
  external_apis:
    - name: currency-api
      purpose: "FX rate fetching"

permissions:
  allowed_to_modify:
    - src/pricing-api/**
  allowed_to_read:
    - src/middleware/**
    - src/utils/**
    - src/config/**
    - src/types/**
  forbidden:
    - src/auth/**
    - src/user-api/**
    - "*.config.*"
    - ".env*"

constraints:
  forbidden_imports:
    - pattern: "src/user-api/*"
      reason: "Pricing cannot depend on user module directly"
    - pattern: "src/customer-api/*"
      reason: "Use shared types, not direct imports"
```

## Backend-Specific Patterns

### 1. Service Dependencies

Track which services call other services:

```yaml
dependencies:
  services:
    - path: src/pricing-api/pricing-calculation.service.ts
      calls:
        - src/pricing-api/pricing-fx.service.ts
        - src/utils/tax-calculation.util.ts
```

### 2. Database Access

Track table usage per module:

```yaml
backend:
  database:
    tables:
      - name: pricing_rules
        operations: [select, insert, update, delete]
        accessed_by:
          - pricing-calculation.service.ts
          - pricing-import.service.ts
```

### 3. External API Calls

Track external dependencies:

```yaml
backend:
  external_apis:
    - name: stripe
      endpoints_used:
        - /v1/prices
        - /v1/subscriptions
      accessed_by:
        - billing.service.ts
```

### 4. Redis/Cache Keys

Track cache key patterns:

```yaml
backend:
  redis:
    - key_pattern: "pricing:quote:{quote_id}"
      operations: [get, set]
      ttl: 86400
    - key_pattern: "pricing:fx:{currency_pair}"
      operations: [get, set]
      ttl: 3600
```

## Using with AI Agents

### Before AI works on a module:

```bash
npx ts-node abc/ai-context.ts --module pricing-api > .ai-context.md
```

### System prompt for backend work:

```markdown
You are working on the **pricing-api** module.

## Module Structure
- Controller: HTTP request handling
- Services: Business logic (unit testable)
- Routes: Express route definitions
- Types: TypeScript interfaces

## Architectural Rules
1. Services should not import controllers
2. Controllers should not contain business logic
3. Use dependency injection for testability
4. All database access goes through services

## Files You MAY MODIFY
- src/pricing-api/**

## Files You MAY READ
- src/middleware/**
- src/utils/**
- src/config/**
- src/types/**

## FORBIDDEN
- src/auth/** (security boundary)
- Direct database queries in controllers
```

## See Also

- `CONTEXT.yaml` - Full module manifest example
- `CODEBASE_INDEX.yaml` - Master index with module mappings
