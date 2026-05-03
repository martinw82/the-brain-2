# S2-07-PLAN.md — Testing, Documentation & Acceptance

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 7/8  
**Type:** quality-gate  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 1–2 days  
**Priority:** P2

---

## Objective

Execute full test suite across all S2 components, write integration and E2E tests, update all documentation (SYSTEM_REFERENCE_V2, REL_INDEX, DEVELOPMENT_DISCIPLINE, API_REFERENCE), and obtain stakeholder acceptance to close Phase S2.

---

## Success Criteria

1. All unit tests pass (`npm test`) for new modules: chunking, deduplication, contradiction, synthesisWorker (mocked LLM), tasksMdSync, settings
2. Integration test suite covers:
   - Capture → preview → capture → queued → process → review → approve → task created → TASKS.md updated
   - Orphan entity routing (no project) → global review → project assignment → correct project TASKS.md
   - Duplicate detection during synthesis → merge logged
   - Contradiction detection → resolution modal → resolution persisted
   - TASKS.md manual edit → sync to DB (new task + checkbox completion)
   - Cost cap enforcement → batch skipped with warning
   - Auto-approval thresholds respected
3. E2E (Cypress) covers Hub Dump tab and Synthesis tab workflows
4. Documentation updated:
   - `SYSTEM_REFERENCE_V2.md` — Smart Dump flow diagram, entity lifecycle table, endpoint reference
   - `REL_INDEX.md` — `status` + `status_detail` values (Chat: `pending_synthesis/captured|processing`, `complete/llm_synthesis`; Derived: `pending_review/llm_extracted`, `complete/auto_approved`, `complete/approved`, `orphaned/dismissed`, `pending/low_confidence`, `pending/contradiction_flagged`)
   - `DEVELOPMENT_DISCIPLINE.md` — manual worker run instructions, schema migration steps, cost cap tuning
   - `API_REFERENCE.md` — new endpoints: `brain-capture`, `smart-dump-preview`, `synthesis` (GET/POST), `rel-approve`, `dedup-check`, `resolve-contradiction`
5. Acceptance checklist verified by user

---

## Tasks

### S2-07-T1: Write unit tests (nitty-gritty)

**Test files:**
- `test/lib/chunking.test.js` — already in S2-01-T1
- `test/lib/deduplication.test.js` — in S2-03-T1
- `test/lib/contradictions.test.js` — in S2-03-T1
- `test/utils/tasksMdSync.test.js` — in S2-04-T1
- `test/lib/synthesisWorker.test.js` (NEW) — mock `aiCall`, test full batch loop for 1 Chat

**synthesisWorker.test.js focus:**
```javascript
describe('runSynthesisWorker', () => {
  it('chunks large text and calls LLM per chunk', async () => {
    const db = mockDb([
      { uri: 'chat:1', l0_raw: 'a'.repeat(5000), type: 'Chat', status: 'pending_synthesis', ... }
    ]);
    const aiCall = jest.fn().mockResolvedValue({ rel_entities: [{...}], relationships: [], contradictions: [] });

    const results = await runSynthesisWorker(db, { aiCall, dryRun: false });

    expect(aiCall).toHaveBeenCalledTimes(3); // 5000/2000 = 3 chunks
    expect(results.processed[0].entities_extracted).toBe(1);
    expect(results.duplicates_found).toBe(0);
  });

  it('merges cross-chunk duplicates', async () => {
    // LLM returns same entity title in chunk 1 and chunk 2
    // Expect merge → entities_extracted = 1, duplicates_found = 1
  });

  it('creates Task with dual-write when auto-approved', async () => {
    // LLM returns Task entity with confidence 0.95
    // Verify row in tasks table AND rel_entities
  });

  it('respects auto-approve threshold from settings', async () => {
    // Set threshold 0.95; LLM returns Task confidence 0.92
    // Expect status_detail='llm_extracted', not auto_approved
  });

  it('logs to synthesis_audit', async () => {
    // After run, audit row exists with correct counts
  });
});
```

**Run:** `npm test -- --testPathPattern=synthesisWorker`

---

### S2-07-T2: Integration tests (Cypress)

**File:** `cypress/e2e/smart-dump.cy.js` (NEW)

**Test: Full Hub capture flow**
```javascript
describe('Smart Dump — Hub Capture Flow', () => {
  it('captures, processes, reviews, and approves a task', () => {
    cy.login();
    cy.visit('/hub/project-abc');
    cy.get('[data-test=tab-dump]').click();

    // Capture
    cy.get('[data-test=smart-dump-project]').should('have.value', 'brain://project/abc');
    cy.get('[data-test=smart-dump-textarea]').type('We need to fix the login bug ASAP. P0.');
    cy.get('[data-test=preview-button]').click();
    cy.get('[data-test=preview-modal]').should('contain', 'Estimated chunks: 1');
    cy.get('[data-test=preview-modal]').button('Continue').click();
    cy.get('[data-test=capture-button]').click();
    cy.toast('should contain', 'Captured');

    // Queued
    cy.get('[data-test=tab-queued]').click();
    cy.get('[data-test=pending-chat]').should('contain', 'login bug');

    // Process now
    cy.get('[data-test=process-now]').click();
    cy.wait(3000); // wait for worker
    cy.get('[data-test=tab-review]').click();
    cy.get('[data-test=entity-card]').should('contain', 'Fix login bug');

    // Approve
    cy.get('[data-test=approve-button]').click();
    cy.toast('should contain', 'Approved');

    // Verify TASKS.md
    cy.visit('/hub/project-abc/files/TASKS.md');
    cy.get('[data-test=file-content]').should('contain', 'Fix login bug');
  });
});
```

