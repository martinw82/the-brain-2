# The Brain - User Guide

> **Version 2.0** - Updated 2026-04-22
>
> Includes: Task System, Intelligent Sorting, Working Workflows

A comprehensive guide to using The Brain for knowledge management and AI-assisted workflows.

---

## What is The Brain?

The Brain is an intelligent knowledge graph system that:

- Stores your projects, files, notes, and ideas
- Links everything together relationships
- Uses AI to summarize and connect content
- Supports workflow automation

---

## Getting Started

### Accessing The Brain

- **Local**: http://localhost:5173 (this machine)
- **Production**: http://101.32.162.2:5173 (VPS)

### Authentication

Use `/api/data?resource=auth&action=login` with email/password to get a JWT token.
Include in headers: `Authorization: Bearer <token>`

---

## Core Concepts

### 1. REL Entities (The brain:// URIs)

Every item in The Brain gets a unique URI:

| Entity Type   | URI Format                    | Example                       |
| ------------- | ----------------------------- | ----------------------------- |
| Project       | `brain://project-id`          | `brain://myproj`              |
| File          | `brain://project/filename.md` | `brain://myproj/research.md`  |
| Note          | `brain://rel/uuid`            | `brain://rel/abc-123`         |
| Workflow Run  | `brain://wf/run-id`           | `brain://wf/run-17760`        |
| Workflow Step | `brain://wf/run-id/step-n`    | `brain://wf/run-17760/step-2` |

### 2. Tags

Labels you attach to entities for organization:

```bash
# Add tag via URI
POST /api/data?resource=entity-tags
{ "uri": "brain://myproj/file.md", "tag_name": "important" }
```

### 3. Relationships

Links between any two URIs:

```bash
# Link file to file
POST /api/data?resource=rel-relationships
{
  "source_uri": "brain://myproj/research.md",
  "target_uri": "brain://myproj/script.md",
  "relationship": "created_from"
}
```

### 4. Summaries (L0/L1/L2)

AI-generated summaries:

- **L0**: Quick one-line summary
- **L1**: Operational details (what to do)
- **L2**: Full context

---

## Common Tasks

### Creating a Project

```bash
POST /api/projects
{ "name": "My Project", "emoji": "📁" }
```

### Adding a File

```bash
POST /api/data?resource=file_metadata
{
  "project_id": "myproj",
  "path": "research.md",
  "content": "# Research\\n\\nMy findings..."
}
```

### Tagging Something

```bash
POST /api/data?resource=entity-tags
{ "uri": "brain://myproj/research.md", "tag_name": "important" }
```

### Linking Entities

```bash
POST /api/data?resource=rel-relationships
{
  "source_uri": "brain://myproj/script.md",
  "target_uri": "brain://myproj/research.md",
  "relationship": "created_from"
}
```

### Querying Entities

```bash
# Get all entities
GET /api/data?resource=rel

# Get specific entity
GET /api/data?resource=rel&uriPattern=research

# Get entities with tag
GET /api/data?resource=rel&tag=important

# Get relationships for entity
GET /api/data?resource=rel-relationships&source_uri=brain://myproj/research.md
```

### Creating Workflow Entity

```bash
POST /api/data?resource=workflow-entity
{
  "run_id": "abc-123",
  "step": 1,
  "status": "running",
  "worker": "youtube-script-v1",
  "input_uri": "brain://myproj/research.md",
  "output_uri": "brain://myproj/script.md"
}
```

---

## Relationship Types

Use these when linking entities:

| Type           | Use When                                       |
| -------------- | ---------------------------------------------- |
| `created_from` | B was made from A (e.g., script from research) |
| `produces`     | A creates B                                    |
| `depends_on`   | A needs B to work                              |
| `relates_to`   | General connection                             |
| `references`   | A mentions B                                   |
| `supports`     | A validates B                                  |
| `contradicts`  | A conflicts with B                             |
| `contains`     | A has B inside                                 |
| `part_of`      | B belongs to A                                 |

---

## The UI

### Project Tab

- List all projects
- See status, next actions, tags

### Editor Tab

- Edit files within a project
- Add tags (shows brain:// URI)
- See metadata

### Brain Tab

- **REL Explorer**: Visualize entity connections
- **Tags**: See all tags and counts
- **Diagnostics**: System health

---

## Best Practices

1. **Use consistent URI patterns**: `brain://project-name/path`
2. **Tag generously**: Makes search powerful
3. **Link explicitly**: Connect related content
4. **Use summaries**: L0 helps find things fast

---

## API Reference

| Resource            | Methods           | Description                |
| ------------------- | ----------------- | -------------------------- |
| `rel`               | GET, POST         | Entity CRUD                |
| `entity-tags`       | GET, POST, DELETE | Tag management             |
| `rel-relationships` | GET, POST, DELETE | Link entities              |
| `workflow-entity`   | POST              | Create workflow with links |
| `projects`          | GET, POST, PUT    | Project management         |
| `file_metadata`     | GET, POST         | File management            |
| `brain-context`     | GET              | Session briefing (active tasks, projects, steering) |

### brain-context Endpoint

**URL:** `http://localhost:5173/api/data?resource=brain-context`

Returns session briefing with:
- `greeting` - Welcome message
- `prime_directive` - Your coaching directive
- `active_projects` - List of active projects
- `recent_activity` - Last 5 session captures
- `system_health` - Pending synthesis count
- `active_tasks` - All pending tasks (26 currently)
- `staging_area` - Staging area stats
- `steering_suggestion` - Which task to start with

---

_Last updated: 2026-04-22_
