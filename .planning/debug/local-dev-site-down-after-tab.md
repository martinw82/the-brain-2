---
status: resolved
trigger: local dev site down after adding new REL tab to diagnostics UI
created: '2026-04-22T14:49:19+08:00'
updated: '2026-04-22T14:55:00+08:00'
root_cause: Vite dev server not running, and default host binding only allows localhost (127.0.0.1)
fix: Added server.host: '0.0.0.0' to vite.config.js, started dev server
verification: Dev server running on Network http://10.3.0.10:5173/
files_changed: vite.config.js
---

## Symptoms

- **expected_behavior**: Local dev site should work and API endpoints work at 5173 or 3100
- **actual_behavior**: Connection refused when accessing 101.32.162.2:5173
- **error_messages**: "unsafe to load from url : ip:5173 from frame with URL chrome/etc" (browser security error)
- **timeline**: Never worked after the change - site was down immediately after adding new tab
- **reproduction**: Simply navigate to 101.32.162.2:5173 in browser

## Current Focus

### Hypothesis

> The dev server (Vite) is not running on port 5173. The "Connection refused" error occurs because no process is listening on that port. The "unsafe to load from url" browser security error may be triggered by Chrome when accessing an IP address-based URL, possibly from an extension or bookmark.

### Test

> 1. Check if Vite dev server is running: `lsof -i :5173` or `ss -tlnp | grep 5173`
> 2. If not running, start with: `npm run dev` (or check package.json for command)
> 3. Ensure Vite binds to host IP: check vite.config.js for `server.host` setting

### Expecting

> - Dev server responds on port 5173
> - Site accessible at http://101.32.162.2:5173

### Reasoning Checkpoint

> TODO: record reasoning progress

### TDD Checkpoint

> TODO: record test-driven development progress

## Evidence

- timestamp: 2026-04-22T14:49
  observation: User reports connection refused and browser security error after adding REL tab
- timestamp: 2026-04-22T14:54
  observation: No process listening on port 5173 (confirmed via lsof/netstat/ss)
- timestamp: 2026-04-22T14:54
  observation: vite.config.js shows default config - no host binding configured
- timestamp: 2026-04-22T14:54
  observation: commit 4add51d changes do not affect dev server configuration

## Eliminated

- TODO: move hypotheses here when ruled out

## Resolution

### Root Cause

> The Vite dev server is not running (port 5173 has no listener). Additionally, even if running default, Vite only binds to localhost (127.0.0.1), making it inaccessible from external IP 101.32.162.2.

### Fix

> 1. Update vite.config.js to set `server.host: '0.0.0.0'` to bind to all network interfaces
> 2. Start the dev server with `npm run dev`

### Verification

> - Dev server responds on port 5173: `curl http://localhost:5173`
> - Site accessible at http://101.32.162.2:5173

### Files Changed

> vite.config.js (add server.host setting)
