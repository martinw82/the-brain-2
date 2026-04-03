-- Archived on [03-04-2026] � see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

# Spine AI Workflow Roadmap

**Last Updated:** 2026-03-30  
**Current Branch:** `kimi-debug-round1`  
**Status:** Workflow engine starts, AI provider management complete, needs file creation implementation

---

## ✅ COMPLETED (This Session)

### 1. Workflow Engine Fixes
- [x] Fixed workflow selection modal (wasn't selecting project)
- [x] Fixed 500 error on workflow start (DB column issues)
- [x] Fixed agent execution trigger (wrong function name)
- [x] Workflow instances now create successfully
- [x] Tasks are created for each workflow step

### 2. AI Provider Management
- [x] Added 10+ AI providers to `api/_lib/providers.js`:
  - Anthropic (Claude) - best tool support
  - OpenAI (GPT-4o, o3-mini)
  - DeepSeek - cheapest option ($0.14/M)
  - Moonshot/Kimi - free tier available
  - Mistral - free tier available
  - OpenRouter - many free models
  - Kilocode
  - Google (Gemini) - generous free tier
  - Groq - extremely fast
  - Together AI
- [x] Free tier indicators and pricing display
- [x] Provider filtering (All/Free/Cheap) in UI
- [x] Backend provider registry with model details

---

## 🎯 NEXT SESSION: Choose Your Path

### Option B: Implement File Creation (RECOMMENDED FIRST)
**Problem:** Agent outputs don't get saved to project files

**Current State:**
- Agent executes and returns text
- Text is displayed but NOT saved to `project_files` table
- SOP mentions files like `YT_RESEARCH_{topic}_{date}.md` but they don't exist

**What to Implement:**
1. Modify `api/agent-execute.js` `write_file` function to actually create files
2. Add file creation to workflow step completion
3. Store outputs in `project_files` table
4. Link files to workflow instances via `rel_entities` graph

**Files to Modify:**
- `api/agent-execute.js` - Ensure write_file creates DB entries
- `src/workflows.js` - Save agent output to files
- Potentially add new API endpoint for workflow file management

**Expected Behavior:**
```
YouTube Workflow Step 1 (Research) → Agent runs → Creates:
  - project-artifacts/YT_RESEARCH_ai_automation_2026-03-30.md
  - Contains: topic research, search volume, competition analysis
```

---

### Option C: Desktop Worker Setup
**Problem:** Video rendering requires local worker

**Current State:**
- Quick Video workflow has `worker_required: true`
- Job is queued to `job_queue` table
- No worker running to pick up jobs

**What to Implement:**
1. Set up `packages/spine-worker` locally
2. Configure worker with `video.render` capability
3. Connect worker to production API
4. Worker polls for jobs and executes Remotion renders

**Setup Steps:**
```bash
cd packages/spine-worker
npm install
# Configure API endpoint to production
npm start
```

**Expected Behavior:**
```
Workflow Step: Render Test Video
  → Queue job to job_queue
  → Worker picks up job
  → Runs Remotion render locally
  → Uploads video to R2
  → Marks job complete
  → Workflow advances
```

---

### Option D: Trust Gates (Human Approval)
**Problem:** Workflows don't pause for human approval at trust gates

**Current State:**
- YouTube pipeline has 3 trust gates (script review, storyboard review, pre-upload)
- Gates are defined in workflow JSON
- UI has TrustApprovalPanel but it's not wired to pause workflows
- Workflow continues without waiting for approval

**What to Implement:**
1. Modify `executeStep()` to check for `trust_gate: true`
2. If gate found, set workflow status to `paused` or `awaiting_approval`
3. Create approval request in `trust_events` table
4. Show in TrustApprovalPanel
5. On approval, resume workflow execution

**Files to Modify:**
- `src/workflows.js` - Pause at gates
- `src/components/TrustApprovalPanel.jsx` - Better integration
- `api/_lib/handlers/trust.js` - Approval handling

**Expected Behavior:**
```
Workflow Step 3: Script Review Gate
  → Agent creates script file
  → Workflow PAUSES
  → Shows in TrustApprovalPanel
  → User reviews and approves
  → Workflow RESUMES to step 4
```

---

## 📋 RECOMMENDED SEQUENCE

For a working YouTube pipeline, implement in this order:

### Phase 1: File Creation (Option B)
**Why first:** AI steps need to produce tangible outputs
- Agent research → Save research file
- Agent script → Save script file
- Agent storyboard → Save storyboard JSON
- These files are inputs to downstream steps

**Time estimate:** 2-3 hours

### Phase 2: Trust Gates (Option D)
**Why second:** Human approval is required between major stages
- Script review before production
- Storyboard review before render
- Pre-upload review before publishing

**Time estimate:** 3-4 hours

### Phase 3: Worker Setup (Option C)
**Why third:** Video rendering is final step
- Only needed for actual video production
- Can test workflow without worker first
- Requires local machine setup

**Time estimate:** 2-3 hours (plus local setup)

---

## 🔧 ADDITIONAL IMPROVEMENTS NEEDED

### Cost Tracking
- [ ] Implement `execution_log` table recording
- [ ] Track per-workflow spend
- [ ] Alert at 80% of £15/month budget

### Error Handling
- [ ] Retry failed steps with exponential backoff
- [ ] Dead letter queue for failed workflows
- [ ] Better error messages in UI

### Workflow Progress
- [ ] Real-time progress updates (WebSocket or SSE)
- [ ] Visual step indicator in workflow detail view
- [ ] Estimated completion times

### Multi-Provider Routing
- [ ] Use cheapest provider for simple tasks
- [ ] Use best provider for tool-heavy tasks
- [ ] Automatic fallback if provider fails

---

## 🧪 TESTING WORKFLOWS

### Quick Test (No AI, Just Worker)
```
Workflow: ⚡ Quick Video Render
Steps: 1 (video.render)
Requires: Desktop worker running
Expected: 10-second test video rendered
```

### AI-Only Test (No Worker)
```
Workflow: YouTube Video Production
Stop at: Step 8 (before render)
Requires: AI API key configured
Expected: Research, script, storyboard files created
```

### Full Pipeline Test
```
Workflow: YouTube Video Production
Requires: AI API key + Desktop worker
Expected: Complete video from research to upload package
```

---

## 📁 KEY FILES REFERENCE

| File | Purpose |
|------|---------|
| `api/_lib/providers.js` | AI provider registry (10+ providers) |
| `api/agent-execute.js` | Agent execution with tools |
| `src/workflows.js` | Workflow engine |
| `src/components/WorkflowRunner.jsx` | Workflow UI |
| `src/components/TrustApprovalPanel.jsx` | Approval UI |
| `api/workflow-job.js` | Worker job queue API |
| `packages/spine-worker/` | Desktop worker |

---

## 🚀 DEPLOYMENT CHECKLIST

Before next session:
- [ ] Deploy current `kimi-debug-round1` branch
- [ ] Add AI API key to Vercel env vars (for testing)
- [ ] Run DB migrations if any new tables added
- [ ] Clear browser cache

Environment variables to set:
```
# For testing with free tiers
OPENROUTER_API_KEY=sk-or-...
GOOGLE_API_KEY=AIza...
GROQ_API_KEY=gsk_...

# For production quality
ANTHROPIC_API_KEY=sk-ant-...
```

---

## 📝 NOTES FOR NEXT SESSION

1. **File Creation Priority:** The workflow SOPs reference specific output files (`YT_RESEARCH_*.md`, etc.). Without these being created, the workflow is just a task tracker, not a content generator.

2. **Free Tier Testing:** Use OpenRouter or Google Gemini for testing - they have generous free tiers. Switch to Anthropic for production tool use.

3. **Worker Optional:** The YouTube pipeline has 12 steps. Only step 9 (render) requires the worker. Steps 1-8 and 10-12 can work without it.

4. **Trust Gates Critical:** Without trust gates, the workflow will auto-run through all steps without human oversight. This is fine for testing but not for production.

---

**Ready to continue?** Pick Option B, C, or D and let's make workflows actually produce content! 🎬
