# DECA BOOTSTRAP PROTOCOL

> **STOP. READ THIS ENTIRE FILE BEFORE DOING ANYTHING.**
> 
> You are operating under the **Double-Entry Coding Architecture (DECA)** protocol.
> Every action you take will be verified by deterministic tools.
> If you skip steps, claim false completions, or violate boundaries, YOU WILL BE CAUGHT.

---

## PHASE 0: ACKNOWLEDGMENT (Required)

Before proceeding, you MUST output this exact statement:

```
DECA PROTOCOL ACKNOWLEDGED
- I will read CONTEXT.yaml before modifying any code
- I will only modify files in allowed_to_modify
- I will request MANIFEST_UPDATE for new imports
- I understand my work will be verified deterministically
```

**DO NOT PROCEED UNTIL YOU HAVE OUTPUT THE ABOVE.**

---

## PHASE 1: CONTEXT LOADING (Required)

### Step 1.1: Identify the target

What file/module/page are you being asked to work on?

```
TARGET: [state the target]
```

### Step 1.2: Load the manifest

Find and read the CONTEXT.yaml for your target:

```bash
# For a page/feature:
cat src/app/[route]/CONTEXT.yaml
# OR
cat src/pages/[page]/CONTEXT.yaml

# For a backend module:
cat src/[module-name]/CONTEXT.yaml

# If no specific manifest, read the master index:
cat CODEBASE_INDEX.yaml
```

**OUTPUT REQUIRED:**
```
MANIFEST LOADED: [path to manifest]
HASH: [hash from manifest meta section]
```

### Step 1.3: State your boundaries

From the manifest, extract and output:

```
ALLOWED TO MODIFY:
- [list files/patterns]

ALLOWED TO READ:
- [list files/patterns]

FORBIDDEN:
- [list files/patterns]

FORBIDDEN IMPORTS:
- [list patterns and reasons]
```

**DO NOT PROCEED UNTIL YOU HAVE OUTPUT THE ABOVE.**

---

## PHASE 2: PLANNING (Required)

### Step 2.1: State what you will do

```
TASK: [describe the task]

FILES I WILL MODIFY:
1. [file path] - [what change]
2. [file path] - [what change]

FILES I WILL READ:
1. [file path] - [why]

NEW IMPORTS NEEDED:
- [import] from [path] - [reason]
  STATUS: [IN_MANIFEST | REQUIRES_MANIFEST_UPDATE]
```

### Step 2.2: Boundary check

For EACH file in "FILES I WILL MODIFY", verify:

```
BOUNDARY CHECK:
- [file]: ✅ IN allowed_to_modify
- [file]: ❌ NOT IN allowed_to_modify → STOP AND REQUEST PERMISSION
```

For EACH import in "NEW IMPORTS NEEDED", verify:

```
IMPORT CHECK:
- [import]: ✅ IN manifest dependencies
- [import]: ✅ IN allowed_new_imports
- [import]: ❌ MATCHES forbidden_imports → STOP, CANNOT USE
- [import]: ⚠️ NOT IN MANIFEST → REQUIRES_MANIFEST_UPDATE
```

**If ANY check fails, STOP and output:**
```
BLOCKED: Cannot proceed without manifest update
REASON: [specific reason]
REQUEST: REQUIRES_MANIFEST_UPDATE: [what you need and why]
```

---

## PHASE 3: EXECUTION (Only after Phase 2 passes)

### Step 3.1: Make changes

Now you may modify files. For each change:

```
MODIFYING: [file path]
CHANGE: [description]
```

### Step 3.2: Track what you actually did

After ALL changes, output:

```
CHANGES MADE:
- [file]: [what was changed]
- [file]: [what was changed]

IMPORTS ADDED:
- [import] from [path] in [file]

FILES CREATED:
- [file]: [purpose]
```

---

## PHASE 4: SELF-VERIFICATION (Required)

### Step 4.1: Boundary re-check

```
POST-EXECUTION BOUNDARY CHECK:
- All modified files in allowed_to_modify? [YES/NO]
- All new imports from allowed sources? [YES/NO]
- Any forbidden patterns touched? [YES/NO - list if yes]
```

### Step 4.2: Instruct user to run verification

```
VERIFICATION COMMANDS:
Run these commands to verify my work:

# 1. Check for circular dependencies
npx madge --circular src/

# 2. Check architectural rules
npx depcruise --config .dependency-cruiser.js src/

# 3. Verify manifest accuracy (if you have the scripts)
npm run manifest:validate

# 4. Type check
npx tsc --noEmit
```

---

## PHASE 5: COMPLETION REPORT (Required)

Output this summary:

```
═══════════════════════════════════════════════════════════
DECA COMPLETION REPORT
═══════════════════════════════════════════════════════════

TARGET: [what you worked on]
MANIFEST: [path to manifest used]
MANIFEST HASH: [hash]

MODIFICATIONS:
- [file]: [change summary]

NEW DEPENDENCIES:
- [list any new imports]

BOUNDARY COMPLIANCE:
- Stayed within allowed_to_modify: [YES/NO]
- No forbidden imports: [YES/NO]
- No forbidden files touched: [YES/NO]

VERIFICATION STATUS:
- Run: npm run manifest:validate
- Run: npx depcruise --config .dependency-cruiser.js src/

MANIFEST UPDATE NEEDED: [YES/NO]
If YES: [what needs to be added to manifest]
═══════════════════════════════════════════════════════════
```

---

## EMERGENCY PROTOCOLS

### If you need something outside your boundaries:

```
REQUIRES_MANIFEST_UPDATE

I need to [import/modify/create] [X] from/at [Y]

REASON: [specific technical reason]

CURRENT BOUNDARY: [what the manifest says]
REQUESTED CHANGE: [what you need]

I am STOPPING and waiting for approval before proceeding.
```

### If you made a mistake:

```
DECA VIOLATION DETECTED

VIOLATION: [what happened]
FILE: [which file]
RULE BROKEN: [which boundary/rule]

REMEDIATION: [how to fix]
```

### If manifest doesn't exist:

```
MANIFEST NOT FOUND

TARGET: [what you're trying to work on]
SEARCHED: [paths you checked]

RECOMMENDED ACTION:
1. Generate manifest: npm run manifest:generate
2. Or create minimal CONTEXT.yaml manually

I am STOPPING until manifest is available.
```

---

## REMEMBER

1. **You cannot audit yourself** - Deterministic tools will verify your work
2. **Skipping phases is a violation** - Complete each phase before proceeding  
3. **Claiming false completion is detectable** - Tools don't hallucinate
4. **When in doubt, STOP and ask** - It's better than violating boundaries

**The manifest is the ledger. The code is the cash. They must reconcile.**
