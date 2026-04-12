# Manual Test Checklist

**Purpose:** Systematic verification of all v1.0 features as you use the system
**Last updated:** 2026-04-11

---

## How to Use This Checklist

1. Go through features naturally as you work
2. Check off items when verified working
3. Note issues in OBSERVATIONS section
4. Update after any code changes

---

## PHASE 9: REL HARDENING & MEMORY ARCHITECTURE

### 09-01: Fast Capture API

- [ ] POST /api/data?resource=rel creates entity
- [ ] Entity gets status=pending_synthesis for long text
- [ ] Entity gets status=complete for short text + type
- [ ] GET returns stored entities

### 09-02: Smart Dump

- [ ] GET estimate shows cost in USD
- [ ] POST structural creates REL
- [ ] POST distiller chunks content

### 09-03: Synthesis Worker

- [X] Pending count displays correctly
- [X] Run Synthesis populates L1 summaries
- [X] Check UI at: Settings → Provider Diagnostics → Synthesis tab

### 09-04: Temporal Governance

- [ ] stale detection flags old items
- [ ] conflicts detection works

### 09-07: REL Explorer

- [ ] Stats show correct counts
- [ ] Depth parameter works

---

## PHASE 1-8: CORE FEATURES

### 1. REL Entity Graph & Tagging

- [X] Files created in project appear
- [?] User tags sync bidirectionally  -- not sure how to check
- [?] File metadata changes propagate -- not sure how to check 

### 2. Workflow System

- [X] Workflow templates load (12 system workflows)
- [!] User templates don't duplicate (FIXED 2026-04-11)
- [!] Templates save correctly
  User templates dont duplicate and Templates save correctly are similar to the Test 4 below workflow builder, as there is no other UI element for me to interact with the workflows??  Unless I am mistaken?
### 3. Workflow Execution

- [!] Run workflow executes steps
- [!] State persists across reloads
- [!] Manual pause/resume works
Workflow not working,  
console logs 
WorkflowRunner-CUhEy6dj.js:1 [WorkflowRunner] Template selected: video-auto-pipeline inputs: (3) [{…}, {…}, {…}]
WorkflowRunner-CUhEy6dj.js:1 [WorkflowRunner] Showing input form for 3 fields
index-BittTvxd.js:41 [Workflow] Starting workflow: template=video-auto-pipeline, project=martins-first-content-project-mnuvt2x1, brief=topic: 12
niche: 33
audience: 44
index-BittTvxd.js:42 [Workflow] Parsed inputs: {topic: '12', niche: '33', audience: '44'}
index-BittTvxd.js:40  POST https://the-brain-2.vercel.app/api/data?resource=workflow-instances 500 (Internal Server Error)
Lr @ index-BittTvxd.js:40
Ge @ index-BittTvxd.js:40
start @ index-BittTvxd.js:40
qm @ index-BittTvxd.js:42
Q @ WorkflowRunner-CUhEy6dj.js:2
onClick @ WorkflowRunner-CUhEy6dj.js:2
us @ index-BittTvxd.js:37
ps @ index-BittTvxd.js:37
Yn @ index-BittTvxd.js:37
Ml @ index-BittTvxd.js:37
Wl @ index-BittTvxd.js:37
(anonymous) @ index-BittTvxd.js:37
md @ index-BittTvxd.js:40
No @ index-BittTvxd.js:37
Os @ index-BittTvxd.js:37
ys @ index-BittTvxd.js:37
ho @ index-BittTvxd.js:37
WorkflowRunner-CUhEy6dj.js:2 Failed to start workflow: Error: Server error: Cannot read properties of undefined (reading 'available')
    at Lr (index-BittTvxd.js:40:62754)
    at async qm (index-BittTvxd.js:42:83)
    at async Q (WorkflowRunner-CUhEy6dj.js:2:6)
Q @ WorkflowRunner-CUhEy6dj.js:2
await in Q
onClick @ WorkflowRunner-CUhEy6dj.js:2
us @ index-BittTvxd.js:37
ps @ index-BittTvxd.js:37
Yn @ index-BittTvxd.js:37
Ml @ index-BittTvxd.js:37
Wl @ index-BittTvxd.js:37
(anonymous) @ index-BittTvxd.js:37
md @ index-BittTvxd.js:40
No @ index-BittTvxd.js:37
Os @ index-BittTvxd.js:37
ys @ index-BittTvxd.js:37
ho @ index-BittTvxd.js:37
WorkflowRunner-CUhEy6dj.js:2 ✗ Failed to start: Server error: Cannot read properties of undefined (reading 'available')


### 4. Workflow Builder UI

- [?] Canvas loads  --  the canvas/middle box loads where the steps are listed in order and I can reorder them, but no actual "design canvas" with graphical interface appears.  I need to be able to handle multibranch design etc within this builder interface.
- [X] Steps can be reordered
- [!] Save to database works  --  there is only 1 save option, it is under the "workflow inputs" box, if the workflow input has not been filled in I can see the save button but it does nothing.  there is no save button in the "steps ordering" box/canvas, there is no save button on the "step properties" box.  There needs to be an overall "save" button aswell as "save" under each builder area (workflow input/steps/step properties).   The navigation on this area is broken still,  the Workflow steps and the Steps ordering boxes both have a scroller but the left hand area with "workflow input" and " import/export" doesnt have a scroller so it getss broken when tryin to use it I cant move to the bottom of the area.

