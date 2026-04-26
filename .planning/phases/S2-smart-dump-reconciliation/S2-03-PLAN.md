# S2-03-PLAN.md — Deduplication & Contradiction Engine

**Phase:** S2: Smart Dump Reconciliation  
**Plan:** 3/8  
**Type:** quality-engine  
**Created:** 2026-04-26  
**Status:** ⏳ PENDING  
**Duration:** 1–2 days  
**Priority:** P1

---

## Objective

Implement the full 4-layer deduplication engine (exact digest, title similarity, content TF-IDF, cross-document fuzzy) and the contradiction detection system (direct negation, priority conflicts, temporal/assumption/partial types). Surface findings in UI (duplicate warnings in preview, contradiction badges in review, resolution modal).

---

## Success Criteria

1. **Deduplication:**
   - Layer 1 (exact): same `sha256(l0_raw)` → mark duplicate, increment `duplicate_count`, merge into existing
   - Layer 2 (title): normalized title similarity ≥0.9 → semantic duplicate, merge preserving higher-confidence entity
   - Layer 3 (content): TF-IDF cosine similarity ≥0.85 → fuzzy duplicate, merge
   - Layer 4 (cross-document): same logic but across different source Chats (deferred to S3; today only within-batch)
   - All merges create `deduplication_log` row with `merge_level`, `similarity_score`, `action='merged'`
   - Kept-both scenarios log `action='kept_both'`

2. **Contradiction:**
   - Direct negation detected via keyword pairs ("use"/"don't use", "implement"/"remove", "enable"/"disable", "increase"/"decrease", "before"/"after", "high priority"/"low priority")
   - Priority conflict: same topic, different `metadata.priority` → partial contradiction
   - Temporal: date mismatch (e.g., "Q1" vs "Q2") → type `temporal`
   - Assumption vs fact: one states assumption, other states fact → type `assumption`
   - Perspective: different viewpoints on same topic → type `perspective` (deferred to S3)
   - Contradiction logged in `entity_contradictions` with `resolution_status='pending'`; involved entities get `status_detail='contradiction_flagged'`

3. **UI Integration:**
   - Preview endpoint returns `duplicate_warnings[]` (if similar entities exist)
   - Review tab shows contradiction badge count per entity
   - "Resolve" button opens ContradictionResolutionModal showing: entity A vs B side-by-side, contradiction type/description, resolution actions (Keep A, Keep B, Merge, Dismiss Both)
   - Resolution choice writes `resolution_status`, `resolution_strategy`, `resolution_notes`, `resolved_at` to `entity_contradictions`

---

## Tasks

### S2-03-T1: Implement deduplication engine class

**File:** `src/deduplicationEngine.js` (UPDATE from S2-01-T5)

Existing methods:
- `findExactDuplicates()`
- `findTitleMatches()`
- `findContentSimilar()`
- `mergeEntities()`

**Add:**
- `normalizeTitle(title)` → lowercase, strip punctuation, collapse spaces, substring(0,100)
- `createTfidfVector(text)` → simple word-count vector (no external lib)
  * Tokenize: `text.toLowerCase().split(/\W+/)`
  * Count term frequencies; return `{ term: count }`
  * Normalize by document length (L2 norm)
- `cosineSimilarity(vecA, vecB)` → dot product / (normA × normB)

**4-layer check:**
```javascript
async dedupAgainstExisting(db, entities) {
  const deduped = [];
  for (const ent of entities) {
    const exact = await this.findExactDuplicates(ent);
    if (exact.length > 0) {
      await this.mergeEntities(exact[0], ent, 'exact');
      continue;
    }

    const titleMatch = await this.findTitleMatches(ent);
    if (titleMatch.length > 0) {
      await this.mergeEntities(titleMatch[0], ent, 'semantic');
      continue;
    }

    const contentMatch = await this.findContentSimilar(ent);
    if (contentMatch.length > 0 && contentMatch[0].similarity >= 0.85) {
      await this.mergeEntities(contentMatch[0].entity, ent, 'fuzzy');
      continue;
    }

    deduped.push(ent);
  }
  return deduped;
}
```

**Tests:**
- Exact digest collision → merge
- Title "Fix bug" vs "fix bug!" → normalized match (0.9 threshold)
- Content "implement Redis cache" + "add Redis caching" → TF-IDF >0.85 → merge
- Dissimilar content → kept separate

---

### S2-03-T2: Implement contradiction resolver class

**File:** `src/contradictionResolver.js` (UPDATE from S2-01-T6)