**Test: Global orphan → project assignment**
```javascript
it('routes orphan entity to selected project during review', () => {
  // Capture in global Synthesis tab (no project)
  cy.visit('/work/synthesis');
  // ... capture process...
  // In Review, assign project from dropdown
  cy.get('[data-test=project-assigner]').select('Frontend Redesign');
  cy.get('[data-test=approve-button]').click();
  // Verify task appears in Frontend Redesign's TASKS.md
  cy.visit('/hub/frontend-redesign/files/TASKS.md');
  cy.get('[data-test=file-content]').should('contain', 'expected title');
});
```

**Test: Duplicate warning in preview**
```javascript
it('warns on duplicate content during capture', () => {
  // Seed duplicate entity in DB beforehand (API call)
  // Capture same content
  cy.get('[data-test=preview-button]').click();
  cy.get('[data-test=preview-modal]').should('contain', 'similar entity exists');
});
```

**Run:** `npx cypress open` or `npx cypress run`

---

### S2-07-T3: Update API Reference

**File:** `docs/API_REFERENCE.md` (CREATE if not exists; or append to `SYSTEM_REFERENCE_V2.md`)

Add section:

```markdown
## Smart Dump API

### POST /api/data?resource=brain-capture

Capture raw content for synthesis.

Request:
{
  "content": string (max 50k chars),
  "tags": string[],
  "project_uri": string | null,
  "source": "manual" | "chat" | "email" | "meeting"
}

Response:
{ "uri": "chat:uuid", "status": "pending_synthesis" }

---

### POST /api/data?resource=smart-dump-preview

Preview extraction without creating entities.

Request: { "content": string, "project_uri": string|null, "options": {...} }
Response: { "entities": [...], "contradictions": "likely", "duplicate_warnings": [...], "estimated_chunks": 5, "estimated_cost": 0.10, "estimated_time_seconds": 12 }

---

### GET /api/data?resource=synthesis&run=true&uri=...

Run synthesis worker on specific Chat or all pending.

Response: { "processed": [...], "errors": [...], "skipped": 0, "duplicates_found": 2, "contradictions_detected": 1, "auto_approved": 3, "review_required": 2 }

---

### GET /api/data?resource=rel-review-queue

List entities pending review with filters.

Query: ?status=pending_review&type=...&project_uri=...&confidence_min=...&confidence_max=...
Response: [ { rel_entity... } ]

---

### POST /api/data?resource=rel-approve

Approve or dismiss an entity.

Body: { "action": "approve"|"dismiss", "uri": string, "edits": { title?, l2_insight?, metadata? } }

---

### POST /api/data?resource=dedup-check

Check duplications for an entity (preview helper).

Body: { "entity": { title, content, type } }
Response: { "duplicates": [ { uri, title, similarity } ] }

---

### POST /api/data?resource=resolve-contradiction

Resolve a contradiction.

Body: { "contradiction_id": string, "resolution_strategy": "keep_a"|"keep_b"|"merge"|"dismiss_both", "resolution_notes": string }
```

---

### S2-07-T4: Update SYSTEM_REFERENCE_V2.md

**File:** `SYSTEM_REFERENCE_V2.md` (UPDATE)

Add new section "Smart Dump Reconciliation (S2)" covering:
- Overview diagram (textual)
- Entity lifecycle table (Chat → llm_synthesis → auto_approved / llm_extracted → approved / dismissed / contradiction_flagged / low_confidence)
- Field reference: `l0_raw`, `l1_summary`, `l2_insight`, `confidence`, `confidence_factors`, `user_id`
- Project routing: no-project → domain='general' → orphan pool
- TASKS.md sync flow (decoupled)
- Settings keys reference table

**Lifecycle diagram (ASCII):**
```
manual capture → Chat(pending_synthesis/captured)
              → worker processes → Chat(complete/llm_synthesis)
              → LLM extracts → Derived(pending_review/llm_extracted)
              ↓
         auto-approve? ──Yes→ Derived(complete/auto_approved) → create Task/Note/...
              ↓ No
         human review → Derived(complete/approved || orphaned/dismissed || pending/contradiction_flagged)
```

---

### S2-07-T5: Update REL_INDEX.md

**File:** `docs/REL_INDEX.md` (UPDATE)

Add `status_detail` enumeration for Chat and Derived entities:
- Chat: `captured`, `processing`, `llm_synthesis`, `light_extraction`, `parse_error`
- Derived: `llm_extracted`, `auto_approved`, `approved`, `approved_edited`, `dismissed`, `low_confidence`, `contradiction_flagged`

