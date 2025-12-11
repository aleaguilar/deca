# Example: Next.js + Supabase Integration

This example shows how to integrate Accounting-Based Coding into a Next.js app with Supabase backend.

## Setup

1. Copy the `src/` folder to your project as `abc/`
2. Copy the templates to your project root
3. Install dependencies
4. Generate initial manifests

```bash
# From your project root
cp -r path/to/accounting-based-coding/src ./abc
cp path/to/accounting-based-coding/templates/* ./

# Install
npm install -D dependency-cruiser knip madge ts-prune @ast-grep/cli
npm install -D @typescript-eslint/parser yaml chalk minimatch

# Generate manifests
npx ts-node abc/manifest-generator.ts
```

## Project Structure

```
your-next-app/
├── src/
│   └── app/
│       ├── dashboard/
│       │   ├── page.tsx
│       │   └── CONTEXT.yaml      ← Generated manifest
│       ├── products/
│       │   ├── page.tsx
│       │   └── CONTEXT.yaml
│       └── orders/
│           ├── page.tsx
│           └── CONTEXT.yaml
├── supabase/
│   ├── functions/
│   └── migrations/
├── abc/                          ← The ABC scripts
├── CODEBASE_INDEX.yaml           ← Master index
├── .dependency-cruiser.js
├── knip.json
└── package.json
```

## Workflow

### Before AI Works on a Page

```bash
# Extract context for the orders page
npx ts-node abc/ai-context.ts --page /orders > .ai-context.md

# This generates a complete context file with:
# - All relevant file contents
# - Database schema for referenced tables
# - Edge function signatures
# - Permission boundaries
```

### After AI Finishes

```bash
# Verify the work
npx ts-node abc/verify-ai-work.ts --page /orders

# If it passes, regenerate manifests
npx ts-node abc/manifest-generator.ts

# Commit everything
git add .
git commit -m "feat(orders): [description]"
```

## Example CONTEXT.yaml

See `CONTEXT.yaml` in this folder for a real-world example based on an orders page with Supabase integration.
