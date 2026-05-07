# S1-03-PLAN.md — Auto-categorize Staging

**Phase:** S1: Intelligent Sorting  
**Plan:** 3/4  
**Type:** auto  
**Created:** 2026-04-22  
**Status:** ⏳ PENDING

---

## Objective

Auto-categorize staging items → Note entities with domain mapping

## Success Criteria

1. When item moves out of staging → analyze content
2. Assign domain based on content keywords (chat_dump, idea, insight, decision)
3. Create Note entity with domain mapping
4. Auto-create links to related entities (if found)
5. Trigger synthesis if high-value content detected

## Tasks

### S1-03-T1: Create domain classifier

**File:** `api/_lib/handlers/staging.js` (extend existing)

```javascript
// On moveToFolder action — add auto-categorization
if (action === 'moveToFolder') {
  const { file_id, folder_path, content } = req.body;

  // 1. Analyze content for domain
  const domain = classifyStagingContent(content);

  // 2. If high-value, create Note entity
  if (domain.confidence > 0.7) {
    const noteUri = `note:${crypto.randomUUID()}`;
    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, l2_insight, status, metadata)
       VALUES (?, 'Note', ?, ?, ?, 'pending', ?)`,
      [
        noteUri,
        domain.value,
        content.substring(0, 200),
        content.substring(200, 500),
        JSON.stringify({
          source: 'staging_auto',
          confidence: domain.confidence,
          signals: domain.signals,
        }),
      ]
    );

    // 3. Create staging → note link
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'generated_by')`,
      [`staging:${file_id}`, noteUri]
    );
  }

  // Continue with existing moveToFolder logic...
}

function classifyStagingContent(content) {
  const text = content.toLowerCase();

  // Domain signals
  const signals = {
    chat_dump: [/chat \d+|conversation|meeting|session|discord|slack/i],
    idea: [/idea| brainstorm|what if|concept|could we/i],
    insight: [/realized|discovered|figured out|founded that/i],
    decision: [/decided|going with|choosing|going to|i will/i],
    action: [/todo|need to|should|must|action item|task/i],
  };

  let bestMatch = 'unclassified';
  let bestScore = 0;
  const matchedSignals = [];

  for (const [domain, patterns] of Object.entries(signals)) {
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        matchedSignals.push(domain);
      }
    }
  }

  // Score based on signal count
  const score = Math.min(matchedSignals.length * 0.2, 1.0);

  return {
    value: bestMatch,
    confidence: score,
    signals: matchedSignals,
  };
}
```

### S1-03-T2: Wire to existing staging moveToFolder

**Modify:** `api/_lib/handlers/staging.js` (existing handler)

Already exists — extend with auto-categorization logic above.

### S1-03-T3: Add synthesis trigger for high-value content

**File:** `api/_lib/handlers/staging.js` (extend)

```javascript
// After creating Note entity
if (domain.value === 'idea' || domain.value === 'insight') {
  // Trigger synthesis flag
  await db.execute(
    'UPDATE rel_entities SET status = ?, status_detail = ? WHERE uri = ?',
    ['pending_synthesis', 'auto_categorized', noteUri]
  );
}
```

## Files to Modify

| File                           | Changes                                                          |
| ------------------------------ | ---------------------------------------------------------------- |
| `api/_lib/handlers/staging.js` | Add `classifyStagingContent()`, auto-create Note on moveToFolder |

## Dependencies

- S1-02: Project Suggestion Engine (can run parallel) — same Note infrastructure

## Threat Model

| Surface           | Risk   | Mitigation                                |
| ----------------- | ------ | ----------------------------------------- |
| Misclassification | MEDIUM | Require 2+ signals for domain assignment  |
| Duplicate notes   | LOW    | Check existing Note links before creating |

---

**Verification:**

- Move item from staging → verify Note created with domain
- Check signals logged in metadata
- Verify synthesis triggered for ideas/insights
