# DOC COMPARISON - Phase Index vs System Files

> Comparing PHASE_INDEX.md against SYSTEM_REFERENCE.md and codebase/ folder to find gaps.

---

## Current State

| Source | Focus | Last Updated |
|--------|-------|---------------|
| PHASE_INDEX.md | All 9 phases with changes | 2026-04-13 (fresh) |
| SYSTEM_REFERENCE.md | Tech stack, API, schemas | 2026-04-13 (partial update) |
| codebase/ARCHITECTURE.md | Patterns, layers, data flow | 2026-04-06 |
| codebase/STRUCTURE.md | Directory layout | 2026-04-06 |
| codebase/STACK.md | Tech stack details | 2026-04-06 |

---

## Gaps Found

### 1. SYSTEM_REFERENCE.md vs PHASE_INDEX

| PHASE_INDEX says | SYSTEM_REFERENCE has | Status |
|------------------|---------------------|--------|
| Phase 1: ensureFileEntity() | Not documented | ❌ MISSING |
| Phase 1: entity_metrics table | Not in schema (says 46 tables, need to verify) | ❌ CHECK |
| Phase 2-4: Workflow state/retry/DAG | Partially covered | ⚠️ PARTIAL |
| Phase 5: Workflow Builder UI | Section 12 exists | ✅ OK |
| Phase 6: Cost estimation | Section 7 has providers, not cost display | ⚠️ PARTIAL |
| Phase 7: Entity context | Not in System Ref | ❌ MISSING |
| Phase 8: Diagnostics UI | Section 7 has providers | ⚠️ PARTIAL |
| Phase 9: L0/L1/L2 summaries | Section 7.5 Synthesis only | ❌ PARTIAL |
| Phase 9: Temporal governance | Not in System Ref | ❌ MISSING |
| Worker Types (dumb vs smart) | Section 2.5 added | ✅ OK |

### 2. codebase/ vs SYSTEM_REFERENCE

| codebase/FILE | SYSTEM_REFERENCE | Status |
|---------------|------------------|--------|
| ARCHITECTURE.md (353 lines) | Only brief patterns | ❌ NOT INTEGRATED |
| STRUCTURE.md (387 lines) | Section 3 has folder structure | ⚠️ DUPLICATE? |
| STACK.md (140 lines) | Section 2 has tech stack | ⚠️ DUPLICATE? |
| CONCERNS.md (256 lines) | Not referenced | ❌ NOT INTEGRATED |
| CONVENTIONS.md (147 lines) | Not referenced | ❌ NOT INTEGRATED |
| INTEGRATIONS.md (196 lines) | Not referenced | ❌ NOT INTEGRATED |
| TESTING.md (236 lines) | Not referenced | ❌ NOT INTEGRATED |

---

## Recommended Actions

### Option A: Merge codebase/ into SYSTEM_REFERENCE

Pull relevant sections from:
- ARCHITECTURE.md → New section in System Ref
- STRUCTURE.md → Expand Section 3
- STACK.md → Expand Section 2
- CONCERNS.md → Add as appendix
- CONVENTIONS.md → Add as appendix
- INTEGRATIONS.md → Add as appendix
- TESTING.md → Add as appendix

### Option B: Keep Separate, Reference Both

- SYSTEM_REFERENCE.md → Main reference (API, schema, core)
- codebase/ → Detailed patterns and conventions
- PHASE_INDEX.md → Change log (what was done)

### Option C: Rebuild from PHASE_INDEX

Create new SYSTEM_REFERENCE.md that:
- Starts from PHASE_INDEX
- Incorporates codebase/ patterns
- Fully documents all 9 phases

---

## Decision Needed

Which approach?
- **A**: Merge into SYSTEM_REFERENCE (one doc to rule them all)
- **B**: Keep separate but ensure consistent (easier maintenance)
- **C**: Rebuild fresh from PHASE_INDEX (most complete but most work)

