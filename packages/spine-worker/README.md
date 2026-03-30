# Spine Worker

Desktop worker for the Spine orchestration platform. Executes jobs locally — video rendering, shell commands, and more.

## Installation

```bash
npm install -g @spine/worker
```

## Setup

```bash
# Interactive setup
spine-worker init

# Or with options
spine-worker init --url https://the-brain-2.vercel.app --token YOUR_TOKEN --name my-worker
```

## Usage

```bash
# Start the worker
spine-worker start

# With specific capabilities
spine-worker start --capabilities video.render,shell

# Check status
spine-worker status

# Detect system capabilities
spine-worker detect
```

## Configuration

Config file: `~/.spine/worker.json`

```json
{
  "spine_url": "https://the-brain-2.vercel.app",
  "auth_token": "your-token",
  "worker_id": "my-worker",
  "capabilities": {
    "video.render": true,
    "shell": true
  },
  "connection": {
    "protocol": "sse",
    "heartbeat_interval": 30
  }
}
```

## Capabilities

### Auto-Detected

These are detected automatically on startup:

| Capability | Detection | Notes |
|------------|-----------|-------|
| `video.render` | Remotion CLI | Returns format support (mp4, webm, mov, prores) |
| `ffmpeg` | FFmpeg binary | Returns version string |
| `shell` | Always available | Universal — every worker can run shell jobs |
| `git` | Git binary | Boolean |
| `docker` | Docker binary | Boolean |
| `python` | Python 2/3 binary | Boolean |
| `browser` | Playwright, Puppeteer, or Chrome/Chromium | Returns engine name |
| `gpu` | nvidia-smi | Returns device name + VRAM per GPU |
| `cpus` | OS info | Number of CPU cores |
| `memory_gb` | OS info | Total RAM in GB |

### Config-Declared

Capabilities that can't be auto-detected (API integrations, agent runtimes) are declared in `~/.spine/worker.json` and merged with auto-detected ones at registration:

```json
{
  "capabilities": {
    "web_search": true,
    "web_fetch": true,
    "llm": true,
    "image.generate": true
  }
}
```

### Capability-Based Job Routing

Jobs are matched to workers by capability. A worker only receives jobs it can handle:

- `video.render` jobs → only assigned to workers with `video.render` capability
- `shell.execute` jobs → assigned to any worker (universal type)
- Unmatched jobs stay pending in the queue until a capable worker connects

This enables mixed setups where a low-spec cloud machine handles LLM/browser tasks while a desktop handles video rendering.

## Requirements

- Node.js 18+
- Remotion (auto-installed per job, for `video.render`)
- FFmpeg (optional, for post-processing)

## Architecture

The worker connects to Brain OS via two possible transports:

- **SSE (Server-Sent Events)** — real-time job delivery (default)
- **Polling** — fallback, checks every 10 seconds

Brain OS dispatches to workers via three adapter types:

- **HTTP push** — direct POST to worker's `http_url` endpoint
- **Queue** — INSERT into `job_queue`, worker picks up via SSE/polling
- **MCP** — Model Context Protocol JSON-RPC for MCP-compatible servers

## License

MIT
