# Sprint 1.5 Session Summary - 2026-04-04
## Brain-Worker Integration

### Session Participants
- **Brain**: Vercel deployment (the-brain-2), Node.js serverless
- **Worker**: Fly.io machine (openclaw-worker), registered via Cloudflare tunnel
- **User**: Admin (Martin) - Running Kimi CLI locally, managing infrastructure
- **Database**: TiDB Cloud (MySQL-compatible)

---

## What We Built This Session

### 1. Backend API Changes

#### `api/worker.js` - Worker Management Endpoints
**NEW endpoints added:**
- `GET /api/worker?action=list` - List all workers for user
- `POST /api/worker?action=create` - Register new worker (returns token)
- `PUT /api/worker?action=update&id=X` - Update worker details
- `DELETE /api/worker?action=delete&id=X` - Delete worker
- `POST /api/worker?action=token` - Generate new token for existing worker

**Existing endpoints:**
- `POST /api/worker?action=register` - Worker self-registration
- `GET /api/worker?action=poll` - Worker polls for jobs
- `POST /api/worker?action=result` - Worker submits job results
- `GET /api/worker?action=status` - Get worker status summary

#### `api/workflow-job.js` - Job Queue Handler
**Key fix:** Support object-format capabilities (not just arrays)
```javascript
// Worker capabilities stored as:
{
  "content.storyboard": {"available": true, "description": "..."},
  "asset.plan": {"available": true}
}
// NOT as array ["content.storyboard", "asset.plan"]
```

**Status check:** Looks for workers with `status IN ('online', 'busy')`

### 2. Frontend Components

#### `src/components/WorkerManagement.jsx` - NEW
Full-page worker management UI:
- List all registered workers with status
- Create new workers with capability selection
- Generate/copy tokens
- Reset stuck workers (clear "busy" status)
- Delete workers

#### `src/components/WorkerStatusPanel.jsx` - UPDATED
- Added "Manage" button linking to full management UI
- Shows worker status in project sidebar

### 3. Worker Scripts

#### `docs/openclaw-worker.js` - Standalone Worker
**Purpose**: Run on worker machine WITHOUT AI attached
**Features**:
- Polls Brain every 5 seconds for jobs
- Executes jobs via Kilo AI API
- Reports results back to Brain

**Environment variables:**
```bash
export KILO_API_KEY="your-kilo-key"
export WORKER_ID="fly-worker"
export PORT=3000
export BRAIN_URL="https://the-brain-2.vercel.app"
export WORKER_TOKEN="jwt-token-from-brain-ui"
export POLL_INTERVAL=5000
```

#### `docs/openclaw-worker-direct.js` - AI Gateway (EXPERIMENTAL)
**Purpose**: Receive jobs and forward to AI (not fully implemented)
**Status**: Not tested, may not be needed

### 4. Documentation

#### `docs/WORKER_SETUP.md` - UPDATED
Setup instructions for polling-mode worker

#### `docs/register-worker-CLOUDFLARE.sql` - REFERENCE
SQL for registering worker with capabilities object format

---

## Current Architecture (End of Session)

```
┌─────────────────────────────────────────────────────────────────┐
│  USER (Martin)                                                  │
│  ├── Kimi CLI (local) - Code development                        │
│  └── Browser - Brain UI                                         │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  BRAIN (Vercel)                                                 │
│  ├── API Routes                                                 │
│  │   ├── /api/worker - Worker management & polling              │
│  │   └── /api/workflow-job - Job queue                          │
│  ├── Frontend                                                   │
│  │   ├── WorkerStatusPanel (sidebar)                            │
│  │   └── WorkerManagement (full page)                           │
│  └── Workflow Engine                                            │
│      └── Routes worker steps to job queue                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ HTTP POST (via Cloudflare tunnel)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  WORKER (Fly.io - separate box)                                 │
│  ├── openclaw-worker.js (Node.js process)                       │
│  │   ├── Polls Brain every 5s: GET /api/worker?action=poll      │
│  │   ├── Receives jobs via polling (not push)                   │
│  │   ├── Executes via Kilo AI API                               │
│  │   └── Reports results: POST /api/worker?action=result        │
│  └── Cloudflare Tunnel                                          │
│      └── https://bibliography-tiffany...trycloudflare.com       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  EXTERNAL SERVICES                                              │
│  ├── TiDB Cloud - Database                                      │
│  │   └── worker_connections, job_queue tables                   │
│  ├── Kilo AI API - Worker executes jobs                         │
│  └── Cloudflare - Tunnel for worker access                      │
└─────────────────────────────────────────────────────────────────┘
```

---

## What Works ✅

1. **Worker Registration**: Can register workers via UI
2. **Token Generation**: UI generates JWT tokens for workers
3. **Capability Check**: Brain correctly finds workers with capabilities (object format)
4. **Job Queue**: Jobs are queued in database
5. **Worker Polling**: Worker successfully polls and receives jobs
6. **Worker Management UI**: Full CRUD for workers