Add field descriptions:
- `confidence` (DECIMAL 3,2) — 0.00–1.00 LLM confidence
- `confidence_factors` (JSON) — breakdown of confidence scoring
- `user_id` (VARCHAR 36) — capture user for task assignment
- `l0_raw` (TEXT) — full raw source
- `l1_summary` (TEXT) — one-sentence recap (after synthesis)
- `l2_insight` (TEXT) — critical takeaway (after synthesis)

Add tables `synthesis_chunks`, `entity_contradictions`, `deduplication_log`, `synthesis_audit` to schema index.

---

### S2-07-T6: Update DEVELOPMENT_DISCIPLINE.md

**File:** `DEVELOPMENT_DISCIPLINE.md` (UPDATE)

Add sections:
- **Running Synthesis Worker Manually:**
  ```bash
  # Process all pending
  node -e "require('./src/synthesisWorker').runSynthesisWorker(require('./src/db').getDb())"
  # Or single Chat
  node scripts/run-synthesis.js --uri=chat:uuid
  ```
- **Schema Migration:** `node scripts/migrate-s2-phase0.js` (idempotent)
- **Cost Cap Tuning:** Edit `daily_cost_cap_usd` in Settings
- **Observing Worker:** Check `synthesis_audit` table; log tail `tail -f logs/synthesis.log`
- **Troubleshooting:** Common issues — LLM JSON parse errors (check `parse_error` status), orphaned Chats (status_detail='captured' but not processing → worker crashed), duplicate merges (check `deduplication_log`)

---

### S2-07-T7: Acceptance checklist & sign-off

**File:** `.planning/phases/S2-smart-dump-reconciliation/S2-07-SUMMARY.md` (CREATE after acceptance)

Checklist (for user confirmation):
- [ ] Phase 0 migration run on production; no errors
- [ ] `notes-extract` deprecated; no references in code
- [ ] BrainDumpPanel removed from UI
- [ ] Synthesis worker processes >5000-char dumps reliably (10/10 test runs)
- [ ] Deduplication merges exact title+content duplicates
- [ ] Contradictions detected (direct negation, priority, temporal)
- [ ] Capture → Review → Approve → task in TASKS.md verified E2E
- [ ] Orphan entities route to general domain, project assignable in Review
- [ ] TASKS.md sync decoupled from autosave; manual/cron works
- [ ] Hub Dump tab works per-project; global Synthesis tab works cross-project
- [ ] Badge counts accurate
- [ ] Cost cap enforced; warning shown at 80%
- [ ] Settings panel exposes all knobs; persists across reloads
- [ ] All unit tests passing (`npm test`)
- [ ] All integration tests passing (`npx cypress run`)
- [ ] Documentation updated (SYSTEM_REFERENCE_V2, REL_INDEX, DEVELOPMENT_DISCIPLINE, API_REFERENCE)
- [ ] No lint errors (`npm run lint`)
- [ ] Build passes (`npm run build`)
- [ ] No console errors in normal operation

**Sign-off:** User confirms completion; mark S2 phase ✅ COMPLETE in STATE.md and PHASE_INDEX.md.

---

## Acceptance Criteria (Phase-Level)

1. All S2-00 through S2-06 tasks verified complete
2. Test coverage ≥80% for new code (chunking, dedup, contradiction, worker, sync)
3. Documentation complete and accurate (can new dev follow to set up locally)
4. No open blocker bugs in PAIN_LOG.md related to S2 features
5. User accepts deliverable (confirmation message or ticket close)

---

## Files to Create

- `test/lib/synthesisWorker.test.js`
- `cypress/e2e/smart-dump.cy.js`
- `docs/API_REFERENCE.md` (or append)
- `SYSTEM_REFERENCE_V2.md` updates (section S2)
- `docs/REL_INDEX.md` updates (new fields + tables)
- `DEVELOPMENT_DISCIPLINE.md` updates (S2 operational notes)
- `.planning/phases/S2-smart-dump-reconciliation/S2-07-SUMMARY.md`

---

## Files to Modify

- `package.json` (ensure test scripts include new tests)
- `cypress.config.js` (if new spec patterns needed)

---

## Dependencies

- **Requires:** S2-00 through S2-06 complete
- **No blockers** beyond phase completion

---

## Testing Strategy

**Full suite:**
```bash
npm test                # unit (Jest)
npx cypress run         # E2E (Cypress)
npm run lint            # code quality
npm run build           # build integrity
```

**Manual spot-checks:**
- Cost cap: set $0.01, try capturing → batch skipped
- Orphan routing: capture with no project → global review → assign → appears in project TASKS.md
- Duplicate capture: identical content → preview warns; after approval, second merged into first

---

## Notes

- This is the final S2 plan; after this, mark S2 phase complete in STATE.md and PHASE_INDEX.md
- If any acceptance criteria fail, create follow-up tickets in next phase (S3 or bug-fix cycle)
- Keep `S2-07-SUMMARY.md` concise — bullet list of what was built, known limitations, links to test reports

---

_Last updated: 2026-04-26_
