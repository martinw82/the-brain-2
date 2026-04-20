# NEXT PLAN - Workflow REL Integration

> Created: 2026-04-19  
> Status: Ready for execution
> From: Claude conversation - zero-breakage workflow integration

---

## Overview

Connect the workflow system (JSON → Dispatcher → Worker → Gate) to REL for full visibility without breaking existing execution. Keep JSON as source of truth, add REL as queryable side-effect.

---

## Current State

- 8+ workflow JSON files in `/agents/workflows/`
- UI shows ~12 selectable workflows
- 0 workflows in REL
- Works: JSON → Dispatcher → Worker → Trust Gate

---

## Target State

- Workflows mirrored in REL (definition + execution tracking)
- Workers/Agents registered in REL
- Full execution chain queryable: Definition → Run → Steps → Worker links
- brain-context shows active_runs, pending_tasks, worker_health

---

## Phase 1: Lock REL Registry

### Add entity types to relRegistry.js (or constants):

```javascript
export const ENTITY_TYPES = {
  Workflow: { domain: 'workflow_def', triage: 'light' },
  WorkflowRun: { domain: 'execution', triage: 'light' },
  Task: { domain: 'workflow_step', triage: 'light' },
  Agent: { domain: 'worker', triage: 'light' },
};

export const RELATION_TYPES = [
  'runs', 'executed_by', 'contains_step', 'outputs', 'part_of',
  'generates', 'converts_to', 'depends_on', 'replaces', 'relates_to', 'failed', 'succeeded_by'
];
```

### Status: [ ] Not started

---

## Phase 2: Mirror Workflow Definitions (One-Time + UI Hook)

### 2a: One-time sync script
Sync existing JSON files to REL:

```sql
INSERT INTO rel_entities (uri, name, type, domain, status, metadata) 
VALUES ('workflow:b2b-outreach', 'B2B Outreach', 'Workflow', 'workflow_def', 'active', 
'{"json_path":"/agents/workflows/b2b-outreach-system.json","version":1,"steps_count":7}');
```

### 2b: UI hook on saveWorkflow()
Add fire-and-forget insert in saveWorkflow() handler.

### Status: [ ] Not started

---

## Phase 3: Track Execution & Steps (Core)

Patch WorkflowRunner with fire-and-forget REL inserts:

### 3a: On Run Start
```javascript
const runUri = 'run:' + workflowUri.replace('workflow:','') + '-' + Date.now();
await db.execute('INSERT INTO rel_entities ...', [runUri, name, 'WorkflowRun', 'execution', 'running', metadata])
  .catch(console.error);
```

### 3b: Link Run → Workflow
```javascript
await db.execute('INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, "runs")', [runUri, workflowUri])
  .catch(console.error);
```

### 3c: On Step Dispatch
```javascript
const taskUri = runUri + ':step-' + stepIndex;
await db.execute('INSERT INTO rel_entities ...', [taskUri, step.name, 'Task', 'workflow_step', status, metadata])
  .catch(console.error);
```

### 3d: Link Run → Task
```javascript
await db.execute('INSERT INTO rel_entity_links (source_uri, target_uri, relation_type) VALUES (?, ?, "contains_step")', [runUri, taskUri])
  .catch(console.error);
```

### 3e: On Result Return
```javascript
await db.execute('UPDATE rel_entities SET status="complete", metadata=JSON_SET(...) WHERE uri=?', [taskUri])
  .catch(console.error);
```

**Key:** All wrapped in `.catch(console.error)` - if REL fails, workflow continues.

### Status: [ ] Not started

---

## Phase 4: Register Workers/Agents in REL

### 4a: Insert worker anchors
```sql
INSERT INTO rel_entities (uri, name, type, domain, status, metadata) VALUES 
('agent:openclaw-primary', 'OpenClaw Main', 'Agent', 'worker', 'online', '{"capabilities":["text","code"],"host":"local"}'),
('agent:scraper-alibaba', 'Scraper Box', 'Agent', 'worker', 'online', '{"capabilities":["web.scrape"],"host":"10.0.0.5"}');
```

### 4b: Link Task → Worker on dispatch
```javascript
await db.execute('INSERT INTO rel_entity_links ... VALUES (?, ?, "executed_by")', [taskUri, 'agent:' + workerId])
  .catch(console.error);
```

### Status: [ ] Not started

---

## Phase 5: Verify & Wire to Briefing

### 5a: Run full workflow test → verify chain in REL
```sql
SELECT e.uri, e.type, e.domain, e.status, l.source_uri, l.target_uri, l.relation_type 
FROM rel_entities e LEFT JOIN rel_entity_links l ON e.uri = l.source_uri 
WHERE e.domain IN ('execution','workflow_step') ORDER BY e.created_at DESC LIMIT 10;
```

### 5b: Update brain-context endpoint
```javascript
{
  active_runs: [{uri, workflow, status, steps_completed, steps_total}],
  pending_tasks: [{uri, step_name, worker, gate_status}],
  worker_health: [{agent, status, recent_success_rate}]
}
```

### Status: [ ] Not started

---

## Pre-Flight Checklist

- [ ] relRegistry.js updated with types
- [ ] Relation types added
- [ ] One-time sync script created
- [ ] WorkflowRunner patched with fire-and-forget inserts
- [ ] Agent anchors inserted
- [ ] Test run executed
- [ ] brain-context endpoint updated

---

## Dependencies

- Phase 1 before Phase 2
- Phase 2 before Phase 3
- Phase 3 + 4 can run in parallel
- Phase 5 after 3+4

---

## Related Docs

- REL v2 schema (10 base types): See memory/2026-04-19.md
- Workflow JSON files: /agents/workflows/*.json
- Migration SQL: Already executed (domain columns added)

---

_Last updated: 2026-04-19_