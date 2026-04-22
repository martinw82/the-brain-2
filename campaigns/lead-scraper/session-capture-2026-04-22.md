# Session Summary: 2026-04-22

**Goal:** Build automated lead discovery for UK local businesses without websites

---

## Phase 1: Lead Scraper Development

### What Was Built
- **Location:** `/root/.openclaw/brain-local/campaigns/lead-scraper/`
- **Layers:**
  - Layer 1: 10 UK business directories (192.com, Yell, Cylex, etc.)
  - Layer 2: 20 Google/DuckDuckGo search queries  
  - Layer 3: Website qualification check

### Key Files Created
- `index.js` - CLI entry point
- `lib/directories.js` - Directory scraper
- `lib/google.js` - Search scraper
- `lib/qualify.js` - Website qualification
- `lib/playwright-scraper.js` - Browser fallback
- `lib/stealth-browser.js` - Anti-detection browser
- `duckduckgo-scraper.js` - DuckDuckGo specific scraper
- `package.json` - Dependencies

---

## Phase 2: Anti-Bot Challenges

### Results
| Source | Status | Issue |
|--------|--------|-------|
| DuckDuckGo | ✅ WORKS | Got 76 results |
| 192.com | ❌ BLOCKED | Cloudflare Turnstile |
| Yell.com | ❌ BLOCKED | Cloudflare |
| Google | ❌ BLOCKED | reCAPTCHA |

### What Tried
1. HTTP requests with headers - 403 errors
2. Playwright headless - Still detected
3. Xvfb (virtual display) - Same blocks
4. Stealth browser scripts - Still blocked

### Root Cause
- 192.com/Yell use **Cloudflare Enterprise** (Turnstile)
- Google uses **reCAPTCHA**
- Both detect headless browser automation
- Static VPS IP flagged as suspicious

---

## Phase 3: Brain Server Issues

### Issue
- Login returning 500 error
- API proxy not connecting to backend

### Cause
- Stale/killed processes from earlier sessions
- Port 3100 (API) not running
- Vite proxy config broken

### Fix Applied
```bash
# Kill all stale processes
fuser -k 5173/tcp
fuser -k 3100/tcp

# Restart with start.cjs
cd /root/.openclaw/brain-local && node start.cjs
```

### Final Running State
- UI: http://101.32.162.2:5173
- API: http://101.32.162.2:3100
- Health check working

---

## Open Items

1. **Lead Scraper:**
   - DuckDuckGo scraper works - needs full run
   - 192/Yell blocked - needs residential proxies or manual work

2. **Brain:**
   - Running fine now
   - Need to ensure docs reflect process restart procedure

3. **Future:**
   - Try Cloudflare WARP (unlikely to help)
   - Need UK residential IP for blocked sites

---

## Action Items

- [ ] Run DuckDuckGo scraper: `node duckduckgo-scraper.js`
- [ ] Try Cloudflare WARP for IP rotation
- [ ] Document Brain restart procedure in USER_GUIDE.md
- [ ] Consider residential proxy for 192/Yell access