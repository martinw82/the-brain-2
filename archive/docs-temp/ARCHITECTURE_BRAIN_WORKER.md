# Brain-Worker Architecture

## The Three Components

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│   👤 YOU (Martin)                                               │
│   ├── Laptop with Kimi CLI (code development)                   │
│   └── Web Browser (Brain UI)                                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌──────────────┐    ┌─────────────────┐    ┌──────────────┐
│              │    │                 │    │              │
│   🧠 BRAIN   │    │   💻 WORKER     │    │   🤖 Kilo    │
│   (Vercel)   │◄──►│  (Fly.io via    │◄──►│    AI        │
│              │    │   Cloudflare)   │    │              │
└──────────────┘    └─────────────────┘    └──────────────┘

NOT THIS:
❌ Brain → Worker → Kimi CLI (wrong!)

CORRECT:
✅ Brain ↔ Worker (independent of Kimi CLI)
✅ You use Kimi CLI to code/fix Brain
✅ Worker runs separately and uses Kilo AI
```

## What Each Component Does

### Brain (Vercel)
- **Purpose**: Orchestrates workflows, manages state, serves UI
- **Technology**: Node.js, React, MySQL (TiDB)
- **URL**: https://the-brain-2.vercel.app
- **Your role**: Manage via UI, deploy code changes

### Worker (Fly.io)
- **Purpose**: Execute workflow steps that need local resources
- **Technology**: Node.js, runs on Fly.io machine
- **URL**: https://bibliography-tiffany...trycloudflare.com (via tunnel)
- **Your role**: Keep it running, restart if needed

### Kimi CLI (Your Laptop)
- **Purpose**: Code development, debugging
- **Technology**: AI-powered CLI assistant
- **Your role**: Use it to write/fix Brain code

## How They Communicate

```
1. Workflow Step 5 (storyboard) needs worker
   ↓
2. Brain queues job in database
   job_queue: {id: "...", type: "content.storyboard", status: "pending"}
   ↓
3. Worker polls every 5 seconds
   GET https://brain.vercel.app/api/worker?action=poll
   ↓
4. Brain assigns job to worker
   UPDATE job_queue SET status="assigned", assigned_to="fly-worker"
   ↓
5. Worker receives job in poll response
   {jobs: [{job_id: "...", job_type: "content.storyboard", ...}]}
   ↓
6. Worker executes via Kilo AI
   POST https://api.kilo.ai/...
   ↓
7. Worker reports result
   POST https://brain.vercel.app/api/worker?action=result
   ↓
8. Brain marks job complete, continues workflow
```

## Common Confusions

### ❌ WRONG: "Kimi CLI should process worker jobs"
Kimi CLI is for **code development**, not job execution. The worker is a separate process.

### ❌ WRONG: "Worker should poll through Kimi CLI"
Worker polls Brain **directly** via HTTP. It doesn't go through Kimi CLI.

### ✅ CORRECT: "I use Kimi CLI to fix Brain code"
When jobs fail, you use Kimi CLI to:
1. Read error logs
2. Fix Brain code (api/worker.js, api/workflow-job.js)
3. Deploy to Vercel
4. Retry workflow

## When Things Break

### Worker shows "busy" but not working
```bash
# In Brain UI: Click "🔄 Reset" on worker
# Or SQL:
UPDATE worker_connections SET status='online', current_job_id=NULL WHERE worker_id='fly-worker';
UPDATE job_queue SET status='pending', assigned_to=NULL WHERE assigned_to='fly-worker';
```

### No worker available
1. Check worker status in Brain UI
2. Verify worker is polling (check worker logs)
3. Verify capabilities match (storyboard needs `content.storyboard`)

### Job stuck in queue
1. Check job_queue table
2. Reset stuck jobs to `pending`
3. Reset worker status to `online`

## Environment Variables Reference

### Brain (Vercel - set in dashboard)
```
DB_HOST, DB_USER, DB_PASSWORD, DB_NAME
JWT_SECRET
```

### Worker (Fly.io - set via fly secrets)
```
KILO_API_KEY=xxx
WORKER_ID=fly-worker
BRAIN_URL=https://the-brain-2.vercel.app
WORKER_TOKEN=xxx  # Get from Brain UI
PORT=3000
```

### Kimi CLI (Your laptop - for coding)
```
None needed - just runs locally
```

## Quick Commands

### Check worker logs (Fly.io)
```bash
fly logs -a openclaw-worker
```

### Restart worker
```bash
fly restart -a openclaw-worker
```

### Deploy Brain updates
```bash
git push origin main
# Vercel auto-deploys
```

### Check database (TiDB)
```sql
-- Recent jobs
SELECT * FROM job_queue ORDER BY created_at DESC LIMIT 5;

-- Worker status
SELECT worker_id, status, current_job_id, last_seen FROM worker_connections;
```

## Success Indicators

| What | Good | Bad |
|------|------|-----|
| Worker UI Status | 🟢 online | 🔴 offline / 🔵 busy stuck |
| Worker Logs | "[Poll] No jobs available" repeating every 5s | Errors, no polling |
| Job Queue | Jobs appear with `pending` → `assigned` → completed | Jobs stuck in `assigned` |
| Workflow | Step 5 completes, moves to Step 6 | Hangs at "Waiting for worker" |

## Support Chain

```
Workflow fails at Step 5
        ↓
Check Brain UI → Worker status?
        ↓
    Worker offline? → Restart worker (Fly.io)
        ↓
    Worker busy stuck? → Click "Reset" in UI
        ↓
    No worker found? → Check capabilities match
        ↓
    Worker polling but no job? → Check job_queue table
        ↓
Still broken? → Use Kimi CLI to check/fix Brain code
```
