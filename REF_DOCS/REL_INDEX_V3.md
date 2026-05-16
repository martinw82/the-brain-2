# REL Index - Entity Type Registry

> **Version 2.1 - 2026-04-20** - Canonical reference document
> 
> 10 base types + infinite domains. Never add a new type — add a new domain value instead.

---

## Entity Types v2 (The "Never Grow" Registry)

| Base Type | What It Covers | Example Domains | Example URI |
|-----------|---------------|-----------------|-------------|
| **Person** | You, contacts, leads, clients | `identity`, `lead`, `client`, `prospect` | `person:lead:electrician-bham-001` |
| **Organisation** | Businesses, agencies, companies | `business`, `agency`, `platform` | `org:meta`, `org:client-plumbing-co` |
| **Asset** | Websites, videos, docs, templates | `website`, `video`, `script`, `template`, `ad_creative` | `asset:website:bham-electrician-com` |
| **Campaign** | Outreach batches, ad campaigns, content pushes | `outreach`, `meta_ads`, `content`, `client_project` | `campaign:outreach:plumbers-bham-2026-04` |
| **Revenue_Event** | Payments, invoices, spend, subscriptions | `sale`, `ad_spend`, `subscription`, `refund` | `revenue:sale:249-gbp-2026-04-18` |
| **Task** | Any actionable item | `action_item`, `workflow_step`, `outreach_task` | `task:review-week-2026-04-18` |
| **Review** | Weekly reviews, retros, audits | `weekly`, `monthly`, `project_retro` | `review:weekly:2026-04-18` |
| **Goal** | Targets, objectives, milestones | `revenue`, `fitness`, `learning`, `client_acquisition` | `goal:revenue:1k-gbp-apr-2026` |
| **Metric** | Any performance data point | `workflow`, `ad_performance`, `energy`, `conversion` | `metric:workflow:outreach-run-001` |
| **Note** | Captures, ideas, chats, decisions | `idea`, `decision`, `chat_dump`, `blocker`, `insight` | `note:idea:fitness-app-concept` |

### Domain Column

The `domain` column provides infinite extensibility without adding new types:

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

## Legacy Types Mapping (v1 → v2)

| Old Type (v1) | New Type (v2) | New Domain |
|---------------|---------------|-------------|
| Session | Note | `session` |
| Chat | Note | `chat_dump` |
| DailyCheckin | Note | `daily_checkin` |
| TrainingLog | Note | `training` |
| OutreachLog | Note | `outreach` |
| Insight | Note | `insight` |
| Idea | Note | `idea` |
| Decision | Note | `decision` |
| File | Asset | `file` |
| SubProject | Note | `subproject` |
| Framework | Note | `framework` |
| LifeArea | Note | `life_area` |

---

## Field Definitions

| Field | Description | Max Length |
|-------|-------------|------------|
| `l0_raw` | Original raw content (unlimited) | TEXT |
| `l1_summary` | One-sentence recap after synthesis | VARCHAR(200) |
| `l2_insight` | Key takeaway or decision | VARCHAR(500) |
| `confidence` | LLM confidence score 0.00–1.00 | DECIMAL(3,2) |
| `confidence_factors` | JSON breakdown of confidence components | JSON |
| `user_id` | User who captured the source (for task assignment & settings) | VARCHAR(36) |
| `domain` | Business area (see above) | VARCHAR(50) |
| `metadata` | JSON blob for type-specific fields | JSON |
| `status` | pending, active, complete, failed, orphaned | - |
| `status_detail` | Granular state; varies by base type (see below) | - |

### What Goes in Each Field by Type

| Type | l1_summary | l2_insight |
|------|------------|------------|
| **Person** | Name + role | Working style + current focus |
| **Organisation** | Business name + type | Services + key contacts |
| **Asset** | Filename + type | What it contains + linked project |
| **Campaign** | Campaign name + type | Status + metrics |
| **Revenue_Event** | Amount + type | Source + date |
| **Task** | Action item + owner | Priority + deadline + dependencies |
| **Review** | Review type + period | Key findings + action items |
| **Goal** | Goal statement | Progress + target date + blockers |
| **Metric** | Metric name + value | Trend + context |
| **Note** | First 200 chars | Key point + context |

#### `status_detail` Values

**Chat entities:**

| Value | Meaning |
|-------|---------|
| `captured` | Raw content captured, awaiting synthesis |
| `processing` | Worker is currently processing |
| `llm_synthesis` | LLM extraction completed |
| `light_extraction` | Legacy simple extraction (deprecated) |
| `parse_error` | LLM returned invalid JSON |

**Derived entities (extracted from Chat):**

| Value | Meaning |
|-------|---------|
| `llm_extracted` | Extracted by LLM, awaiting review |
| `auto_approved` | Confidence ≥ threshold, automatically approved |
| `approved` | Human approved |
| `approved_edited` | Approved after manual edits |
| `dismissed` | Rejected by human |
| `low_confidence` | Confidence < 0.5, needs attention |
| `contradiction_flagged` | Conflict detected, requires resolution |

---

## URI Format Reference

