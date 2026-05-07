<!-- ARCHIVED — superseded by REF_DOCS/REL_DICTIONARY_V3.md -->
# REL Dictionary v2

Document type definitions and tag taxonomy for the Relational Entity Graph.

> **Version 2 - 2026-04-19** - Future-proof schema with domains
> Previously: 8 types (Asset, Guideline, Decision, Outcome, Note, Conversation, Workflow, Step)
> Now: 10 base types + infinite domains

---

## Entity Types v2 (The "Never Grow" Registry)

10 base types, infinite domains. Never add a new type — add a new domain value instead.

| Base Type | What It Covers | Example Domains | Example URI |
|-----------|---------------|-----------------|-------------|
| **Person** | You, contacts, leads, clients | `identity`, `lead`, `client`, `prospect` | `person:lead:electrician-bham-001` |
| **Organisation** | Businesses, agencies, companies | `business`, `agency`, `platform` | `org:meta`, `org:client-plumbing-co` |
| **Asset** | Websites, videos, docs, templates | `website`, `video`, `script`, `template`, `ad_creative` | `asset:website:bham-electrician-com` |
| **Campaign** | Outreach batches, ad campaigns, content pushes | `outreach`, `meta_ads`, `content`, `client_project` | `campaign:outreach:plumbers-bham-2026-04` |
| **Revenue_Event** | Payments, invoices, spend, subscriptions | `sale`, `ad_spend`, `subscription`, `refund` | `revenue:sale:249-gbp-2026-04-18` |
| **Task** | Any actionable item | `outreach_task`, `build_task`, `review_task` | `task:review-week-2026-04-18` |
| **Review** | Weekly reviews, retros, audits | `weekly`, `monthly`, `project_retro` | `review:weekly:2026-04-18` |
| **Goal** | Targets, objectives, milestones, OKRs | `revenue`, `fitness`, `learning`, `client_acquisition`, `project` | `goal:revenue:1k-gbp-apr-2026` |
| **Metric** | Any performance data point | `workflow`, `ad_performance`, `energy`, `conversion` | `metric:workflow:outreach-run-001` |
| **Note** | Captures, ideas, chats, decisions | `idea`, `decision`, `chat_dump`, `blocker`, `insight` | `note:idea:fitness-app-concept` |

### Goal Entity Structure

Goals are user-level targets stored in the `goals` table and fully integrated with the REL system.

**Schema:**
```sql
CREATE TABLE goals (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  target_amount INT NOT NULL,
  current_amount INT DEFAULT 0,
  currency VARCHAR(8) DEFAULT 'GBP',
  timeframe VARCHAR(32) DEFAULT 'monthly',
  category VARCHAR(32) DEFAULT 'income',
  description TEXT DEFAULT NULL,           -- Rich context, why this goal matters
  parent_goal_id VARCHAR(36) DEFAULT NULL, -- FK to goals.id for hierarchies
  status VARCHAR(32) DEFAULT 'active',
  ...
  FOREIGN KEY (parent_goal_id) REFERENCES goals(id) ON DELETE CASCADE
);
```

**REL Entity:** Each goal auto-creates a `rel_entities` row with URI `brain://goal/{id}`, storing:
- `name` = goal title
- `l0_raw` = goal title
- `l1_summary` = truncated title
- `metadata` = `{ source_table: 'goals', description, parent_goal_id }`

**Hierarchy:** Goals support arbitrary-depth parent-child trees via `parent_goal_id`. Deleting a parent cascades to all descendants. UI renders nested indentation.

**Contributions:** `goal_contributions` table tracks progress — each entry links a project to a goal with `amount`, `date`, `notes`. Goal's `current_amount` is the sum of its contributions (and inherited from children if aggregating roll-ups — future enhancement).

**UI:** Managed via Settings → Goals & Targets or dashboard widget (TheBrain.jsx lines 2855–3330). Inline editing, description textarea, parent selection with cycle prevention.

### Domain Column

```sql
ALTER TABLE rel_entities 
ADD COLUMN domain VARCHAR(50) DEFAULT 'general',
ADD COLUMN external_id VARCHAR(255) DEFAULT NULL,
ADD COLUMN external_platform VARCHAR(50) DEFAULT NULL;
```

- `domain` — business area (general, lead, client, outreach, etc.)
- `external_id` — link to external systems (Stripe payment ID, Meta ad ID)
- `external_platform` — which external system (stripe, meta_ads, google)

---

## Intake / Staging Types

| Type | Domain | Description |
|------|--------|-------------|
| **Staging** | `intake` | Raw notes/ideas from staging area before filing |
| **Note** | `decision` | Decision made from intake |
| **Task** | `action_item` | Action created from intake |

---

## Workflow System Types

| Type | Domain | Description |
|------|--------|-------------|
| **Workflow** | `workflow_def` | Definition from JSON file |
| **WorkflowRun** | `execution` | One execution instance |
| **Task** | `workflow_step` | Step within a workflow run |
| **Agent** | `worker` | Worker that executes tasks |

---

## Status Values

| Status | Meaning |
|--------|---------|
| `pending` | Newly created, not yet processed |
| `active` | Currently being worked on |
| `complete` | Finished successfully |
| `failed` | Failed or errored |
| `orphaned` | Abandoned, no longer relevant |

### Status Detail (Synthesis)

