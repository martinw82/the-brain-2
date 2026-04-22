# Worker Setup Quick Reference

## 🎯 First Question: What Type of Worker?

**Does your machine have OpenClaw, ClaudeCode, or similar AI with tool access?**

| Answer | Worker Type | Setup |
|--------|-------------|-------|
| **YES** | **"Smart" Worker** (Built-in AI) | OpenClaw polls Brain directly |
| **NO** | **"Dumb" Worker** (External AI) | Run `worker.js` that calls Kilo API |

---

## Type A: "Smart" Worker (OpenClaw/ClaudeCode)

### What You Need
- Machine with OpenClaw or similar AI running
- Worker registered in Brain UI
- Token generated from Brain UI

### Setup Steps

1. **Register Worker in Brain UI**
   ```
   Brain UI → Workers → Manage → Register New Worker
   
   Worker ID: openclaw-001
   Name: OpenClaw AI Worker
   Connection Type: polling
   Capabilities:
     {
       "content.storyboard": {"available": true},
       "asset.plan": {"available": true},
       "video.render": {"available": true},
       "shell.execute": {"available": true}
     }
   ```

2. **Generate Token**
   - Click "🔑 Token" button
   - Copy the JWT token

3. **Configure OpenClaw Environment**
   ```bash
   export WORKER_ID="openclaw-001"        # Must match registration
   export BRAIN_URL="https://your-brain.vercel.app"
   export WORKER_TOKEN="paste-token-here"  # From Brain UI
   export POLL_INTERVAL=5000               # 5 seconds
   ```

4. **OpenClaw Polls Brain**
   OpenClaw should poll this endpoint:
   ```
   GET https://your-brain.vercel.app/api/worker?action=poll
   Headers: Authorization: Bearer {WORKER_TOKEN}
   ```

5. **Execute Jobs**
   When job received, OpenClaw uses its OWN tools:
   - File write/read
   - Web search  
   - Shell execution
   - etc.

6. **Report Results**
   ```
   POST {callback_url from job}
   Body: { job_id, status: "completed", result: {...} }
   ```

### ✅ No Kilo API Key Needed!
The AI has its own tools. No external AI provider required.

---

## Type B: "Dumb" Worker (External AI)

### What You Need
- Bare machine (no AI assistant)
- Node.js installed
- Kilo API key

### Setup Steps

1. **Download Worker Script**
   ```bash
   curl -O https://raw.githubusercontent.com/martinw82/the-brain-2/main/docs/openclaw-worker.js
   ```

2. **Register Worker in Brain UI** (same as Type A)

3. **Set Environment**
   ```bash
   export KILO_API_KEY="your-kilo-key"     # External AI provider
   export WORKER_ID="worker-001"
   export BRAIN_URL="https://your-brain.vercel.app"
   export WORKER_TOKEN="paste-token-here"
   export PORT=3000
   export POLL_INTERVAL=5000
   ```

4. **Run Worker**
   ```bash
   node openclaw-worker.js
   ```

5. **Worker Executes via Kilo API**
   The script calls external AI for all execution.

---

## Troubleshooting

### Worker shows "busy" but not working
```bash
# In Brain UI: Click "🔄 Reset" on the worker
# Or SQL:
UPDATE worker_connections SET status='online', current_job_id=NULL WHERE worker_id='your-worker-id';
UPDATE job_queue SET status='pending', assigned_to=NULL WHERE assigned_to='your-worker-id';
```

### "No worker available" error
1. Check worker status in Brain UI (should be "online" or "busy")
2. Verify worker capabilities include the job type
3. Check worker is polling (logs should show every 5s)

### Worker not receiving jobs
1. Verify token is correct (regenerate if unsure)
2. Check worker_id matches registration exactly
3. Verify capabilities JSON format (object, not array)

### Stuck workflow at "send to worker"
1. Check job_queue table for stuck jobs
2. Reset worker status
3. Restart workflow

---

## Architecture Reminder

```
Brain (Vercel) ←──poll──→ Worker (Your Machine)
   │                           │
   │                           │
   ├─ Queues jobs              ├─ Smart: Uses own AI
   ├─ Checks capabilities      ├─ Dumb: Uses Kilo API
   └─ Receives results         └─ Reports results
```

**Key Point:** Brain doesn't know or care which type you use. Both use the same API.

---

## Full Documentation

- Architecture: `docs/ARCHITECTURE_BRAIN_WORKER.md`
- Contract: `BRAIN_WORKER_CONTRACT.md` (v1.3)
- System Reference: `SYSTEM_REFERENCE.md` (section 4.5)
- Session Summary: `sprints/SPRINT_1_5_SESSION_SUMMARY_2026-04-04.md`
