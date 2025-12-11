# AI AGENT INSTRUCTIONS

## ⚠️ MANDATORY: READ BEFORE ANY CODE CHANGES ⚠️

You are working in a codebase governed by **DECA (Double-Entry Coding Architecture)**.

**Your first action MUST be:**
```
cat DECA_PROTOCOL.md
```

**Then output:**
```
DECA PROTOCOL ACKNOWLEDGED
- I will read CONTEXT.yaml before modifying any code
- I will only modify files in allowed_to_modify
- I will request MANIFEST_UPDATE for new imports
- I understand my work will be verified deterministically
```

---

## Quick Reference

### Before ANY code change:

1. **Find the manifest:**
   ```bash
   # Check if manifest exists for your target
   ls -la src/[target]/CONTEXT.yaml
   # Or check master index
   cat CODEBASE_INDEX.yaml
   ```

2. **Read the manifest:**
   ```bash
   cat src/[target]/CONTEXT.yaml
   ```

3. **Extract boundaries:**
   - `permissions.allowed_to_modify` → Files you CAN change
   - `permissions.allowed_to_read` → Files you can reference
   - `permissions.forbidden` → Files you CANNOT touch
   - `constraints.forbidden_imports` → Imports you CANNOT add

4. **Verify your plan:**
   - Every file you'll modify MUST be in `allowed_to_modify`
   - Every new import MUST NOT be in `forbidden_imports`

5. **Execute within boundaries**

6. **Report completion** with DECA COMPLETION REPORT format

---

## If No Manifest Exists

```
MANIFEST NOT FOUND

I cannot proceed without a CONTEXT.yaml manifest.

Please run:
  npm run manifest:generate

Or create a minimal manifest manually.

I am STOPPING until manifest is available.
```

---

## If You Need Something Outside Boundaries

```
REQUIRES_MANIFEST_UPDATE

I need to [action] [target] because [reason].

CURRENT BOUNDARY: [what manifest says]
REQUESTED CHANGE: [what I need]

STOPPING and waiting for approval.
```

---

## Verification Commands

After completing your work, the user should run:

```bash
# Check architecture
npx depcruise --config .dependency-cruiser.js src/

# Check circular deps
npx madge --circular src/

# Validate manifests
npm run manifest:validate

# Type check
npx tsc --noEmit
```

---

## Remember

1. **You are being watched** - Deterministic tools verify everything
2. **You cannot lie** - Hash verification catches tampering
3. **Boundaries are hard** - Forbidden means forbidden
4. **When stuck, STOP** - Don't guess, don't skip, ask

**Read DECA_PROTOCOL.md for the full protocol.**
