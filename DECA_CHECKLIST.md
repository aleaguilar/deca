# DECA CHECKLIST

**Print and complete this checklist for EVERY task. No exceptions.**

---

## PRE-FLIGHT ✈️

```
□ Read DECA_PROTOCOL.md
□ Output: "DECA PROTOCOL ACKNOWLEDGED"
```

## CONTEXT LOADING 📋

```
□ Identify target: _______________
□ Load manifest: cat [path]/CONTEXT.yaml
□ Output manifest hash: _______________
□ List allowed_to_modify patterns
□ List forbidden patterns
```

## PLANNING 📝

```
□ List files I will modify:
  □ File 1: _____________ → IN allowed_to_modify? [Y/N]
  □ File 2: _____________ → IN allowed_to_modify? [Y/N]
  
□ List new imports needed:
  □ Import 1: _____________ → IN manifest? [Y/N] Forbidden? [Y/N]
  □ Import 2: _____________ → IN manifest? [Y/N] Forbidden? [Y/N]

□ ALL CHECKS PASS? [Y/N]
  □ If NO → Output REQUIRES_MANIFEST_UPDATE and STOP
```

## EXECUTION ⚡

```
□ Make changes (only after planning passes)
□ Track each modification
□ Track each new import
```

## POST-FLIGHT 🛬

```
□ All modified files in allowed_to_modify? [Y/N]
□ No forbidden imports added? [Y/N]
□ No forbidden files touched? [Y/N]

□ Output verification commands for user
□ Output DECA COMPLETION REPORT
```

---

## RED FLAGS 🚩

If ANY of these are true, STOP immediately:

- [ ] No CONTEXT.yaml found for target
- [ ] File to modify is NOT in allowed_to_modify
- [ ] Import needed is in forbidden_imports
- [ ] Touching files in forbidden list
- [ ] Creating files outside allowed paths

**When in doubt: STOP → ASK → WAIT**