| Status Detail | Meaning |
|--------------|---------|
| `pending_synthesis` | Awaiting AI summary generation |
| `auto_captured` | Auto-captured with high confidence |
| `llm_synthesis` | L0/L1/L2 summaries generated by LLM |
| `light_extraction` | Basic extraction without LLM |
| `stale` | Old, may need refresh |

---

## URI Format Reference

| Entity | URI Format | Example |
|--------|-----------|---------|
| File | `brain://project/filename.md` | `brain://myproj/research.md` |
| Project | `project:project-id` | `project:the-project` |
| Person | `person:domain:id` | `person:lead:electrician-001` |
| Organisation | `org:domain:name` | `org:plumbing-co` |
| Asset | `asset:domain:name` | `asset:website:bham-elec` |
| Campaign | `campaign:domain:name` | `campaign:outreach:bham-plumbers` |
| Revenue | `revenue:domain:id` | `revenue:sale:2026-04-18-001` |
| Workflow Definition | `workflow:id` | `workflow:b2b-outreach` |
| Workflow Run | `run:workflow-id:timestamp` | `run:b2b-outreach:202604191200` |
| Task | `task:run-id:step-n` | `task:run-b2b-outreach:202604191200:step-1` |
| Agent | `agent:worker-name` | `agent:scraper-alibaba` |

---

## Relationship Types (Generic - 12 Covers 99%)

```
produces      → Asset produced by Campaign
inputs_to     → Note feeds into Task
part_of       → Task part_of Review
tracks        → Metric tracks Goal
funded_by     → Asset funded_by Revenue_Event
generates     → Campaign generates Person(lead)
converts_to   → Person(lead) converts_to Person(client)
depends_on    → Task depends_on Task
replaces      → Asset(v2) replaces Asset(v1)
relates_to    → generic connection
failed        → Campaign failed (no conversions)
succeeded_by  → Campaign succeeded_by new Campaign
```

### Workflow-Specific Relations

```
runs           → WorkflowRun runs Workflow
executed_by    → Task executed_by Agent
contains_step  → WorkflowRun contains_step Task
outputs        → Step outputs Asset
```

---

## Tag Taxonomy

### Source Tags
- `internal` — Built-in to system
- `user-created` — Created by users
- `imported` — Imported from external

### Trust Tags
- `high-trust` — Verified, reliable source
- `low-trust` — Unverified, needs verification

### Importance Tags
- `critical` — Must have
- `important` — Should have
- `nice-to-have` — Optional

### Synthesis Tags
- `pending_synthesis` — Awaiting worker
- `trusted-source` — Auto-approved

---

## Schema Hints Table

```sql
CREATE TABLE IF NOT EXISTS entity_schema_hints (
 id VARCHAR(36) PRIMARY KEY DEFAULT (uuid()),
 type VARCHAR(50) NOT NULL,
 domain VARCHAR(50) NOT NULL,
 expected_metadata JSON,
 description TEXT,
 created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY unique_type_domain (type, domain)
);
```

### Pre-populated Hints (2026-04-19)

```sql
INSERT INTO entity_schema_hints (type, domain, expected_metadata, description) VALUES
-- Workflow 1: Outreach
('Person', 'lead', '["business_name","phone","address","website_url","niche","score"]', 'Scraped business before contact'),
('Person', 'client', '["business_name","phone","niche","deal_value","start_date"]', 'Converted lead'),
('Asset', 'website', '["url","template","built_for_person_id","price_quoted","status"]', 'Built website for outreach'),
('Campaign', 'outreach', '["niche","location","date_run","leads_scraped","leads_contacted"]', 'Outreach batch'),
('Revenue_Event', 'sale', '["amount_gbp","client_person_id","service","date","status"]', 'Money received'),

-- Workflow 2: Video
('Asset', 'video', '["topic","niche","script_url","video_url","platform","duration_seconds"]', 'Generated video'),
('Campaign', 'content', '["topic","niche","style","date_run","videos_produced"]', 'Content production batch'),

-- Workflow 3: Weekly Review
('Review', 'weekly', '["week_start","energy_rating","shipped","blocked","revenue_total","top_3_next"]', 'Weekly review output'),

-- Workflow System
('Workflow', 'workflow_def', '["json_path","version","steps_count","framework"]', 'Workflow definition'),
('WorkflowRun', 'execution', '["workflow_uri","started_at","status","steps_completed"]', 'Workflow execution instance'),
('Task', 'workflow_step', '["run_uri","step_id","worker","gate","status"]', 'Step in workflow execution'),
('Agent', 'worker', '["capabilities","host","status","last_seen"]', 'Worker/Agent'),

-- Future: Meta Ads, Stripe, etc.
('Campaign', 'meta_ads', '["budget","objective","status","start_date"]', 'Meta ad campaign'),
('Metric', 'ad_performance', '["ctr","cpm","roas","spend_gbp"]', 'Ad performance data'),
('Revenue_Event', 'ad_spend', '["amount_gbp","campaign_id","date","platform"]', 'Ad spend (negative revenue)'),
('Revenue_Event', 'subscription', '["amount_gbp","client_id","service","billing_cycle"]', 'Recurring revenue');
```

---

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/data?resource=rel` | GET | Query entities |
| `/api/data?resource=rel` | POST | Create entity |
| `/api/data?resource=brain-capture` | POST | Capture chat session |
| `/api/data?resource=brain-context` | GET | Session start context |
| `/api/data?resource=rel-relationships` | POST/GET | Manage relationships |

---

_Last updated: 2026-04-19_
_Version 2 - Added 10-type system with domains, workflow types, schema hints_