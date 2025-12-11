# Example: React/Vite Frontend

This example shows how to apply Accounting-Based Coding to a React frontend built with Vite.

## Typical Frontend Structure

```
frontend/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── pages/
│   │   ├── DashboardPage.tsx
│   │   ├── CustomersPage.tsx
│   │   ├── ShipmentsPage.tsx
│   │   ├── pricing/
│   │   │   ├── PricingDashboardPage.tsx
│   │   │   ├── QuoteGeneratorPage.tsx
│   │   │   └── CONTEXT.yaml         ← Feature group manifest
│   │   └── CONTEXT.yaml              ← Page manifest
│   ├── components/
│   │   ├── ui/
│   │   │   ├── DataTable.tsx
│   │   │   ├── Button.tsx
│   │   │   └── index.ts
│   │   ├── sandbox/
│   │   └── errors/
│   ├── stores/
│   │   └── authStore.ts
│   └── lib/
│       ├── api.ts
│       └── pricingApi.ts
├── CODEBASE_INDEX.yaml               ← Master index
└── package.json
```

## Manifest Organization

For React frontends, you can organize manifests in two ways:

### Option 1: Per-Page Manifests (Simple Apps)

```
src/pages/
├── DashboardPage.tsx
├── CONTEXT.yaml           ← One manifest per page
├── CustomersPage.tsx
└── ShipmentsPage.tsx
```

### Option 2: Feature Group Manifests (Complex Apps)

```
src/pages/
├── pricing/
│   ├── PricingDashboardPage.tsx
│   ├── QuoteGeneratorPage.tsx
│   ├── QuoteHistoryPage.tsx
│   └── CONTEXT.yaml       ← One manifest for pricing feature
├── analytics/
│   ├── AnalyticsPage.tsx
│   ├── ReportsPage.tsx
│   └── CONTEXT.yaml       ← One manifest for analytics feature
```

## React-Specific Patterns

### 1. Component Dependencies

```yaml
dependencies:
  components:
    - path: src/components/ui/DataTable.tsx
      exports_used: [DataTable, Column, SortConfig]
    - path: src/components/ui/StatCard.tsx
      exports_used: [StatCard]
```

### 2. Hooks

```yaml
dependencies:
  hooks:
    - path: src/components/errors/useErrorHandler.ts
      exports_used: [useErrorHandler]
    - path: src/components/sandbox/useSandboxDetection.tsx
      exports_used: [useSandboxDetection]
```

### 3. Stores (Zustand/Redux)

```yaml
dependencies:
  stores:
    - path: src/stores/authStore.ts
      exports_used: [useAuthStore, AuthState]
      state_slices: [user, token, isAuthenticated]
```

### 4. API Clients

```yaml
dependencies:
  api:
    - path: src/lib/api.ts
      exports_used: [apiClient, handleApiError]
    - path: src/lib/pricingApi.ts
      exports_used: [getPricing, createQuote]
```

### 5. Backend API Calls

Track which endpoints the page calls:

```yaml
backend:
  api_calls:
    - endpoint: GET /api/v1/customers
      used_in: CustomersPage.tsx
      purpose: "List customers"
    - endpoint: POST /api/v1/customers
      used_in: CustomersPage.tsx
      purpose: "Create customer"
```

## Using with AI Agents

### Before AI works on a page:

```bash
npx ts-node abc/ai-context.ts --page src/pages/CustomersPage.tsx > .ai-context.md
```

### System prompt for frontend work:

```markdown
You are working on **CustomersPage.tsx**.

## Component Architecture
- Pages: Route-level components with data fetching
- Components: Reusable UI elements
- Hooks: Shared logic
- Stores: Global state
- Lib: API clients and utilities

## Files You MAY MODIFY
- src/pages/CustomersPage.tsx

## Files You MAY READ
- src/components/ui/**
- src/components/errors/**
- src/stores/**
- src/lib/**

## FORBIDDEN
- src/pages/*.tsx (other pages)
- src/App.tsx
- src/main.tsx

## When Adding New Components
If you need a new shared component, say:
"REQUIRES_MANIFEST_UPDATE: I need to create src/components/customers/CustomerCard.tsx"
```

## See Also

- `CONTEXT.yaml` - Full page manifest example
- `CODEBASE_INDEX.yaml` - Master index with component mappings
