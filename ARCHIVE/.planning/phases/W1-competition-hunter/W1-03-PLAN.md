# W1-03-PLAN.md — Competition Hunter: Wire Existing Agents

**Phase:** W1: Working Workflows  
**Plan:** 3/4  
**Type:** auto  
**Wave:** 2  
**Dependencies:** [W1-01, W1-02]  
**Files Modified:** []  
**Autonomous:** true  
**Requirements:** [W1-03]

---

## Objective

Wire the existing Competition Research and Competition Submitter agents into a working E2E pipeline. The agents exist in `public/agents/pipelines/` but need workflow wiring to produce Campaign, Task, and Metric entities.

## Success Criteria

1. Competition research runs → extracts structured competition data
2. Competitions scored and ranked (5.0+ threshold)
3. Style detection routes to appropriate writer agents
4. Human review gate before submission
5. Submission creates Campaign + Task + Metric entities in REL

## Tasks

### W1-03-T1: Verify competition workflow template in database

**File:** `public/agents/workflows/competition-batch-submit.json` (already exists, verify)

The template exists with steps: research → score → style_detect → route_to_writer → review → submit

```javascript
// In workflow handler: verify template exists and is valid
// GET: verify-template?id=competition-batch-submit
```

### W1-03-T2: Add Campaign entity creation on workflow start

**File:** `api/_lib/handlers/competitionPipeline.js` (NEW)

When competition pipeline starts, create Campaign entity:

```javascript
export async function createCompetitionCampaign({ workflowInstance, db }) {
  const { id: instanceId, template_id, inputs, project_id } = workflowInstance;

  // Create Campaign entity for this competition run
  const campaignUri = `campaign:competition-${instanceId}`;

  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Campaign', 'competition', ?, 'active', ?)`,
    [
      campaignUri,
      `Competition hunt run ${new Date().toISOString().split('T')[0]}`,
      JSON.stringify({
        workflow_instance_id: instanceId,
        template_id: template_id,
        started_at: new Date().toISOString(),
        status: 'active',
      }),
    ]
  );

  // Link to project if exists
  if (project_id) {
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'part_of')`,
      [campaignUri, `project:${project_id}`]
    );
  }

  return campaignUri;
}
```

### W1-03-T3: Create Task entities for each competition found

**File:** `api/_lib/handlers/competitionPipeline.js` (extend)

After research step completes, create Task entities for each competition:

```javascript
export async function createCompetitionTasks({
  researchOutput,
  campaignUri,
  db,
}) {
  // Parse research output (competition data)
  const competitions = parseCompetitionData(researchOutput);
  const createdTasks = [];

  for (const comp of competitions) {
    if (comp.score < 5.0) continue; // Only create tasks for viable competitions

    const taskUri = `task:competition-${comp.id}`;

    await db.execute(
      `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
       VALUES (?, 'Task', 'competition', ?, 'pending', ?)`,
      [
        taskUri,
        `Competition: ${comp.title} (Prize: £${comp.prize_value})`,
        JSON.stringify({
          competition_id: comp.id,
          title: comp.title,
          prize_value: comp.prize_value,
          deadline: comp.deadline,
          score: comp.score,
          style: comp.style,
          url: comp.url,
          campaign_uri: campaignUri,
        }),
      ]
    );

    // Link Task to Campaign
    await db.execute(
      `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
       VALUES (?, ?, 'part_of')`,
      [taskUri, campaignUri]
    );

    createdTasks.push({ uri: taskUri, competition: comp });
  }

  return createdTasks;
}
```

### W1-03-T4: Add Metric entity on submission complete

**File:** `api/_lib/handlers/competitionPipeline.js` (extend)

When submission step completes, create Metric entity:

```javascript
export async function createSubmissionMetric({
  submissionData,
  campaignUri,
  db,
}) {
  const { competition_id, submitted_at, confirmation, status } = submissionData;

  // Create Metric entity
  const metricUri = `metric:submission-${competition_id}-${Date.now()}`;

  await db.execute(
    `INSERT INTO rel_entities (uri, type, domain, l1_summary, status, metadata)
     VALUES (?, 'Metric', 'workflow', ?, 'complete', ?)`,
    [
      metricUri,
      `Competition submission: ${status}`,
      JSON.stringify({
        metric_type: 'competition_submission',
        competition_id: competition_id,
        submitted_at: submitted_at,
        confirmation: confirmation,
        status: status,
        campaign_uri: campaignUri,
      }),
    ]
  );

  // Link Metric to Campaign
  await db.execute(
    `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
     VALUES (?, ?, 'produces')`,
    [campaignUri, metricUri]
  );

  // Link Metric to Task
  await db.execute(
    `INSERT INTO rel_entity_links (from_uri, to_uri, relation_type)
     VALUES (?, ?, 'produces')`,
    [`task:competition-${competition_id}`, metricUri]
  );

  return metricUri;
}
```

### W1-03-T5: Wire workflow completion to entity creation

**File:** `src/workflows.js` (extend)

Hook into workflow completion to create all entities:

```javascript
// In onTaskComplete() or new onWorkflowComplete():
// After competition-batch-submit completes:

async function onCompetitionWorkflowComplete(instance) {
  const { id: instanceId, template_id } = instance;

  if (template_id !== 'competition-batch-submit') return;

  // 1. Create Campaign (if not already created at start)
  const campaignUri = await createCompetitionCampaign({
    workflowInstance: instance,
    db,
  });

  // 2. Parse research output and create Tasks
  const stepResults = JSON.parse(instance.step_results || '{}');
  const researchOutput = stepResults['research']?.output_uris?.[0];

  if (researchOutput) {
    await createCompetitionTasks({
      researchOutput,
      campaignUri,
      db,
    });
  }

  // 3. Parse submission output and create Metric
  const submitOutput = stepResults['submit']?.output_uris?.[0];

  if (submitOutput) {
    const submissionData = parseSubmissionOutput(submitOutput);
    await createSubmissionMetric({
      submissionData,
      campaignUri,
      db,
    });
  }
}
```

## Files to Create

| File                                       | Purpose                                                |
| ------------------------------------------ | ------------------------------------------------------ |
| `api/_lib/handlers/competitionPipeline.js` | Campaign/Task/Metric creation for competition workflow |

## Files to Modify

| File               | Changes                                     |
| ------------------ | ------------------------------------------- |
| `src/workflows.js` | Add competition workflow completion handler |
| `api/data.js`      | Register competition pipeline endpoints     |

## Dependencies

- W1-01: YouTube Pipeline — workflow engine fixes
- W1-02: Content Factory — workflow pattern to follow
- `public/agents/pipelines/competition-research.md` — agent exists
- `public/agents/pipelines/competition-submitter.md` — agent exists

## Threat Model

| Surface                     | Risk   | Mitigation                                    |
| --------------------------- | ------ | --------------------------------------------- |
| Competition data parsing    | MEDIUM | Validate required fields before creating Task |
| Duplicate Campaign creation | LOW    | Check existing by instance_id                 |
| Submission status tracking  | MEDIUM | Parse confirmation from submitter output      |

## Verification

- [ ] competition-batch-submit template loads
- [ ] Research step → Competition entities created in REL
- [ ] Each competition → Task entity with score metadata
- [ ] Submit step → Metric entity with submission status
- [ ] Campaign links to all Tasks and Metrics via rel_entity_links

---

**Objective:** Working competition pipeline producing Campaign + Task + Metric entities