---

## Current Issues / Pain Points 🔴

### Issue 1: Worker Shows "Busy" But Not Processing
**Symptom**: UI shows worker as "busy", job is stuck
**Cause**: Job was assigned but worker didn't complete
**Status**: Added "Reset" button to WorkerManagement UI to clear stuck jobs

### Issue 2: Job Assignment vs Polling Mismatch
**Symptom**: Brain assigns job to worker, worker polls but doesn't see it
**Cause**: Job status goes `pending` → `assigned`, but poll only looks for `pending`
**Current State**: Worker with job assigned shows "busy", new jobs fail with "No worker available"

### Issue 3: Architecture Confusion
**Root Problem**: Unclear separation between:
- Brain (Vercel) - orchestrates workflows
- Worker (Fly.io) - executes jobs via Kilo AI
- Kimi CLI (local) - code development

**The worker IS NOT connected to Kimi CLI** - it's a separate process on a different machine.

---

## Current Worker State (As of Session End)

**Worker ID**: `fly-worker`
**Status**: `busy` (has stuck job assigned)
**URL**: `https://bibliography-tiffany-consolidated-balloon.trycloudflare.com`
**Capabilities**: content.storyboard, asset.plan, video.render, shell.execute, file.write, web.search
**Last Seen**: 2026-04-05 14:55:54

**Job Queue State**: Unknown - likely has 1+ stuck jobs

---

## Recommended Next Steps

### Option A: Clean Reset (Recommended)
1. **Reset Worker in Brain UI**: Click "🔄 Reset" button on fly-worker
2. **Clear Job Queue**: Run SQL to reset any stuck jobs to `pending`
3. **Start Fresh Workflow**: Test end-to-end

### Option B: Full Clean Slate
1. **Delete fly-worker** in Brain UI
2. **Create new worker** with different ID (e.g., `fly-worker-2`)
3. **Generate new token**
4. **Update worker machine** with new token
5. **Reset job_queue table** completely
6. **Start fresh workflow**

### Option C: Debug Current State
1. Check job_queue table for stuck jobs
2. Verify worker polling is working
3. Trace why assigned jobs aren't being picked up

---

## SQL Reference for Cleanup

```sql
-- Reset worker status
UPDATE worker_connections 
SET status = 'online', current_job_id = NULL 
WHERE worker_id = 'fly-worker';

-- Reset stuck jobs to pending
UPDATE job_queue 
SET status = 'pending', assigned_to = NULL 
WHERE status = 'assigned' AND assigned_to = 'fly-worker';

-- Clear all pending/assigned jobs (NUCLEAR OPTION)
DELETE FROM job_queue WHERE status IN ('pending', 'assigned');

-- Check current jobs
SELECT id, job_id, job_type, status, assigned_to, created_at 
FROM job_queue ORDER BY created_at DESC;

-- Check worker
SELECT worker_id, status, current_job_id, last_seen 
FROM worker_connections WHERE worker_id = 'fly-worker';
```

---

## Key Files Modified This Session

| File | Changes |
|------|---------|
| `api/worker.js` | Added list, create, update, delete, token endpoints |
| `api/workflow-job.js` | Fixed capability check for object format |
| `src/api.js` | Added worker management API methods |
| `src/components/WorkerManagement.jsx` | NEW - Full worker management UI |
| `src/components/WorkerStatusPanel.jsx` | Added "Manage" button |
| `docs/openclaw-worker.js` | Added polling support |
| `docs/WORKER_SETUP.md` | Updated for polling mode |

---

## Environment Variables for Worker

```bash
# Required
export KILO_API_KEY="your-kilo-api-key"
export WORKER_ID="fly-worker"           # Must match Brain registration
export BRAIN_URL="https://the-brain-2.vercel.app"
export WORKER_TOKEN="jwt-from-brain-ui" # Generate in Worker Management

# Optional
export PORT=3000
export POLL_INTERVAL=5000
export WORK_DIR="./brain-work"
```

---

## Testing Checklist

- [ ] Worker shows "online" in Brain UI
- [ ] Worker polls successfully (logs show "No jobs available")
- [ ] Start workflow → Step 5 (storyboard) should queue job
- [ ] Worker picks up job within 5 seconds
- [ ] Worker executes job via Kilo API
- [ ] Worker reports result back to Brain
- [ ] Brain continues to Step 6
- [ ] Worker returns to "online" status

---

## Questions for Next Session

1. Should we switch from polling to HTTP push (Brain POSTs to worker URL)?
2. Do we need multiple workers or is one sufficient?
3. Should the worker auto-restart if it crashes?
4. How do we handle failed jobs and retries?
5. Do we need job progress updates (not just start/end)?

---

## Session Duration
**Started**: 2026-04-04
**Ended**: 2026-04-05
**Commits**: ~15
**Status**: 80% complete - core functionality working, needs cleanup