### Core Application Entities (Phase 10 Standardization)

These are the primary UI-facing entities. All use the `brain://` scheme for consistency and taggability.

| Entity | URI Format | Example |
|--------|-----------|---------|
| Project | `brain://project/{id}` | `brain://my-proj-123` |
| Staging | `brain://staging/{id}` | `brain://staging:550e8400` |
| Idea | `brain://idea/{id}` | `brain://idea:f5a8b2c0` |
| Area | `brain://area/{id}` | `brain://area:health` |
| Goal | `brain://goal/{id}` | `brain://goal:revenue-1k` |
| File | `brain://project/{projectId}/file/{path}` | `brain://myproj/research.md` |
| Task | `task:{id}` (legacy) | `task:550e8400` |

### Base REL Types (Generic Layer)

These represent the 10 base types from REL v2. They use colon-delimited URIs. Domain provides extensibility.

| Base Type | URI Format | Example |
|-----------|-----------|---------|
| Person | `person:domain:id` | `person:lead:electrician-001` |
| Organisation | `org:domain:name` | `org:plumbing-co` |
| Asset | `asset:domain:name` | `asset:website:bham-elec` |
| Campaign | `campaign:domain:name` | `campaign:outreach:bham-plumbers` |
| Revenue_Event | `revenue:domain:id` | `revenue:sale:2026-04-18-001` |
| Task | `task:domain:id` | `task:action:fix-bug-001` |
| Review | `review:domain:id` | `review:weekly:2026-04-20` |
| Goal | `goal:domain:id` | `goal:revenue:1k-apr` |
| Metric | `metric:domain:id` | `metric:energy:2026-04-20` |
| Note | `note:domain:id` | `note:insight:brain-fog-fix` |

> **Note:** The primary Goal entity used in the UI is stored as a `Goal` base type with a `brain://goal/{id}` URI (Phase 10). Generic goal metrics may still use colon format; both are valid.

### Workflow & System URIs

| Entity | URI Format | Example |
|--------|-----------|---------|
| Workflow Definition | `workflow:id` | `workflow:b2b-outreach` |
| Workflow Run | `run:workflow-id:timestamp` | `run:b2b-outreach:202604191200` |
| Agent | `agent:worker-name` | `agent:scraper-alibaba` |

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
| `llm_synthesis` | L0/L1/L2 summaries generated by LLM |
| `light_extraction` | Basic extraction without LLM |
| `auto_captured` | Auto-captured with high confidence |
| `stale` | Old, may need refresh |

---

## Relationship Types (Locked - 12 Covers 99%)

| Relation | Description | Example |
|----------|-------------|---------|
| `part_of` | Entity belongs to a parent | `task:001` part_of `review:weekly:001` |
| `child_of` | Explicit hierarchy | `note:subproject-001` child_of `project:the-brain` |
| `owns` | Ownership | `person:user` owns `project:the-brain` |
| `uses` | Dependency | `project:the-brain` uses `workflow:b2b` |
| `depends_on` | Blocking | `task:002` depends_on `task:001` |
| `generates` | Output production | `campaign:outreach:001` generates `person:lead:001` |
| `converts_to` | Transformation | `person:lead:001` converts_to `person:client:001` |
| `tracks` | Measurement | `metric:energy:daily` tracks `goal:health:001` |
| `funded_by` | Financial link | `asset:website:001` funded_by `revenue:sale:001` |
| `relates_to` | Generic connection | `note:insight:001` relates_to `goal:revenue:001` |
| `failed` | Negative outcome | `campaign:outreach:001` failed |
| `succeeded_by` | Continuation | `campaign:v1` succeeded_by `campaign:v2` |

### Workflow-Specific Relations

| Relation | Description |
|----------|-------------|
| `runs` | WorkflowRun runs Workflow |
| `executed_by` | Task executed_by Agent |
| `contains_step` | WorkflowRun contains_step Task |
| `outputs` | Step outputs Asset |
| `informs` | Insight/Decision informed_by Chat/Session |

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

---

## Schema Hints (Pre-populated)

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

## Smart Dump Schema (S2)

Introduced in Phase S2 to support intake, synthesis observability, and reconciliation.

### New Tables

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `synthesis_chunks` | Stores each chunk from a Chat for audit/replay | `id`, `chat_uri`, `chunk_index`, `content`, `digest` |
| `synthesis_audit` | Aggregate statistics per worker run | `id`, `chat_uri`, `run_id`, `chunks_processed`, `entities_extracted`, `entities_merged`, `contradictions_detected`, `auto_approved`, `review_required`, `run_duration_ms`, `estimated_cost_usd` |
| `deduplication_log` | Log every duplicate merge event | `id`, `original_entity_uri`, `merged_into_uri`, `merge_level`, `similarity_score`, `action` |
| `entity_contradictions` | Contradiction records between entities | `id`, `entity_a_uri`, `entity_b_uri`, `contradiction_type`, `severity`, `description`, `resolution_status`, `resolution_strategy`, `resolution_notes`, `resolved_at` |

---

_Last updated: 2026-04-20_
_Version 2.1 - Canonical reference document_
