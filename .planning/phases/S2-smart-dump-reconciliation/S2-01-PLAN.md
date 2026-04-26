# S2-01-PLAN.md — Synthesis Worker v3 — The Engine

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 1/8  
**Type:** core-engine  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 2–3 days  
**Priority:** P0

---

## Objective

Build the core synthesis worker that processes `pending_synthesis` Chat entities, chunks large text with line tracking, calls LLM with v4 prompt (factor-level confidence), merges cross-chunk duplicates, runs deduplication and contradiction detection, and creates derived REL entities (with Task dual-write).

---

## Success Criteria

1. Worker processes a Chat entity >5000 chars by chunking into line-numbered chunks
2. LLM call per chunk receives `synthesis_v4.md` prompt with context (chunk index, line range, project)
3. Worker parses LLM JSON response; extracts `rel_entities` with `confidence` + `confidence_factors`
4. Cross-chunk duplicates merged (same title/similar content within same chat)
5. Deduplication against existing REL entities (exact + fuzzy + semantic)
6. Contradiction detection flags direct/partial conflicts
7. Derived entities created with correct `status` (`complete|pending_review`) + `status_detail` (`auto_approved|llm_extracted|low_confidence|contradiction_flagged`)
8. Tasks dual-written to `tasks` table + `rel_entities`
9. All steps logged to `synthesis_audit`, `synthesis_chunks`, `deduplication_log`, `entity_contradictions`
10. Worker batch mode: processes up to `batchSize` Chat entities (default 10, max 50)

---

## Tasks

### S2-01-T1: Implement chunking with line tracking

**File:** `src/lib/chunking.js` (NEW)

Port `chunkText()` from spec (lines 330–377). Must:
- Split by lines, track `line_start` / `line_end` for each chunk
- Semantic boundary detection (headers, empty lines, references)
- Configurable `max_chunk_size`, `overlap`, `min_chunk_size`
- Compute SHA-256 digest per chunk
- For chat: `group_by_message=true`, `speaker_aware=true`

**Tests:** `test/lib/chunking.test.js`
- Large text (10000 chars) splits into >3 chunks
- Chunk boundaries respect semantic breaks (headers)
- Overlap includes last N lines (~80 chars/line)
- Line numbers in chunks match original file coordinates

---

### S2-01-T2: Create synthesis v4 prompt file

**File:** `prompts/synthesis_v4.md` (NEW)

Copy spec lines 384–477 exactly. Must include:
- JSON output schema with `l1_summary`, `l2_insight`, `rel_entities[]`, `relationships[]`, `contradictions[]`, `sync_diagnostics`
- `confidence_factors` breakdown: `clear_wording`, `explicit_type`, `context_richness`, `actionable_clarity`
- `line_references` with `line_start`/`line_end`
- Relationship pattern dictionary (depends_on, implements, part_of, supports, contradicts)
- Confidence bands: 0.9–1.0 (explicit), 0.7–0.89 (implied), 0.5–0.69 (inferred), <0.5 (noise)

**Validation:** Load prompt in worker; ensure `{var}` replacements work for: `{synthesisText}`, `{chunkIndex}`, `{totalChunks}`, `{lineStart}`, `{lineEnd}`, `{projectUri}`, `{existingProjects}`.

---

### S2-01-T3: Implement `runSynthesisWorker()` core loop

**File:** `src/synthesisWorker.js` (UPDATE — replace/merge with existing)

**Core logic** (spec lines 484–646):
1. Query `rel_entities` where `status='pending_synthesis' AND type='Chat'` (or single `uri`)
2. For each Chat:
   - Skip if `status_detail='llm_synthesis'`
   - Validate `l0_raw` exists and length ≥10
   - Mark `status_detail='processing'`
   - Chunk if `l0_raw.length > 2000`, else single chunk
   - Store each chunk in `synthesis_chunks` table
   - For each chunk:
     * Render prompt with chunk context
     * Call `aiCall()` (cascading LLM with retry)
     * Parse JSON response (validate schema)
     * Adjust `line_references` by adding `chunk.line_start`
     * Accumulate `allEntities`, `allContradictions`, `allRelationships`
     * Rate-limit 500ms between LLM calls
   - Merge cross-chunk duplicates via `mergeCrossChunkDuplicates()`
   - Deduplicate against existing REL via `dedupAgainstExisting()`
   - Detect contradictions via `detectContradictions()` (within batch + against recent project entities)
   - Update source Chat: `status='complete'`, `status_detail='llm_synthesis'`, store `l1_summary` (from `generateL1FromEntities()`), `l2_insight` (from `generateL2Insights()`), `confidence=1.0`
   - For each derived entity: call `createDerivedEntity()` (handles Task dual-write, project resolution, auto-approval thresholds, entity insertion, links)
   - For each contradiction: call `createContradictionEntity()`
   - Increment result counters
   - Error handling: catch → update Chat `status='failed'`, `status_detail='parse_error'`