Existing: `detectContradictions(entities, db)` and `checkPair(a, b)`.

**Enhance checkPair with additional detectors:**

```javascript
checkPair(a, b) {
  const contentA = (a.content || '').toLowerCase();
  const contentB = (b.content || '').toLowerCase();

  // 1. Direct negation (oppositePairs array from spec)
  const oppositePairs = [ ... ]; // same as spec
  if (oppositePairs.some(...)) return { type: 'direct', severity: 'high', confidence: 0.95 };

  // 2. Priority conflict
  if (a.metadata?.priority && b.metadata?.priority && a.metadata.priority !== b.metadata.priority) {
    return { type: 'partial', severity: 'medium', description: `Priority: ${a.metadata.priority} vs ${b.metadata.priority}`, confidence: 0.85 };
  }

  // 3. Temporal mismatch — detect date expressions: Q1/Q2, Jan/Feb, 2025/2026
  const datePatterns = [/\bQ[1-4]\b/, /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/, /\b20\d{2}\b/];
  const aDates = datePatterns.flatMap(p => contentA.match(p) || []);
  const bDates = datePatterns.flatMap(p => contentB.match(p) || []);
  const overlap = aDates.filter(d => bDates.includes(d));
  if (aDates.length && bDates.length && overlap.length === 0) {
    return { type: 'temporal', severity: 'medium', description: `Time conflict: "${aDates[0]}" vs "${bDates[0]}"`, confidence: 0.80 };
  }

  // 4. Assumption vs fact — keyword "assume" vs "confirmed"/"verified"
  const assumptionKeywords = ['assume', 'probably', 'might', 'could', "we'll see"];
  const factKeywords = ['confirmed', 'verified', 'decided', 'agreed'];
  const aHasAssumption = assumptionKeywords.some(k => contentA.includes(k));
  const bHasFact = factKeywords.some(k => contentB.includes(k));
  if (aHasAssumption && bHasFact) {
    return { type: 'assumption', severity: 'medium', description: 'Assumption vs confirmed fact', confidence: 0.75 };
  }

  return null;
}
```

**Within-batch detection:** For each Chat's extracted entities, pairwise check all → flag contradictions. Set `status_detail='contradiction_flagged'` on lower-confidence entity? Or leave as `llm_extracted` and let human resolve — safer to leave as-is and rely on ContradictionResolutionModal.

**Against existing:** For each new entity against recent same-project entities (30-day window), run `checkPair()`; if found, create `entity_contradictions` row with `entity_b_is_existing=true` and link both URIs.

---

### S2-03-T3: Create contradiction resolution modal

**File:** `src/components/ContradictionResolutionModal.jsx` (NEW)

**Props:** `contradiction` object, `onResolve(resolution)`

**UI:**
```
ENTITY A [type icon]              ENTITY B [type icon]
Title: [editable title]          Title: [editable title]
Content: [textarea]              Content: [textarea]
Confidence: 0.92                 Confidence: 0.88
...

CONTRADICTION: direct negation
"Use Redis" contradicts "Don't use Redis"

Resolution:
○ Keep entity A only (dismiss B)
○ Keep entity B only (dismiss A)
○ Merge both (combine content, reconcile)
○ Dismiss both (neither valid)
○ Ignore — no action

[Cancel] [Resolve]
```

**On resolve:** POST `/api/data?resource=resolve-contradiction` with `{ contradiction_id, resolution_strategy, resolution_notes }`. Backend handler:
- Updates `entity_contradictions.resolution_status='resolved'`, sets `resolution_strategy`, `resolution_notes`, `resolved_at`
- Depending on strategy:
  * Keep A: set B `status='orphaned'`, `status_detail='dismissed'`
  * Keep B: set A `status='orphaned'`, `status_detail='dismissed'`
  * Merge: call deduplication merge logic, keep higher-confidence fields, dismiss lower
  * Dismiss both: set both `status='orphaned'`
  * Ignore: just mark `resolution_status='resolved'`, entities unchanged

---

### S2-03-T4: UI — Contradiction badge & resolution button

**File:** `src/components/SmartDumpPanel/EntityApprovalCard.jsx` (UPDATE)

**ContradictionBadge:**
```jsx
{hasPendingContradictions(entity) && (
  <Badge variant="danger" onClick={() => openResolutionModal(entity)}>
    ⚠️ {getContradictionCount(entity)} contradiction(s)
  </Badge>
)}
```

**Integration:**
- Fetch contradiction count for each entity: either denormalize in `entity_contradictions` join or separate endpoint `smartDump.getContradictions(uri)`
- Clicking badge opens `ContradictionResolutionModal` filtered to only that entity's contradictions

