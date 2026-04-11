# Manual Test Checklist

**Purpose:** Systematic verification of all v1.0 features as you use the system
**Last updated:** 2026-04-11

---

## How to Use This Checklist

1. Go through features naturally as you work
2. Check off items when verified working
3. Note issues in OBSERVATIONS section
4. Update after any code changes

---

## PHASE 9: REL HARDENING & MEMORY ARCHITECTURE

### 09-01: Fast Capture API

- [ ] POST /api/data?resource=rel creates entity
- [ ] Entity gets status=pending_synthesis for long text
- [ ] Entity gets status=complete for short text + type
- [ ] GET returns stored entities

### 09-02: Smart Dump

- [ ] GET estimate shows cost in USD
- [ ] POST structural creates REL
- [ ] POST distiller chunks content

### 09-03: Synthesis Worker

- [ ] Pending count displays correctly
- [ ] Run Synthesis populates L1 summaries
- [ ] Check UI at: Settings → Provider Diagnostics → Synthesis tab

### 09-04: Temporal Governance

- [ ] stale detection flags old items
- [ ] conflicts detection works

### 09-07: REL Explorer

- [ ] Stats show correct counts
- [ ] Depth parameter works

---

## PHASE 1-8: CORE FEATURES

### 1. REL Entity Graph & Tagging

- [ ] Files created in project appear
- [ ] User tags sync bidirectionally
- [ ] File metadata changes propagate

### 2. Workflow System

- [ ] Workflow templates load (12 system workflows)
- [ ] User templates don't duplicate (FIXED 2026-04-11)
- [ ] Templates save correctly

### 3. Workflow Execution

- [ ] Run workflow executes steps
- [ ] State persists across reloads
- [ ] Manual pause/resume works

### 4. Workflow Builder UI

- [ ] Canvas loads
- [ ] Steps can be reordered
- [ ] Save to database works

### 5. AI Provider System

- [ ] Provider cascade works
- [ ] Cost estimation displays
- [ ] Fallback to next provider on failure

### 6. Provider Diagnostics UI

- [ ] Dashboard loads at /provider-diagnostics
- [ ] Test button works
- [ ] Stats update after tests

### 7. Project/File Management

- [ ] Create project works
- [ ] Folders organize correctly
- [ ] File search returns results

### 8. General UX

- [ ] Login/logout works
- [ ] Navigation works
- [ ] Offline fallback works

---

## OBSERVATIONS

### Known Issues (as of 2026-04-11)

1. **Template Duplication** - FIXED in code, need DB cleanup
   - Was creating duplicate templates on every save
   - Fixed: now checks existing before insert

2. **Synthesis Worker LLM** - Server auth issue
   - /api/agents call fails from server context
   - Falls back to light extraction
   - Need verbose UI logging

3. **Trust Aggregation** - Not writing to workflow_trust table
   - trust_events has rows but aggregate is 0

---

## Quick Test Commands

```bash
# Test REL entities
curl "https://the-brain-2.vercel.app/api/data?resource=rel&limit=1" -H "Authorization: Bearer $TOKEN"

# Test Synthesis
curl "https://the-brain-2.vercel.app/api/data?resource=synthesis&status=pending" -H "Authorization: Bearer $TOKEN"

# Test Providers
curl "https://the-brain-2.vercel.app/api/provider-diagnostics" -H "Authorization: Bearer $TOKEN"

# Test Workflows
curl "https://the-brain-2.vercel.app/api/data?resource=workflows" -H "Authorization: Bearer $TOKEN"

# Test Templates (should be ~5 unique)
curl "https://the-brain-2.vercel.app/api/data?resource=templates" -H "Authorization: Bearer $TOKEN"
```

---

## Getting Help

1. Check error logs in Vercel Dashboard → Function Logs
2. Check browser console (F12)
3. Check errorlogging.md in project root
4. Run `/gsd-help` for GSD commands
