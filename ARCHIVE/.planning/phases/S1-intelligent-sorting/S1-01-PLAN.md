# S1-01-PLAN.md — Hybrid Dump Parser

**Phase:** S1: Intelligent Sorting  
**Plan:** 1/4  
**Type:** tdd  
**Created:** 2026-04-22  
**Status:** ⏳ PENDING

---

## Objective

Parse large chat/conversation dumps → extract → create `Note` entities in REL with `domain: chat_dump`

## Success Criteria

1. Upload/paste large dump text (>2000 chars)
2. Chunked → sent to LLM extraction (via synthesis cascade)
3. LLM extracts: tasks, decisions, ideas, insights, actions
4. Each extracted item → `rel_entities` with type=Note, domain=chat_dump
5. Links created: Note → related Note (clustering by similarity)
6. Preview shows extracted entities before confirmation

## Tasks

### S1-01-T1: Create Note handler CRUD

**File:** `api/_lib/handlers/notes.js` (NEW)

```javascript
// Handler for Note-related resources: notes, notes-extract, notes-batch
export default async function handleNotes(req, res, { db, userId, ok, err }) {
  const { resource, id: noteId, action } = req.query;

  if (resource === 'notes') {
    // GET: List notes with filters (type, domain, project_id)
    // POST: Create note entity
    // PUT: Update note (status, domain, metadata)
    // DELETE: Soft-delete note
  }

  if (resource === 'notes-extract') {
    // POST: Extract entities from dump text
    // Chunk dump → LLM call → parse response → create Note entities
  }

  if (resource === 'notes-link') {
    // POST: Create links between notes (clustering)
  }
}
```

**Tests:** `test/api/handlers/notes.test.js`

### S1-01-T2: Create dump parser endpoint

**File:** `api/_lib/handlers/dumpParser.js` (NEW)

```javascript
export async function parseDump({ text, userId, db }) {
  // 1. Pre-flight: estimate cost
  const estimatedCost = estimateLLMCost(text, 'chat_dump_extraction');
  if (estimatedCost > COST_LIMIT) return { error: 'cost_exceeded' };

  // 2. Chunk text (1000-char sliding window, 200-char overlap)
  const chunks = chunkText(text, 1000, 200);

  // 3. For each chunk: call synthesis cascade
  const extracted = [];
  for (const chunk of chunks) {
    const result = await synthesisWorker.process({
      text: chunk,
      type: 'chat_dump',
      prompt: 'chat_dump_extraction',
    });
    extracted.push(...(result.entities || []));
  }

  // 4. Deduplicate by title similarity
  const unique = deduplicateBySimilarity(extracted);

  // 5. Create Note entities
  for (const entity of unique) {
    await createNoteEntity({ entity, userId, db });
  }

  return { created: unique.length, entities: unique };
}
```

**Key functions:**

- `chunkText(text, size, overlap)` — sliding window with overlap
- `estimateLLMCost(text, prompt)` — pre-flight cost estimate
- `deduplicateBySimilarity(entities)` — remove near-duplicates by title

### S1-01-T3: Wire to existing synthesis worker

**Reuse:** `src/synthesisWorker.js` — already handles LLM cascade

**Add prompt:** `prompts/synthesis_chat_dump.md`

```markdown
## System

You are an entity extraction engine. Extract the following from this conversation dump:

## Output Schema

{
"entities": [
{
"title": "concise title",
"type": "Note",
"domain": "chat_dump",
"l1_summary": "one-sentence summary",
"l2_insight": "key insight if any",
"status": "pending",
"metadata": {
"source_type": "chat_dump",
"confidence": 0.8,
"extracted_type": "task|decision|idea|insight|action",
"priority": "high|medium|low"
}
}
]
}
```

### S1-01-T4: Create BrainDumpPanel UI

**File:** `src/components/BrainDumpPanel.jsx` (NEW)

```javascript
function BrainDumpPanel() {
  const [dumpText, setDumpText] = useState('');
  const [extracted, setExtracted] = useState([]);
  const [loading, setLoading] = useState(false);

  async function handleExtract() {
    setLoading(true);
    const result = await api.post('/api/data?resource=notes-extract', {
      text: dumpText,
    });
    setExtracted(result.entities || []);
    setLoading(false);
  }

  async function handleConfirm() {
    // Create entities, create links, navigate to notes view
  }

  return (
    <div className="dump-panel">
      <textarea
        value={dumpText}
        onChange={(e) => setDumpText(e.target.value)}
      />
      <button onClick={handleExtract} disabled={loading}>
        Extract Entities
      </button>
      {extracted.map((e) => (
        <NotePreview key={e.title} entity={e} />
      ))}
      <button onClick={handleConfirm}>Confirm & Create</button>
    </div>
  );
}
```

### S1-01-T5: Integration test

**Test:** `test/integration/dump-parser.test.js`

```javascript
test('dump parsing creates Note entities', async () => {
  const dump = generateLargeDump(5000);
  const result = await api.post('/api/data?resource=notes-extract', {
    text: dump,
  });
  expect(result.created).toBeGreaterThan(0);
  expect(result.entities[0].type).toBe('Note');
  expect(result.entities[0].domain).toBe('chat_dump');
});
```

## Implementation Order

1. Create `api/_lib/handlers/notes.js` (Note CRUD)
2. Create `prompts/synthesis_chat_dump.md` (extraction prompt)
3. Create `api/_lib/handlers/dumpParser.js` (chunking + LLM)
4. Create `src/components/BrainDumpPanel.jsx` (UI)
5. Register endpoints in `api/data.js`
6. Write tests, verify all pass
7. Commit with `test(s1-01): add failing test` → `feat(s1-01): implement dump parser`

## Files to Create

| File                                   | Purpose                   |
| -------------------------------------- | ------------------------- |
| `api/_lib/handlers/notes.js`           | Note CRUD handler         |
| `api/_lib/handlers/dumpParser.js`      | Chunking + LLM extraction |
| `prompts/synthesis_chat_dump.md`       | Extraction prompt         |
| `src/components/BrainDumpPanel.jsx`    | Dump analysis UI          |
| `test/api/handlers/notes.test.js`      | Unit tests                |
| `test/integration/dump-parser.test.js` | Integration tests         |

## Files to Modify

| File                     | Changes                                                    |
| ------------------------ | ---------------------------------------------------------- |
| `api/data.js`            | Register `notes`, `notes-extract`, `notes-link` resources  |
| `src/synthesisWorker.js` | Add `chat_dump` prompt support                             |
| `src/api.js`             | Add `extractDump()`, `createNote()`, `linkNotes()` methods |

## Dependencies

- Phase T1: Task System (COMPLETE ✓) — uses `rel_entities` table
- Phase 9: REL Hardening (COMPLETE ✓) — uses synthesis cascade
- `src/synthesisWorker.js` — already working LLM cascade

## Threat Model

| Surface            | Risk   | Mitigation                                 |
| ------------------ | ------ | ------------------------------------------ |
| LLM cost overrun   | HIGH   | Pre-flight cost estimate + chunking limits |
| Large dump memory  | MEDIUM | Streaming chunk processing                 |
| Duplicate entities | LOW    | Deduplicate by title similarity            |

---

**TDD Flow:**

1. RED: Write failing test for dump parsing
2. GREEN: Implement Note CRUD + chunking + LLM extraction
3. REFACTOR: Clean up duplicate detection

**Verification:**

- Run `npm test -- test/integration/dump-parser.test.js`
- Manual: Upload 5000-char dump → verify Note entities created