**After resolution:** Refresh entity list; badge disappears.

---

### S2-03-T5: Preview endpoint duplicate warnings

**File:** `api/data.js` (handler `smart-dump-preview`)

Enhance preview to include `duplicate_warnings[]`:
- Run `findTitleMatches()` against existing entities (last 30 days)
- If matches found (similarity ≥0.9), return array: `{ uri, title, similarity }`
- Frontend shows: "⚠️ Similar entities exist: X (95%), Y (91%)"

---

### S2-03-T6: Cross-document deduplication (Defer to S3)

**Scope:** Cross-document dedup (same entity extracted from different Chat sources) is deferred to S3 per spec Appendix C. Only within-batch dedup implemented now.

**Deferral:** Document in `PAIN_LOG.md` — "S2-03-T6: cross-document dedup → S3".

---

## Acceptance Criteria

| Criterion | Test |
|-----------|------|
| Exact duplicate detected | Create entity A; submit B with same digest → B merged into A, `deduplication_log.action='merged'` |
| Title duplicate detected | Entity title "Fix bug" + new "fix bug!" → merge, similarity logged |
| Content fuzzy duplicate detected | Similar content (0.87 sim) → merge |
| Duplicate preserved | Merge keeps higher-confidence entity's title/content |
| Duplicate log row | `deduplication_log` has `original_entity_uri`, `merged_into_uri`, `merge_level`, `similarity_score` |
| Direct contradiction detected | "Use Redis" + "Don't use Redis" in same batch → `entity_contradictions` row created |
| Priority conflict detected | "P0 deadline" + "P2 deadline" → contradiction `type='partial'` |
| Temporal contradiction detected | "Q1 deadline" + "Q2 deadline" → `type='temporal'` |
| Assumption vs fact detected | "Assume we'll use Redis" vs "Confirmed: use Redis" → `type='assumption'` |
| Contradiction flag in UI | Entity with contradiction → red badge with count |
| Resolution modal works | Open modal → choose "Keep A" → B dismissed, contradiction marked resolved |
| Preview duplicate warning | Paste text similar to existing entity → preview warns "similar entities exist" |
| Build passes | `npm run build` ✓ |
| Lint passes | `npm run lint` ✓ |

---

## Files to Create

- `src/deduplicationEngine.js` (enhance)
- `src/contradictionResolver.js` (enhance)
- `src/components/ContradictionResolutionModal.jsx`
- `test/deduplication.test.js`
- `test/contradictions.test.js`

---

## Files to Modify

- `src/synthesisWorker.js` (use dedupEngine and contradictionResolver)
- `src/components/SmartDumpPanel/EntityApprovalCard.jsx` (badge + modal trigger)
- `api/data.js` (preview endpoint duplicate warnings; resolve-contradiction endpoint)

---

## Dependencies

- **Requires:** S2-00 (schema), S2-01 (worker core)
- **Blocks:** S2-02 (UI badge), S2-05 (Hub contradiction display)

---

## Testing Strategy

**Unit:**
- `DeduplicationEngine` unit tests (exact, title, content)
- `ContradictionResolver` unit tests (direct, priority, temporal, assumption)
- `createTfidfVector()` — deterministic vectors from token counts
- `cosineSimilarity()` — known vectors yield 0.0–1.0

**Integration:**
- Seed duplicate entity; run preview; verify warning present
- Seed contradictory pair; run worker; verify `entity_contradictions` row; UI badge shown; resolution modal closes contradiction

**Manual:**
- Upload dump with known duplicate → merged
- Upload dump with "use X" and "avoid X" → contradiction flagged, resolution modal accessible

---

## Notes

- TF-IDF implementation: no external libs; simple term frequency + inverse document frequency using `rel_entities` corpus of last 1000 entities as IDF source. For simplicity: use raw TF only (cosine similarity on term frequency vectors) — sufficient for fuzzy match within short texts.
- Merge priority: keep entity with higher `confidence`; if equal, keep the one with longer `l0_raw`.
- Cross-document dedup: `deduplication_log.merge_level='cross_document'` reserved for S3.
- Contradiction resolution is async; human-in-the-loop. Auto-approval bypasses contradiction check? No — contradictions should still be flagged even on auto-approve, perhaps as separate `status_detail='contradiction_flagged'` alongside `auto_approved`. Decision: flag only, do not auto-reject.
- `preview` endpoint runs dedup check (cheap); does NOT run full LLM extraction.

---

_Last updated: 2026-04-26_
