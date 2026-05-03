# S1-04-PLAN.md — Content → REL Entity Linking

**Phase:** S1: Intelligent Sorting  
**Plan:** 4/4  
**Type:** auto  
**Created:** 2026-04-22  
**Status:** ⏳ PENDING

---

## Objective

Create relational links between Note entities and suggested projects

## Success Criteria

1. When Note created → automatically query existing entities
2. Find related: Projects (same domain), other Notes (similar content), Tasks (mentioned actions)
3. Create `rel_entity_links` for strong matches (score > 0.5)
4. Show link suggestions in Note detail view
5. User can approve/reject suggestions

## Tasks

### S1-04-T1: Create auto-link engine

**File:** `api/_lib/handlers/notes.js` (extend)

```javascript
if (resource === 'notes-auto-link' && req.method === 'POST') {
  const { note_uri } = req.body;

  // 1. Get note content
  const [noteRows] = await db.execute(
    'SELECT * FROM rel_entities WHERE uri = ?',
    [note_uri]
  );
  if (!noteRows.length) return err(res, 'Note not found', 404);
  const note = noteRows[0];

  // 2. Find related entities
  const related = await findRelatedEntities(note, db);

  // 3. Create links for strong matches (score > 0.5)
  const linksCreated = [];
  for (const entity of related) {
    if (entity.score > 0.5) {
      await db.execute(
        `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)`,
        [
          note_uri,
          entity.uri,
          entity.relation_type,
          JSON.stringify({ score: entity.score, source: 'auto_link' }),
        ]
      );
      linksCreated.push(entity);
    }
  }

  return ok(res, {
    links_created: linksCreated.length,
    suggestions: related.filter((e) => e.score <= 0.5),
  });
}

async function findRelatedEntities(note, db) {
  const related = [];
  const noteText = `${note.l1_summary} ${note.l2_insight}`.toLowerCase();

  // 1. Find Projects with same domain
  const [projects] = await db.execute(
    `SELECT * FROM rel_entities WHERE type = 'Project' AND domain = ? AND uri != ?`,
    [note.domain, note.uri]
  );
  for (const project of projects) {
    related.push({
      uri: project.uri,
      type: project.type,
      name: project.name,
      score: 0.8, // High score for domain match
      relation_type: 'part_of',
    });
  }

  // 2. Find Notes with similar content
  const [notes] = await db.execute(
    `SELECT * FROM rel_entities WHERE type = 'Note' AND uri != ?`,
    [note.uri]
  );
  for (const other of notes) {
    const otherText = `${other.l1_summary} ${other.l2_insight}`.toLowerCase();
    const similarity = calculateTextSimilarity(noteText, otherText);
    if (similarity > 0.3) {
      related.push({
        uri: other.uri,
        type: other.type,
        name: other.l1_summary,
        score: similarity,
        relation_type: 'relates_to',
      });
    }
  }

  // 3. Find Tasks mentioned in content
  const taskMentions = note.l2_insight.match(/task[:\s]+(\w+)/gi) || [];
  for (const mention of taskMentions) {
    const taskName = mention.replace(/task[:\s]+/i, '').trim();
    const [tasks] = await db.execute(
      `SELECT * FROM rel_entities WHERE type = 'Task' AND l1_summary LIKE ?`,
      [`%${taskName}%`]
    );
    for (const task of tasks) {
      related.push({
        uri: task.uri,
        type: task.type,
        name: task.l1_summary,
        score: 0.9, // High score for explicit mention
        relation_type: 'generated_by',
      });
    }
  }

  return related;
}

function calculateTextSimilarity(text1, text2) {
  const words1 = new Set(text1.split(/\s+/).filter((w) => w.length > 3));
  const words2 = new Set(text2.split(/\s+/).filter((w) => w.length > 3));
  const intersection = [...words1].filter((w) => words2.has(w));
  const union = new Set([...words1, ...words2]);
  return intersection.length / union.size;
}
```

### S1-04-T2: Create link suggestion UI

**File:** `src/components/NoteDetailPanel.jsx` (NEW or extend existing)

```javascript
function NoteDetailPanel({ noteUri }) {
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    loadSuggestions();
  }, [noteUri]);

  async function loadSuggestions() {
    const result = await api.get(
      `/api/data?resource=notes-suggest-links&note_uri=${noteUri}`
    );
    setSuggestions(result.suggestions || []);
  }

  async function handleApproveLink(suggestion) {
    await api.post('/api/data?resource=notes-link-approve', {
      note_uri: noteUri,
      target_uri: suggestion.uri,
      relation_type: suggestion.relation_type,
    });
    loadSuggestions();
  }

  return (
    <div className="note-links">
      <h4>Related Entities</h4>
      <ul>
        {suggestions.map((s) => (
          <li key={s.uri}>
            <span>
              {s.type}: {s.name}
            </span>
            <span className="score">{Math.round(s.score * 100)}%</span>
            <button onClick={() => handleApproveLink(s)}>Approve</button>
            <button>Reject</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### S1-04-T3: Integration test

**Test:** `test/integration/note-linking.test.js`

```javascript
test('auto-linking creates strong matches', async () => {
  // Create note with domain X
  const note = await createNote({ domain: 'idea', l1_summary: 'test idea' });

  // Create project with same domain
  const project = await createProject({ domain: 'idea', name: 'Test Project' });

  // Run auto-link
  const result = await api.post('/api/data?resource=notes-auto-link', {
    note_uri: note.uri,
  });

  // Verify link created
  expect(result.links_created).toBeGreaterThan(0);

  // Verify suggestion shown for weak match
  const links = await getLinks(note.uri);
  expect(links.some((l) => l.uri === project.uri)).toBe(true);
});
```

## Files to Modify

| File                                 | Changes                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| `api/_lib/handlers/notes.js`         | Add `notes-auto-link`, `notes-suggest-links`, `notes-link-approve` |
| `src/components/NoteDetailPanel.jsx` | Add link suggestions UI                                            |
| `src/api.js`                         | Add `autoLinkNote()`, `getLinkSuggestions()`, `approveLink()`      |

## Dependencies

- S1-02: Project Suggestion Engine — reuse suggestion logic
- S1-03: Auto-categorize — creates Note entities with domains

## Threat Model

| Surface         | Risk   | Mitigation                           |
| --------------- | ------ | ------------------------------------ |
| Link spam       | MEDIUM | Threshold score (0.5 min)            |
| Duplicate links | LOW    | ON DUPLICATE KEY UPDATE              |
| Circular links  | LOW    | Check existing links before creating |

---

**Verification:**

- Create Note → run auto-link → verify strong matches linked
- Note detail view shows weak suggestions for approval
- Approve link → verify link created