3. Insert audit row into `synthesis_audit` with run metrics
4. Return results object

**New helper functions to implement:**
- `generateL1FromEntities(entities)` → one-sentence summary of extracted entities
- `generateL2Insights(entities, contradictions)` → critical takeaway(s)
- `mergeCrossChunkDuplicates(entities)` → merge by title/content similarity (keep highest confidence)
- `dedupAgainstExisting(db, entities)` → returns filtered list (removed dups logged to `deduplication_log`)
- `detectContradictions(db, entities, sourceChat)` → returns contradiction objects; logs to `entity_contradictions`
- `createDerivedEntity(db, chat, ent, options, results)` → spec lines 712–804 (handles Task dual-write, project resolution, auto-approval, entity INSERT, links)
- `createContradictionEntity(db, chat, contra)` → INSERT into `entity_contradictions`
- `markSkipped(db, uri, reason)` → update Chat status_detail
- `getExistingProjects(db)` → returns comma-separated project names for prompt context

**Auto-approve thresholds** (spec lines 703–710):
```javascript
const AUTO_APPROVE_THRESHOLDS = {
  task: 0.90,
  decision: 0.85,
  note: 0.80,
  insight: 0.80,
  goal: 0.85,
  metric: 0.80
};
```

---

### S2-01-T4: Implement no-project handling (orphan pool)

**File:** `src/synthesisWorker.js` (add `resolveProject()` helper)

Implement `resolveProject()` from spec lines 654–692:
- Parameters: `(db, suggestedProject, defaultProjectUri)`
- If neither `suggestedProject` nor `defaultProjectUri`: return `{ projectUri: null, projectId: null, domain: 'general' }`
- Query `rel_entities` where `type='Note' AND domain='project'` matching name or URI
- 1 match → return project URI/ID + domain (project name lowercased)
- >1 match → use `defaultProjectUri` if provided; else return first + `ambiguous_match` flag
- 0 matches → return `{ projectUri: defaultProjectUri || null, projectId: null, domain: 'general' }`

**Integration:** `createDerivedEntity()` calls `resolveProject()` for each extracted entity. Orphan entities:
- `domain='general'`
- No `part_of` link (or link to `null`)
- UI badge: "⚠️ No Project" in review queue
- User can assign during review

---

### S2-01-T5: Implement deduplication engine (4-layer)

**File:** `src/deduplicationEngine.js` (NEW)

Class `DeduplicationEngine` with methods per spec lines 919–990:

1. `findExactDuplicates(newEntity)` — digest match on `metadata->>'$.digest'`
2. `findTitleMatches(newEntity, threshold=0.9)` — normalized title similarity (lowercase, strip punctuation, trim, max 100 chars)
3. `findContentSimilar(newEntity, threshold=0.85)` — TF-IDF cosine similarity (simple JS impl; no external deps)
4. `mergeEntities(existing, incoming, level)` — merge logic:
   - Keep longer `l0_raw`
   - Keep higher `confidence` summary
   - Concatenate `l2_insight` with ` | ` separator
   - Merge `confidence` = max
   - Update `metadata`: merge `source_refs`, add `merged_from: [existing.uri, incoming.uri]`, increment `duplicate_count`
   - Log to `deduplication_log` table

**Merge levels:** `'exact'` (digest), `'semantic'` (title), `'fuzzy'` (content TF-IDF), `'cross_document'` (cross-chat dedup — deferred to Phase 3)

**Tests:** `test/deduplication.test.js`
- Exact duplicate: same title+content → merged
- Title-only match: 0.95 similarity → merged
- Content similar: TF-IDF ≥0.85 → merged
- Dissimilar: <0.85 → kept separate

---

### S2-01-T6: Implement contradiction detection

**File:** `src/contradictionResolver.js` (NEW)

Class `ContradictionResolver` with methods per spec lines 996–1072:

1. `detectContradictions(entities, db)` — two-tier:
   - Within batch: pairwise `checkPair()` on all extracted entities from same Chat
   - Against existing: query same project's recent entities (last 30 days)
