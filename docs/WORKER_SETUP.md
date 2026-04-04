# OpenClaw Worker Setup

## Quick Start

### 1. On Your OpenClaw Machine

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

# Run
node openclaw-worker.js
```

### 2. Get Your IP Address

```bash
# Windows
ipconfig

# Mac/Linux
ifconfig
```

Look for something like `192.168.1.100`

### 3. Register in Brain UI

Go to Brain UI → Workers → Add Worker:

```
Worker ID: openclaw-001
HTTP URL: http://192.168.1.100:3000
Capabilities: ["content.storyboard", "asset.plan", "video.render", "shell.execute"]
Status: online
```

### 4. Test

Start a YouTube workflow. Steps 5, 8, 9, 12 should route to worker.

Watch console on OpenClaw machine - you should see:
```
[Worker] Job received: wi-xxx-storyboard
[Worker] Executing: storyboard
[Worker] AI iteration 1...
```

## How It Works

| Component | Responsibility |
|-----------|---------------|
| **Brain** | Orchestrates workflow, decides Brain vs Worker, handles gates, realizes entities |
| **Worker** | Executes ONE step's SOP via AI, returns result |
| **AI (Kilo)** | Actually does the work (generates storyboard, sources assets, etc.) |

**Every step hits Brain** - even worker steps:
1. Brain sends SOP to Worker
2. Worker executes via AI
3. Worker returns result to Brain
4. Brain realizes entity, checks next step, continues

## Troubleshooting

**Worker not receiving jobs:**
- Check firewall: `telnet 192.168.1.100 3000` from another machine
- Check Brain can reach worker IP (must be same network or public IP)
- Use `localtunnel` or `ngrok` if no public IP

**AI not working:**
- Check `KILO_API_KEY` is set
- Check Kilo gateway is responding
- Check logs for API errors

**Files not appearing:**
- Check `work_dir` exists (default: `./brain-work`)
- Worker creates files locally, Brain doesn't see them directly
- Files are referenced in Result Package manifest
