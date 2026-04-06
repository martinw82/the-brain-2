# SPRINT_1_5_WORKER_INTEGRATION.md
Status: ✅ ARCHIVED — complete and read-only
Completed: April 2026
Duration: TOO MANY DAYS!! 2/3 days of stress this can not happen again, we lost context and didnt keep the logs and files updated, ALMOST caught the drift!!! careful careful in future!!!

ALSO

this sprint got deffered/merged/transmographied into the other 1_5 file, this one got archived straight away!


**Status:** ⏳ WAITING — To be detailed after Sprint 1 completion  
**Goal:** Complete full Brain-Worker integration and validate end-to-end gate pause/approve flow  
**Alignment:** Brain owns all workflow logic and relational realisation. Workers execute and report. Nothing else.  
**Depends on:** Sprint 1 archived. Basic runner exists. HTTP async callback pattern designed.  
**Duration:** 2-3 days  

---

## Context (From Sprint 1 Discovery)

Sprint 1 delivered the architecture and patterns but the **real integration between runner and workers is not wired up**.

The `genericWorkflowRunner.js` has a mock `executeStep()` that logs Execution Packages but never actually calls workers.

## Goal

Wire up the full flow:
```
Brain UI → Start Workflow
    ↓
Runner calls UniversalAgentBridge
    ↓
UAB POSTs to Worker /execute
    ↓
Worker does work
    ↓
Worker returns result (or gate_request)
    ↓
If gate_request: Brain pauses, TrustApprovalPanel shows
    ↓
User clicks approve
    ↓
Brain resumes, sends next step to Worker
    ↓
Worker completes
    ↓
Brain shows completion
```

## Rough Scope (To Be Detailed)

### Ticket S1.5-01: Wire Runner to UAB
- Modify `executeStep()` in runner to actually call UAB
- UAB POSTs Execution Package to worker's `/execute`
- Handle async callback pattern (202 Accepted → callback later)

### Ticket S1.5-02: Worker Discovery & Selection
- Worker registry (not just manual `http_url`)
- Capability matching (find worker with `video.render`)
- Health checks (skip offline workers)

### Ticket S1.5-03: Gate Pause & Resume Flow
- Runner receives `gate_request` → pauses workflow
- Update `workflow_instances` status to 'paused'
- TrustApprovalPanel polls and shows gate
- Resume flow: generate token, update state, send next package

### Ticket S1.5-04: Error Handling & Recovery
- Worker timeout (what if worker dies?)
- Retry logic for failed callbacks
- State recovery (what if Brain restarts mid-workflow?)

### Ticket S1.5-05: End-to-End Validation
- Full test-gate-pause workflow run
- All 3 steps with real pause at gate 2
- Document any issues found

## Key Files to Touch

| File | Current | Needed |
|------|---------|--------|
| `src/genericWorkflowRunner.js` | Mock execution | Real HTTP calls to workers |
| `api/_lib/executors/UniversalAgentBridge.js` | Functions exist | Integrated into runner flow |
| `src/components/TrustApprovalPanel.jsx` | Basic polling | Workflow instance polling |
| `api/worker-callback.js` | Receives results | Triggers workflow resume |

## Testing Requirements

**Real End-to-End Test:**
1. Start test-gate-pause workflow from Brain UI
2. Worker receives step 1, executes
3. Worker receives step 2 (gate), returns gate_request
4. Brain pauses, TrustApprovalPanel shows pending gate
5. **USER CLICKS APPROVE**
6. Brain sends step 3 to worker
7. Worker completes
8. Workflow status: completed

## Notes for Sprint Planner

- Sprint 1.5 should be detailed AFTER Sprint 1 is archived
- This work is independent of Sprint 2 (Pipeline Expansion)
- Consider if this should merge with Sprint 2 or stay separate
- Full integration may reveal architectural changes needed

---

**Created:** 2026-04-04 during Sprint 1 completion  
**Ready for detailing:** After Sprint 1 archive complete
