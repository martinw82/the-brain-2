# OpenClaw Worker Setup

## Quick Start (NEW - Polling Mode)

The worker now uses **polling mode** - it actively checks the Brain for jobs instead of waiting for the Brain to connect.

### 1. Get Your Worker Token

First, register your worker in the Brain UI:

1. Go to Brain UI → Workers
2. Click "Register New Worker"  
3. Fill in:
   - **Worker ID**: `openclaw-001` (or any unique name)
   - **Name**: `My OpenClaw Worker`
   - **Capabilities**: 
     ```json
     {
       "content.storyboard": {"available": true},
       "asset.plan": {"available": true},
       "video.render": {"available": true},
       "content.publish": {"available": true},
       "shell.execute": {"available": true}
     }
     ```
   - **Connection Type**: `polling`
   - **Status**: `online`
4. Save the worker
5. **Copy the Worker Token** - you'll need this!

### 2. On Your OpenClaw Machine

```bash
# Create directory
mkdir ~/brain-worker
cd ~/brain-worker

# Copy the worker file
cp /path/to/openclaw-worker.js ./

# Set environment variables
export KILO_API_KEY="your-kilo-api-key"
export WORKER_ID="openclaw-001"
export PORT=3000
export BRAIN_URL="https://your-brain-url.vercel.app"  # Your Brain URL
export WORKER_TOKEN="your-worker-token-from-ui"       # From step 1
export POLL_INTERVAL=5000  # Poll every 5 seconds

# Run
node openclaw-worker.js
```

### 3. Verify It's Working

You should see output like:
```
╔══════════════════════════════════════════════════════════════════╗
║  OpenClaw Generic Worker                                         ║
╠══════════════════════════════════════════════════════════════════╣
...
╠══════════════════════════════════════════════════════════════════╣
║  Polling:                                                        ║
║    Brain URL: https://the-brain-2.vercel.app                     ║
║    Poll Interval: 5000ms                                         ║
╠══════════════════════════════════════════════════════════════════╣
║  Environment Variables:                                          ║
║    KILO_API_KEY=✓ set                                            ║
║    BRAIN_URL=✓ set                                               ║
║    WORKER_TOKEN=✓ set                                            ║
╚══════════════════════════════════════════════════════════════════╝

[Poll] Checking for jobs at https://the-brain-2.vercel.app/api/worker?action=poll
[Poll] No jobs available
[Poll] Checking for jobs...
[Poll] Received job: wi-xxx-storyboard
[Job] Processing: wi-xxx-storyboard
[Job] Type: content.storyboard
...
```

## How It Works

| Component | Responsibility |
|-----------|---------------|
| **Brain** | Queues jobs, exposes `/api/worker?action=poll` endpoint |
| **Worker** | Polls Brain every X seconds, executes jobs via AI, reports results |
| **AI (Kilo)** | Actually does the work (generates storyboard, sources assets, etc.) |

**Polling Flow:**
1. Worker GET `/api/worker?action=poll` every 5 seconds
2. Brain returns pending job (if any)
3. Worker executes job via AI (Kilo)
4. Worker POSTs result to Brain's callback URL
5. Brain continues workflow

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `KILO_API_KEY` | ✅ Yes | Your Kilo AI API key |
| `WORKER_ID` | ✅ Yes | Unique worker ID (same as in Brain UI) |
| `BRAIN_URL` | ✅ Yes | Your Brain deployment URL |
| `WORKER_TOKEN` | ✅ Yes | JWT token from Brain worker registration |
| `PORT` | No | Local port (default: 3000) |
| `POLL_INTERVAL` | No | Polling interval in ms (default: 5000) |

## Troubleshooting

**Worker not receiving jobs:**
- Check `BRAIN_URL` is correct (must be your actual Brain URL)
- Check `WORKER_TOKEN` is valid (get a fresh one from Brain UI)
- Check worker is registered with matching `WORKER_ID`
- Check worker capabilities include the job type (e.g., `content.storyboard`)
- Check worker status is `online` in Brain UI

**"Unauthorized" errors:**
- Worker token may have expired - generate a new one in Brain UI
- Make sure token is copied exactly (no extra spaces)

**AI not working:**
- Check `KILO_API_KEY` is set
- Check Kilo gateway is responding
- Check logs for API errors

**Files not appearing:**
- Check `work_dir` exists (default: `./brain-work`)
- Worker creates files locally, Brain doesn't see them directly
- Files are referenced in Result Package manifest
