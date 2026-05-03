<!-- ARCHIVED — superseded by REF_DOCS/API_REFERENCE_V3.md -->
# API Reference — Smart Dump Reconciliation (S2)

> Comprehensive endpoint documentation for the Smart Dump system.
> Base URL: `/api/data` (all endpoints use `resource` query parameter).
> Authentication: JWT required (session cookie or `Authorization: Bearer <token>`).

---

## Table of Contents

1. [POST /api/data?resource=brain-capture](#1-post-apidataresourcebrain-capture)
2. [POST /api/data?resource=smart-dump-preview](#2-post-apidataresourcesmart-dump-preview)
3. [GET /api/data?resource=synthesis](#3-get-apidataresourcesynthesis)
4. [GET /api/data?resource=rel-review-queue](#4-get-apidataresourcerel-review-queue)
5. [POST /api/data?resource=rel-approve](#5-post-apidataresourcerel-approve)
6. [POST /api/data?resource=dedup-check](#6-post-apidataresourcededup-check)
7. [POST /api/data?resource=resolve-contradiction](#7-post-apidataresourceresolve-contradiction)
8. [GET /api/data?resource=synthesis-status](#8-get-apidataresourcesynthesis-status)

---

### 1. POST /api/data?resource=brain-capture

**Purpose:** Capture raw content (chat dump, meeting notes, email) for synthesis. Creates a `Chat` entity with `status='pending_synthesis'`.

**Request Body:**

```json
{
  "content": "string (max 50,000 characters)",
  "tags": ["string"],
  "project_uri": "brain://project/{id}" | null,
  "source": "manual" | "chat" | "email" | "meeting"
}
```

**Response:**

```json
{
  "uri": "chat:uuid",
  "status": "pending_synthesis"
}
```

**Behavior:**
- Stores raw content in `rel_entities.l0_raw`.
- Sets `user_id` from current session (for task assignment and settings).
- If `project_uri` provided, the Chat is linked to that project; otherwise it goes to the global orphan pool.
- Triggers synthesis worker asynchronously (if enabled).

---

### 2. POST /api/data?resource=smart-dump-preview

**Purpose:** Preview what the synthesis worker would extract without creating entities. Useful for UX before committing.

**Request Body:**

```json
{
  "content": "string",
  "project_uri": "brain://project/{id}" | null,
  "options": {
    "chunk_size": 2000,
    "dedup_threshold": 0.85
  }
}
```

**Response:**

```json
{
  "entities": [
    { "title": "...", "type": "Task|Note|...", "confidence": 0.92, "preview": true }
  ],
  "contradictions": "likely" | "none",
  "duplicate_warnings": [
    { "existing_uri": "...", "similarity": 0.93 }
  ],
  "estimated_chunks": 3,
  "estimated_cost": 0.006,
  "estimated_time_seconds": 8
}
```

**Notes:** No DB writes are performed. Duplicate check runs fast in-memory similarity scan.

---

### 3. GET /api/data?resource=synthesis

Run the synthesis worker manually. Supports filtering by specific Chat URI or batch mode.

**Query Parameters:**

| Parameter | Description |
|-----------|-------------|
| `run=true` | Force worker execution (optional) |
| `uri=chat:uuid` | Process a single Chat (optional) |
| `batchSize=10` | Max chats per run (default 10) |

**Response:**

```json
{
  "processed": [
    {
      "uri": "chat:uuid",
      "entities_extracted": 3,
      "chunks": 2
    }
  ],
  "errors": [],
  "skipped": 0,
  "duplicates_found": 1,
  "contradictions_detected": 0,
  "auto_approved": 2,
  "review_required": 1
}
```

**Internal behavior:**
- Splits each Chat into 2000-char chunks.
- Calls LLM cascade (Kilo → Mistral → NVIDIA → Google → Groq → OpenRouter) with `synthesis_v4` prompt.
- Merges cross-chunk duplicates by title.
- Deduplicates against existing REL entities (exact digest, title similarity, TF-IDF).
- Creates Derived entities; auto-approves Tasks/Decisions when confidence ≥ per-user threshold.
- Triggers background TASKS.md sync for auto-approved tasks.

---

### 4. GET /api/data?resource=rel-review-queue

List entities pending human review.

**Query Parameters:**

| Parameter | Description |
|-----------|-------------|
| `status=pending_review` | fixed |
| `type=Task|Note|...` | filter by base type |
| `project_uri=brain://project/:id` | filter by project |
| `confidence_min=0.0` | min confidence |
| `confidence_max=1.0` | max confidence |

**Response:** Array of `rel_entities` rows with all columns.

---

### 5. POST /api/data?resource=rel-approve

Approve or dismiss a Derived entity.

**Request Body:**

```json
{
  "action": "approve" | "dismiss",
  "uri": "note:uuid",
  "edits": {
    "title": "optional edited title",
    "l2_insight": "optional edited insight",
    "metadata": { ... }
  }
}
```

**Response:** `{ "success": true }`

- `approve` sets `status='complete'`, `status_detail='approved'`. If edits provided, updates fields.
- `dismiss` sets `status='orphaned'`, `status_detail='dismissed'`.

---

### 6. POST /api/data?resource=dedup-check

Check for duplicates against existing REL before capture (used by preview).

**Request Body:**

```json
{
  "entity": {
    "title": "string",
    "content": "string",
    "type": "Note"
  }
}
```

**Response:**

```json
{
  "duplicates": [
    { "uri": "note:123", "title": "...", "similarity": 0.92 }
  ]
}
```

---

### 7. POST /api/data?resource=resolve-contradiction

Resolve a detected contradiction between two entities.

**Request Body:**

```json
{
  "contradiction_id": 123,
  "resolution_strategy": "keep_a" | "keep_b" | "merge" | "dismiss_both",
  "resolution_notes": "Why we chose this..."
}
```

**Response:** `{ "resolved": true }`

Updates `entity_contradictions` resolution fields and possibly flags affected entities.

---

### 8. GET /api/data?resource=synthesis-status

Dashboard widget data.

**Response:**

```json
{
  "pending_synthesis": 5,
  "pending_review": 12,
  "last_run": "2026-04-28T08:30:00Z",
  "today_cost_usd": 0.12,
  "daily_cap_usd": 5.0
}
```

---

## Error Handling

Standard HTTP status codes:

- `200` Success
- `400` Bad request (validation)
- `401` Unauthorized
- `429` Rate limited (LLM cascade)
- `500` Server error

Errors returned as:

```json
{ "error": "Error message", "details": {} }
```

---

---

## 9. Admin Endpoints

### 9a. POST /api/data?resource=wipe-user

**Purpose:** Permanently delete **all** data for the current user. Used from Settings → Danger Zone.

**Authentication:** Requires JWT (user must be logged in).

**Request Body:**
```json
{
  "confirm": "DELETE_ALL_MY_DATA"
}
```

**Response:**
```json
{
  "success": true,
  "wiped": 37,
  "operations": 40
}
```

**Behavior:**
- Deletes across all categories: REL/synthesis, core staging, projects/files, workflows, legacy tables, worker connections
- Order respects foreign-key constraints (children before parents)
- Gracefully skips tables that don't exist yet (safe on fresh DBs)
- Irreversible — no backup is taken server-side

---

### 9b. GET /api/data?resource=export-all

**Purpose:** Export all user data as JSON for backup/migration.

**Response:** `200 OK` with JSON payload:

```json
{
  "export": {
    "exported_at": "2026-04-29T06:20:00Z",
    "user_id": "...",
    "data": {
      "projects": [...],
      "staging": [...],
      "ideas": [...],
      "goals": [...],
      "rel_entities": [...],
      "rel_entity_links": [...],
      "tasks": [...],
      "workflows": [...],
      "...": "..."
    }
  }
}
```

---

### 9c. POST /api/data?resource=import-all

**Purpose:** Import a previously exported user data backup.

**Request Body:**
```json
{
  "export": { /* full export object from export-all */ }
}
```

**Response:** `{ "success": true, "imported": { "projects": 5, "staging": 12, ... } }`

**Notes:**
- Does not overwrite existing rows with same IDs; uses upsert logic per table
- REL entity links reconstructed from exported relationships
- Currently does not import media files; only database records

---

_Last updated: 2026-04-29 (post-S2-07 admin endpoint additions)_