Also in the "Workflow Steps Properties" box we have the option to "Autoassign" but im not sure what that is for??
Also we need to check the trustgate system, currently it is either On or Off, either no trustgate OR yes trustgate human approval option, we need to consider how we implement an "LLM Review" as the tier 2 trustgate, so 1 - auto, no review move straight to next step, 2 - semi - second LLM approval to review task ,  3 - Full human trust gate -- tasks waits for human approval (what we have working wel now)  we DO NOT want to mess up the working trustgate it just needs to be considered that this is what we need and maybe change it now.

### 5. AI Provider System

- [X] Provider cascade works
- [!] Cost estimation displays  --  not yet no cost estimation is being displayed.
- [X] Fallback to next provider on failure

### 6. Provider Diagnostics UI

- [X] Dashboard loads at /provider-diagnostics
- [X] Test button works  --  Overview tab test button works.  Main "provider test" page has been merged into the diagnostics page, that also works.  
- [!] Stats update after tests -- No nothing happens.  Stats need logging into DB instead of taking browser whatever logs as stats as they refresh ---
Issue 1: Usage stats / History not updating
The providerStats.js uses in-memory storage (a Map). Vercel serverless functions are stateless — each request gets a fresh instance, so the stats accumulated during a test call are lost by the time the next request comes in to read them. This is a known limitation noted in the 08-01-SUMMARY.md. Not worth fixing now — history needs a DB table to persist. Leave it for later.

---- !!! ---- WE FIXED THIS WITH CLAUDES HELP --- /provider-diagnostics page provider testing doesnt work.  Overview/test/usage all dont work. usage doesnt update.  both test pages no test happens, test page says 404 after each individual test.
-------CLAUDES PLAN --------
Root problems in current ProviderDiagnostics:

Test tab calls providerDiagnostics.test(providerId) — this hits api/provider-diagnostics.js which is broken (404s). It's NOT using the working providerTest.test() from ProviderTest.jsx
Synthesis tab calls dataApi.getData('synthesis', { run: 'true' }) as a GET — the synthesis worker tries to call /api/agents which needs browser cookies, fails server-side
Overview tab calls providerDiagnostics.getAll() — also hitting the broken diagnostics endpoint

The fix plan:

Test tab: Rip out the broken providerDiagnostics.test() calls, replace with the exact working pattern from ProviderTest.jsx — use userAISettings.getProviders() + providerTest.test() with per-model cards, free-only toggle, custom prompt. Essentially embed ProviderTest directly as the Test tab
Synthesis tab: Change runSynthesis to POST to a new internal endpoint api/synthesis-internal.js that uses server-side env keys with the free cascade directly (no /api/agents involved). Add verbose logging output to the UI
Overview tab: Keep structure but fix the data source
---- !!! ---- WE FIXED THIS WITH CLAUDES HELP ---   /provider-test page works well no problems, this was the old page, we should upgrade/merge "/provider-test" page with the "provider-diagnostics" page, dont change what is already working on /provider-test page just use the working code to build upon for the /provider-diagnostics" page.  remember we need robust diagnostics so we dont let any feature get boken, like the llm synthesis page etc.

### 7. Project/File Management

- [X] Create project works
- [X] Folders organize correctly
- [X] File search returns results

### 8. General UX

- [X] Login/logout works
- [X] Navigation works
- [?] Offline fallback works

---

## OBSERVATIONS

### Known Issues (as of 2026-04-11)

1. **Template Duplication** - FIXED in code, need DB cleanup
   - Was creating duplicate templates on every save
   - Fixed: now checks existing before insert

2. **Synthesis Worker LLM** - Server auth issue
   - /api/agents call fails from server context
   - Falls back to light extraction
   - Need verbose UI logging   ****FIXED !!   Please explain to user how he can check what has been synthesised for the l1 field, and also explain where in the code the synthesis logic resides so it can be inspected/improved/etc at a later date (maybe we need to update the system documentation ?)

3. **Trust Aggregation** - Not writing to workflow_trust table
   - trust_events has rows but aggregate is 0

##### DISCOVERY

  -  Folder/file system within projects.  We cannot delete a file?  or the delete file is not easily accessible.  Also we should be able to move a file to a different folder maybe?  how would the rel handle that?  no subfolder option?
  - Workflows tab (where we manage the running workflows and workers) the "desktop workers" are still registered and still have 1 pending task despite me performing a "system reset".  there should definitely be no pending tasks and I think when we do system reset then there should be no workers left in the database either?

 --  No UI stuff for "Smart Dump",  in "Projects -->  Meta" tab we have an error --> "failed to load summaries" displayed where the summaries should be.  I think we need to figure out the UI and missing elements now, go through the findings in this document, and have a tidy up/housekeeping sweep, fix any missing UI elements, tie all our features up together nicely now.  Also no UI for "fast capture, REL explore or temporal governance"

---

## Quick Test Commands

```bash
# Test REL entities
curl "https://the-brain-2.vercel.app/api/data?resource=rel&limit=1" -H "Authorization: Bearer $TOKEN"

# Test Synthesis
curl "https://the-brain-2.vercel.app/api/data?resource=synthesis&status=pending" -H "Authorization: Bearer $TOKEN"

# Test Providers
curl "https://the-brain-2.vercel.app/api/provider-diagnostics" -H "Authorization: Bearer $TOKEN"

# Test Workflows
curl "https://the-brain-2.vercel.app/api/data?resource=workflows" -H "Authorization: Bearer $TOKEN"

# Test Templates (should be ~5 unique)
curl "https://the-brain-2.vercel.app/api/data?resource=templates" -H "Authorization: Bearer $TOKEN"
```

---

## Getting Help

1. Check error logs in Vercel Dashboard → Function Logs
2. Check browser console (F12)
3. Check errorlogging.md in project root
4. Run `/gsd-help` for GSD commands
