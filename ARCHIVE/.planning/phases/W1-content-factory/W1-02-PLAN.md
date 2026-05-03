# W1-02-PLAN.md — Content Factory: Wire Existing Agents to Workflow

**Phase:** W1: Working Workflows  
**Plan:** 2/4  
**Type:** auto  
**Wave:** 1  
**Dependencies:** []  
**Files Modified:** []  
**Autonomous:** true  
**Requirements:** [W1-02]

---

## Objective

Wire existing content agents to the workflow system. Use existing agent definitions in `public/agents/youtube/` and create workflow templates that connect them for multi-step content creation (not just YouTube).

## Success Criteria

1. Content agents (script, storyboard, keywords, retention) can be invoked via workflow
2. Output from one agent feeds into next agent as input
3. Full content pipeline runs without manual intervention
4. Each run creates Asset + related Note entities in REL

## Tasks

### W1-02-T1: Create content-factory workflow template

**File:** `public/agents/workflows/content-factory.json` (NEW)

```json
{
  "workflows": [
    {
      "id": "content-factory",
      "name": "Content Factory Pipeline",
      "description": "Multi-stage content creation: research → write → optimize → package. Adapts to any content type.",
      "icon": "🏭",
      "inputs": [
        {
          "key": "content_type",
          "label": "Content Type",
          "type": "select",
          "options": ["article", "video", "social", "email"],
          "required": true
        },
        { "key": "topic", "label": "Topic", "type": "text", "required": true },
        {
          "key": "target_audience",
          "label": "Target Audience",
          "type": "text",
          "required": false
        }
      ],
      "steps": [
        {
          "id": "research",
          "label": "Research Topic",
          "capability": "content.research",
          "agent": "system-youtube-research-v1",
          "execution_location": "brain",
          "sop": "Research topic comprehensively. Find data, statistics, expert quotes, unique angles. Output: RESEARCH_{topic}_{date}.md",
          "auto_assign": true,
          "outputs": ["content-factory/research/{topic}_{date}.md"]
        },
        {
          "id": "write",
          "label": "Write Content",
          "capability": "content.write",
          "agent": "system-youtube-script-v1",
          "execution_location": "brain",
          "depends_on": ["research"],
          "sop": "Write content based on research. Adapt format to content_type (article: long-form, video: segmented script, social: punchy, email: persuasion). Output: CONTENT_{topic}_{date}.md",
          "auto_assign": true,
          "outputs": ["content-factory/content/{topic}_{date}.md"]
        },
        {
          "id": "optimize",
          "label": "Optimize Content",
          "capability": "content.optimize",
          "agent": "system-youtube-retention-v1",
          "execution_location": "brain",
          "depends_on": ["write"],
          "sop": "Analyze content for engagement, clarity, SEO. Suggest improvements. Output: OPTIMIZE_{topic}_{date}.md",
          "auto_assign": true,
          "outputs": ["content-factory/optimize/{topic}_{date}.md"]
        },
        {
          "id": "package",
          "label": "Package for Distribution",
          "capability": "content.publish",
          "execution_location": "brain",
          "depends_on": ["optimize"],
          "sop": "Final polish: headlines, meta descriptions, calls-to-action. Prepare final package. Output: FINAL_{topic}_{date}.md",
          "auto_assign": true,
          "outputs": ["content-factory/final/{topic}_{date}.md"]
        }
      ],
      "triggers": ["manual", "on_schedule_daily"]
    }
  ]
}
```

### W1-02-T2: Add agent routing based on content_type

**File:** `src/workflows.js` (extend)

Modify step routing to select different agents based on content_type input:

```javascript
// In executeStep(), add content_type-aware agent selection:
// If content_type is "video" → use youtube agents
// If content_type is "article" → use article agents
// If content_type is "social" → use social agents

const contentType = instance.inputs?.content_type || 'article';
const agentMap = {
  video: {
    research: 'system-youtube-research-v1',
    script: 'system-youtube-script-v1',
    optimize: 'system-youtube-retention-v1',
    storyboard: 'system-youtube-storyboard-v1',
    keywords: 'system-youtube-keywords-v1',
  },
  article: {
    research: 'system-youtube-research-v1', // reuse
    write: 'system-youtube-script-v1', // adapt for article
    optimize: 'system-youtube-retention-v1',
  },
  social: {
    write: 'system-youtube-script-v1',
    optimize: 'system-youtube-keywords-v1',
  },
};

// Look up agent by capability + content_type
const mappedAgent = agentMap[contentType]?.[step.capability] || step.agent;
```

### W1-02-T3: Create Note entity for content output

**File:** `api/_lib/handlers/contentFactory.js` (NEW)

When content pipeline completes, create Note entity linking to all outputs:

```javascript
export async function createContentNote({ workflowInstance, outputs, db }) {
  const { id: instanceId, template_id, inputs, project_id } = workflowInstance;

  // Parse outputs
  const outputUris = outputs.map((o) => o.uri);

  // Create Note entity summarizing the content
  const noteUri = `note:content-factory-${instanceId}`;
  const contentType = inputs?.content_type || 'article';
  const topic = inputs?.topic || 'untitled';

  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, l2_insight, status, metadata)
     VALUES (?, 'Note', ?, ?, ?, 'complete', ?)`,
    [
      noteUri,
      contentType,
      `Content factory output: ${topic}`,
      `Created via ${template_id} workflow. ${outputUris.length} output files.`,
      JSON.stringify({
        content_type: contentType,
        topic: topic,
        workflow_instance_id: instanceId,
        output_uris: outputUris,
        created_at: new Date().toISOString(),
      }),
    ]
  );

  // Link Note to Asset entities
  for (const uri of outputUris) {
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'generated_from')`,
      [noteUri, uri]
    );
  }

  // Link to project if exists
  if (project_id) {
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'part_of')`,
      [noteUri, `project:${project_id}`]
    );
  }

  return { noteUri, outputUris };
}
```

### W1-02-T4: Wire to existing synthesis for output extraction

**Reuse:** `src/synthesisWorker.js` — after content creation, run synthesis to extract any additional entities.

Add to workflow completion handler:

```javascript
// After content-factory workflow completes:
async function onWorkflowComplete(instance) {
  // 1. Create Asset entities (from W1-01)
  await createWorkflowAsset(instance);

  // 2. Create Note for content summary
  await createContentNote({
    workflowInstance: instance,
    outputs: collectedOutputs,
    db,
  });

  // 3. Run synthesis to extract any additional entities
  const finalContent = await readFile(finalOutputPath);
  await synthesisWorker.process({
    text: finalContent,
    type: 'content_output',
    prompt: 'content_extraction',
  });
}
```

## Files to Create

| File                                           | Purpose                            |
| ---------------------------------------------- | ---------------------------------- |
| `public/agents/workflows/content-factory.json` | Content factory workflow template  |
| `api/_lib/handlers/contentFactory.js`          | Note creation on workflow complete |

## Files to Modify

| File               | Changes                                |
| ------------------ | -------------------------------------- |
| `src/workflows.js` | Add content_type-aware agent selection |
| `api/data.js`      | Register workflow templates            |

## Dependencies

- W1-01: YouTube Pipeline (should complete first) — fixes workflow engine
- `public/agents/youtube/` — existing agent definitions

## Threat Model

| Surface                 | Risk   | Mitigation                          |
| ----------------------- | ------ | ----------------------------------- |
| Agent selection logic   | MEDIUM | Default to step.agent if no mapping |
| Note duplicate creation | LOW    | Check existing Note by instance_id  |

## Verification

- [ ] Content factory template loads
- [ ] Start with content_type=video → uses YouTube agents
- [ ] Start with content_type=article → uses adapted agents
- [ ] Workflow complete → Note + Asset entities created
- [ ] Note linked to output files via rel_entity_links

---

**Objective:** Wired content agents producing Note + Asset entities
