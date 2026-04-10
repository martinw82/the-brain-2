# REL Dictionary

Document type definitions and tag taxonomy for the Relational Entity Graph.

## Entity Types (Core Enums)

Use as `type` field in rel_entities. Tag-based sub-typing extends these.

| Type             | Description                       | Examples                                       |
| ---------------- | --------------------------------- | ---------------------------------------------- |
| **Asset**        | Digital or physical assets        | Files, images, documents, code                 |
| **Guideline**    | Rules, policies, standards        | Brand guidelines, coding standards             |
| **Decision**     | Architectural or tactical choices | "Use TiDB", "OAuth via Auth0"                  |
| **Outcome**      | Results, experiments, learnings   | "Migration failed", "v2.1 increased retention" |
| **Note**         | General notes, annotations        | Meeting notes, thoughts                        |
| **Conversation** | Chat threads, discussions         | Slack threads, PM notes                        |

### Extending via Tags

Add sub-types via tags instead of creating new types:

```javascript
{ type: 'Decision', tags: ['architecture', 'database'] }
{ type: 'Outcome', tags: ['experiment', 'failed'] }
```

## Status Values

| Status     | Meaning                          |
| ---------- | -------------------------------- |
| `pending`  | Newly created, not yet processed |
| `active`   | Currently being worked on        |
| `complete` | Finished successfully            |
| `failed`   | Failed or errored                |
| `orphaned` | Abandoned, no longer relevant    |

### Status Detail (Phase 9)

Extended status for synthesis tracking:
| Status Detail | Meaning |
|-------------|---------|
| `pending_synthesis` | Awaiting AI summary generation |
| `auto_captured` | Auto-captured with high confidence |
| `synthesized` | L0/L1/L2 summaries generated |
| `stale` | Old, may need refresh |

## Relation Types

| Relation       | Meaning                   | Use Case              |
| -------------- | ------------------------- | --------------------- |
| `depends_on`   | Requires another entity   | Task → File           |
| `generated_by` | Created by another        | Outcome → Agent       |
| `part_of`      | Component of larger whole | File → Project        |
| `succeeded_by` | Replaced by               | Guideline → Guideline |
| `version_of`   | Different version         | Draft → Final         |
| `relates_to`   | General relationship      | Note → Decision       |
| `input_to`     | Input for process         | Config → Workflow     |
| `output_from`  | Output of process         | Workflow → Outcome    |

## Tag Taxonomy

### Source Tags

- `internal` - Built-in to system
- `user-created` - Created by users
- `imported` - Imported from external

### Trust Tags

- `high-trust` - Verified, reliable source
- `low-trust` - Unverified, needs verification

### Importance Tags

- `critical` - Must have
- `important` - Should have
- `nice-to-have` - Optional

### Synthesis Tags

- `pending_synthesis` - Awaiting worker
- `trusted-source` - Auto-approved

---

_Last updated: 2026-04-10_
_Phase 09-01: L0/L1/L2 Foundation_