2. `checkPair(a, b)` — detect:
   - Direct negation (oppositePairs: use/don't use, implement/remove, enable/disable, increase/decrease, before/after, high priority/low priority)
   - Priority conflict (different `metadata.priority`)
   - Partial: differing details on same topic (needs more sophisticated NLP — return `null` for now; only direct/priority)

**Returns:** contradiction objects:
```javascript
{
  entity_a: a.uri || a.title,
  entity_b: b.uri || b.title,
  type: 'direct' | 'partial',
  severity: 'high' | 'medium',
  description: string,
  confidence: 0.0–1.0
}
```

**On detection:** INSERT into `entity_contradictions` table; mark involved entities with `status_detail='contradiction_flagged'` if auto-detected within batch; human resolution later.

**Tests:** `test/contradictions.test.js`
- "Use Redis" vs "Don't use Redis" → direct contradiction
- "P0 deadline" vs "P2 deadline" → priority conflict (partial)
- No false positives on unrelated entities

---

### S2-01-T7: Create database tables & indexes

**Schema already locked in T1** (S2-00-T1). Verify all 4 tables exist:
- `synthesis_chunks`
- `entity_contradictions`
- `deduplication_log`
- `synthesis_audit`

**Integration:** Worker code must INSERT/UPDATE these tables per spec.

---

### S2-01-T8: Integrate LLM cascade with cost guardrails

**File:** `api/ai.js` (existing) or new `src/lib/llm.js`

Ensure `aiCall()` exists and is used by worker. Must:
- Use provider cascade (OpenAI → Anthropic → fallback)
- Respect `daily_cost_cap_usd` (Phase 6; for now just log cost)
- Handle LLM JSON parse errors (retry up to 2 times)
- On repeated failure: set Chat `status='failed'`, `status_detail='llm_error'`

**Prompt rendering:** Use `fs.readFileSync('prompts/synthesis_v4.md', 'utf-8')` and token-safe variable replacement.

---

## Acceptance Criteria

| Criterion | Test |
|-----------|------|
| Worker runs `runSynthesisWorker()` without errors | `node -e "require('./src/synthesisWorker').runSynthesisWorker(db)"` processes 1 Chat → entities created |
| Chunking preserves line numbers | `chunkText(longText)` line_start/end match split lines |
| LLM prompt renders correctly | Render with sample → contains content, context variables |
| Cross-chunk duplicates merged | Same entity extracted in 2 chunks → 1 entity, `duplicate_count=1` |
| Deduplication logs matches | Exact digest match → existing kept, incoming logged as `'merged'` |
| Contradictions detected | "Use X" + "Don't use X" in same batch → `entity_contradictions` row |
| Task dual-write | Extracted Task → rows in `tasks` AND `rel_entities` |
| Auto-approve threshold | Task confidence 0.92 → `status='complete'`, `status_detail='auto_approved'`; Note 0.75 → `pending_review` |
| Orphan handling | `suggested_project=null` & no default → `domain='general'`, no `part_of` link |
| Audit row | `synthesis_audit` row created per run with `chunks_processed`, `entities_extracted`, etc. |
| Build passes | `npm run build` ✓ |
| Lint passes | `npm run lint` ✓ |

---

## Files to Modify

- `src/synthesisWorker.js` (major rewrite)
- `src/lib/chunking.js` (new)
- `src/deduplicationEngine.js` (new)
- `src/contradictionResolver.js` (new)
- `prompts/synthesis_v4.md` (new)
- `api/ai.js` (verify cascade available)
- `src/api.js` (already added `smartDump.runSynthesis` in T5)

---

## Database Dependencies

Requires Phase 0 tables: `synthesis_chunks`, `entity_contradictions`, `deduplication_log`, `synthesis_audit`; `rel_entities` columns: `confidence`, `user_id`.

---

## Testing Strategy

**Unit:**
- `chunkText()` edge cases: empty string, single line, exactly max_chunk_size
- `mergeCrossChunkDuplicates()` — same title fuzzy match
- `dedupAgainstExisting()` — exact + title + content similarity
- `detectContradictions()` — direct negation, priority conflict

**Integration:**
- Seed Chat with 6000-char dump
- Run worker manually: `node scripts/run-synthesis.js --uri=...`
- Verify entities, tasks, links, audit row

**Manual:**
- Use preview API (S2-02) to preview extraction
- Approve auto-approved Tasks → appear in TASKS.md
- Check Synthesis tab review queue for low-confidence items

---

## Notes

- LLM calls are rate-limited (500ms delay) to avoid provider rate limits
- Batch size default 10; tunable in Phase 6 settings
- Error handling: individual Chat failure does not stop batch; errors logged to audit
- `generateL1FromEntities()`: join all `l1_summary` fields into single sentence (max 200 chars)
- `generateL2Insights()`: combine `l2_insight` + contradiction implications (max 500 chars)
- `createDerivedEntity()` sets `metadata.priority` from LLM or defaults to `P2`
- Task URIs: `task:{uuid}` (legacy format) — keep consistent with T1

---

_Last updated: 2026-04-26_
