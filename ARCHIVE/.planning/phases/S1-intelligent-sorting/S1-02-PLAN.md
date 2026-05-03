# S1-02-PLAN.md — Project Suggestion Engine

**Phase:** S1: Intelligent Sorting  
**Plan:** 2/4  
**Type:** auto  
**Created:** 2026-04-22  
**Status:** ⏳ PENDING

---

## Objective

Query existing Projects in REL → suggest project matches for Notes based on content similarity

## Success Criteria

1. When Note created/edited → query existing Projects
2. Calculate relevance score based on: title match, domain match, content similarity
3. Return top 3 suggested projects with scores
4. User can select project → creates `note → project` link
5. UI shows suggestions in Note editor

## Tasks

### S1-02-T1: Create project suggestion logic

**File:** `api/_lib/handlers/projects.js` (extend existing)

```javascript
// GET: notes-suggest?note_id=X — suggest projects for a note
if (resource === 'notes-suggest' && req.method === 'GET') {
  const { note_id } = req.query;

  // 1. Get note content
  const [noteRows] = await db.execute(
    'SELECT * FROM rel_entities WHERE uri = ?',
    [note_id]
  );
  if (!noteRows.length) return err(res, 'Note not found', 404);
  const note = noteRows[0];

  // 2. Query all active Projects
  const [projects] = await db.execute(
    `SELECT * FROM rel_entities 
     WHERE type = 'Project' AND status != 'archived'`
  );

  // 3. Score each project
  const scored = projects.map((project) => ({
    project,
    score: calculateRelevanceScore(note, project),
  }));

  // 4. Sort by score, return top 3
  scored.sort((a, b) => b.score - a.score);
  return ok(res, { suggestions: scored.slice(0, 3) });
}

function calculateRelevanceScore(note, project) {
  let score = 0;
  const noteText =
    `${note.l1_summary} ${note.l2_insight} ${note.content}`.toLowerCase();
  const projectText =
    `${project.l1_summary} ${project.name} ${project.domain}`.toLowerCase();

  // Title word overlap (40%)
  const titleWords = project.name.toLowerCase().split(/\s+/);
  for (const word of titleWords) {
    if (word.length > 3 && noteText.includes(word)) score += 0.4;
  }

  // Domain match (30%)
  if (note.domain === project.domain) score += 0.3;

  // Content keyword overlap (30%)
  const keywords = extractKeywords(projectText);
  for (const kw of keywords) {
    if (noteText.includes(kw)) score += 0.1;
  }

  return Math.min(score, 1.0);
}
```

### S1-02-T2: Create note → project link handler

**File:** `api/_lib/handlers/notes.js` (extend)

```javascript
if (resource === 'notes-link-project' && req.method === 'POST') {
  const { note_uri, project_uri } = req.body;

  // Create link: note → project (part_of)
  await db.execute(
    `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type, metadata)
     VALUES (?, ?, 'part_of', ?)`,
    [note_uri, project_uri, JSON.stringify({ source: 'suggestion' })]
  );

  // Update note domain to match project
  const [projectRows] = await db.execute(
    'SELECT domain FROM rel_entities WHERE uri = ?',
    [project_uri]
  );
  await db.execute(
    'UPDATE rel_entities SET domain = ?, updated_at = NOW() WHERE uri = ?',
    [projectRows[0].domain, note_uri]
  );

  return ok(res, { success: true, link: 'part_of' });
}
```

### S1-02-T3: Wire to BrainDumpPanel UI

**File:** `src/components/BrainDumpPanel.jsx` (extend)

```javascript
function BrainDumpPanel() {
  const [suggestions, setSuggestions] = useState([]);

  async function handleSelectProject(note, project) {
    await api.post('/api/data?resource=notes-link-project', {
      note_uri: note.uri,
      project_uri: project.uri,
    });
    // Remove from unsuggested list
    setSuggestions((prev) => prev.filter((s) => s.uri !== note.uri));
  }

  return (
    <div className="dump-panel">
      {extracted.map((entity) => (
        <div key={entity.title}>
          <NotePreview entity={entity} />
          <ProjectSuggestions
            noteId={entity.uri}
            onSelect={handleSelectProject}
          />
        </div>
      ))}
    </div>
  );
}
```

## Files to Modify

| File                                | Changes                                              |
| ----------------------------------- | ---------------------------------------------------- |
| `api/_lib/handlers/projects.js`     | Add `notes-suggest` endpoint                         |
| `api/_lib/handlers/notes.js`        | Add `notes-link-project` endpoint                    |
| `src/components/BrainDumpPanel.jsx` | Add suggestion display                               |
| `src/api.js`                        | Add `getProjectSuggestions()`, `linkNoteToProject()` |

## Dependencies

- S1-01: Hybrid Dump Parser (must complete first) — creates Note entities

## Threat Model

| Surface                    | Risk   | Mitigation                           |
| -------------------------- | ------ | ------------------------------------ |
| False positive suggestions | MEDIUM | Threshold score (0.3 min)            |
| Circular links             | LOW    | Check existing links before creating |

---

**Verification:**

- Create Note → verify suggestions returned with scores
- Link note to project → verify link created in `rel_entity_links`
