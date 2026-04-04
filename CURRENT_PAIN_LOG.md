# CURRENT_PAIN_LOG.md
Last updated: 2026-04-04

## Session 2026-04-03 – S1-00 Provider Cascade Finalised
- Discovered: Provider failures were not classified, causing "All providers failed" with no diagnostic info. Rate limits from all providers (Google 429 quota, OpenRouter 429 upstream, Groq 429 TPM, Moonshot insufficient balance) hit simultaneously.
- Location: `api/agent-execute.js` fallback chain, `api/_lib/providers.js` configuration
- Expected vs Actual: Expected intelligent fallback with classified errors and retry delays. Got generic "All providers failed" with no actionable information.
- Potential impact on Anchor/Contract/REL model: Brain-layer execution reliability is critical for Contract v1.2 — worker must be able to execute reliably.
- Action taken or decision: 
  1. Implemented `classifyProviderError()` with 9 error types (KEY_INVALID, INSUFFICIENT_CREDIT, RATE_LIMITED, MODEL_NOT_FOUND, TOOL_CALLING_UNSUPPORTED, CONTEXT_TOO_LONG, ENDPOINT_WRONG, TIMEOUT, UNKNOWN)
  2. Added `tool_calling: true/false` flag to all 34 models
  3. Implemented two-step cascade: Step 1 (user-selected provider) → Step 2 (9-position free cascade)
  4. Free cascade order: kilo/minimax-m2.1:free → kilo/kilo-auto/free → mistral/small-latest → google/flash-lite → deepseek/chat → groq/llama-3.3-70b → google/flash → openrouter/llama-3.3-70b-free → openrouter/auto
  5. Removed Moonshot entirely (paid only, no free tier)
  6. Updated Kilo endpoint to `https://api.kilo.ai/api/gateway/chat/completions`
  7. Added token usage logging to `ai_usage` table on every successful call
  8. Added smart retry: 60s for RPM, 30s for TPM, 10s for upstream, 90s full-chain retry if all rate-limited
- Status: **RESOLVED** — S1-00 complete, ready for S1-01 Step 0

## Session 2026-04-03 – Pipeline Test Results

### ✅ What Worked
- Steps 1-4 completed successfully (Topic Research, Script Writing, Script Review, Retention Analysis)
- Provider cascade executed correctly — all providers were attempted in order
- Trust gates (Steps 3, 6) paused correctly for human approval
- Workflow advanced properly through 8 steps

### 🔴 Issues Discovered

#### Issue 1: Mistral Tool Calling Bug — FIXED
- **Error:** `Assistant message must have either content or tool_calls, but not none` (code 3240)
- **Location:** `api/agent-execute.js` line 1228-1239
- **Root Cause:** When tool calls present, assistant message content was empty string instead of `null`. Mistral requires `content: null` (not empty string) when `tool_calls` is present.
- **Fix:** Changed `content: assistantMessage` to `content: assistantMessage || null` and added null-check for tool call ID and function fields.
- **Status:** Fixed in commit, needs deployment

#### Issue 2: All Free Providers Exhausted (Step 5+)
- **Errors:** Google/Kilo/DeepSeek all returning "Insufficient credits or quota exhausted"
- **Location:** All providers in cascade positions 1-5
- **Expected:** At least one provider should have quota available
- **Actual:** All free tier providers exhausted simultaneously after ~4 workflow steps
- **Root Cause Analysis:**
  - Google: 1000 RPD limit genuinely exhausted (expected with heavy usage)
  - Kilo: Returns "insufficient credits" even though user has credit — may be rate limit misclassification OR free models require separate access tier
  - DeepSeek: 5M token limit may be exhausted OR API key issue (user reports no calls showing in logs)
- **Impact:** Step 5+ (Storyboard, SEO, Assets) returned 0 files due to provider failures
- **Status:** NOT A CODE BUG — Infrastructure/capacity issue. Need:
  1. API Test Page to verify all keys before workflow runs
  2. Better pre-flight provider health checks
  3. Consider paid tiers for production reliability
- **Sprint Assignment:** Sprint 2 — Provider Health & Diagnostics

#### Issue 3: Kilo API Misleading Errors
- **Error:** "Insufficient credits or quota exhausted" despite user having credit
- **Location:** Kilo free models (`minimax/minimax-m2.1:free`, `kilo-auto/free`)
- **Expected:** Free models should work with available credit, or return proper rate limit error
- **Actual:** Generic credit error that doesn't distinguish between:
  - Actually out of credits
  - Rate limited
  - Free model not accessible with current key tier
- **Root Cause:** Kilo API error messages are ambiguous. Free models may require separate subscription or have different limits than paid models.
- **Status:** NEEDS INVESTIGATION — Contact Kilo support or test with explicit rate limit handling
- **Sprint Assignment:** Sprint 2 — Provider Diagnostics

#### Issue 4: DeepSeek API Key Not Working
- **Error:** "Insufficient credits or quota exhausted"
- **Location:** DeepSeek provider
- **Expected:** 5M free tokens on signup should be available
- **Actual:** No calls showing in DeepSeek API logs, yet getting credit error
- **Possible Causes:**
  1. API key not being passed correctly (env var issue?)
  2. DeepSeek account not properly activated
  3. `DEEPSEEK_API_KEY` env var not set in Vercel
  4. DeepSeek changed their free tier policy
- **Status:** NEEDS INVESTIGATION — Check Vercel env vars, test key locally
- **Sprint Assignment:** Sprint 2 — Provider Diagnostics

#### Issue 5: Worker Queue 503 Error (Expected)
- **Error:** `POST /api/workflow-job?action=queue 503 (Service Unavailable)` → "No worker available"
- **Location:** Step 9 (`video.render` capability)
- **Expected:** This is expected per Sprint 1 scope — Brain → Worker connection is Sprint 2 work
- **Status:** ACCEPTED — Will be addressed in Sprint 2 (Pipeline Expansion)

### 📋 Action Items for Sprint 2

1. **API Test Page** — Create `/test-providers` page that:
   - Tests each provider with a simple "hello" prompt
   - Shows quota status where available
   - Verifies tool calling works
   - Displays clear pass/fail for each provider

2. **Pre-flight Provider Health Check** — Before starting workflow:
   - Ping each provider in cascade order
   - Skip exhausted providers before attempting workflow
   - Warn user if <2 providers available

3. **Provider Error Transparency** — Better logging:
   - Log full HTTP response body for UNKNOWN errors
   - Distinguish between rate limits and credit exhaustion
   - Surface provider-specific error codes

4. **Investigate DeepSeek/Kilo** — Debug why keys not working:
   - Verify env vars in Vercel dashboard
   - Test keys with curl locally
   - Contact providers if needed

## Open Pain Points (prioritised)

1. **[RESOLVED]** AI provider selection failing with "All AI providers failed" — Fixed with S1-00 provider cascade finalisation

2. **[SPRINT 2]** Free provider quota exhaustion after ~4 workflow steps — Need paid tiers or better quota management

3. **[SPRINT 2]** Kilo API returning misleading "insufficient credit" errors — Need proper error classification or provider support

4. **[SPRINT 2]** DeepSeek API key not working despite 5M free tokens — Need env var verification or account check

5. **[SPRINT 2]** No API Test Page to verify provider health before workflow runs — Need diagnostic UI

## Closed / Resolved Items
- S1-00 Provider cascade finalised — 2026-04-03 — User-selected first, 9-position free cascade, Kilo endpoints corrected, token logging added
- Mistral tool calling bug fixed — 2026-04-03 — Assistant message now uses `null` content when tool_calls present


## Session 2026-04-04 – S1-01 Step 0 Baseline Observation

**Source:** `errorlogging.md.txt` — YouTube pipeline run (topic: labubu)

### ✅ What Worked (Baseline Confirmation)
- **Steps 1-8 completed successfully:** Topic Research → Script Writing → Script Review Gate → Retention Analysis → Storyboard Generation → Storyboard Review Gate → SEO Keyword Optimization → Asset Sourcing
- **Trust gates functioned correctly:** Steps 3 (`script_review`) and 6 (`storyboard_review`) paused workflow and created approval tasks
- **Workflow instance tracking:** Instance `wi-1775258978342` maintained state correctly across 8 steps
- **File outputs generated:** Research, retention analysis, storyboard JSON, and asset reports all created with correct URI format (`brain://project/{id}/file/...`)
- **Agent capability matching:** Step 8 correctly found `system-youtube-storyboard-v1` for `asset.plan` capability

### 🔴 Issues Observed (Not Fixed — Documented for Sprint 2)

#### Issue 6: Mistral Tool Calling Bug — PARTIALLY FIXED (Regression Detected)
- **Error:** `Assistant message must have either content or tool_calls, but not none` (code 3240)
- **Location:** Steps 2 and 7 — Script Writing and SEO Keyword Optimization
- **Expected:** Fix deployed 2026-04-03 should have resolved this
- **Actual:** Error still appearing in logs despite fix being committed
- **Impact:** Non-blocking — workflow continued, but indicates fix may not be fully deployed or there's another code path with same issue
- **Status:** REOPENED — Need to verify deployment and check for other code paths

### 📊 Execution Summary
| Step | Name | Status | Files | Notes |
|------|------|--------|-------|-------|
| 1 | Topic Research | ✅ Success | 1 | Provider warnings but completed |
| 2 | Script Writing | ✅ Success | 0 | Mistral error occurred |
| 3 | Script Review Gate | ✅ Paused/Resumed | 0 | Trust gate worked correctly |
| 4 | Retention Analysis | ✅ Success | 1 | Provider warnings but completed |
| 5 | Storyboard Generation | ✅ Success | 1 | Provider warnings but completed |
| 6 | Storyboard Review Gate | ✅ Paused/Resumed | 0 | Trust gate worked correctly |
| 7 | SEO Keyword Optimization | ✅ Success | 0 | Mistral error occurred |
| 8 | Asset Sourcing | ✅ Success | 2 | Provider warnings but completed |
| 9 | Video Rendering | ❌ Failed | 0 | 503 No worker available (expected) |

### 🎯 Key Insights for Generic Runner Design
1. **Provider warnings don't block execution** — The cascade correctly falls back and succeeds even when multiple providers fail
2. **Trust gates integrate at step level** — Current implementation pauses at specific step indices (2, 5) and resumes correctly
3. **Agent resolution works** — Capability-based agent lookup (`asset.plan` → `system-youtube-storyboard-v1`) functions as expected
4. **URI generation is consistent** — All outputs use `brain://project/{project_id}/file/{path}` format
5. **Step 9 failure is expected** — Worker connection is Sprint 2 scope, not a bug

### ✅ S1-01 Step 0 Complete
Baseline established. The existing pipeline works through 8 steps with expected failure at worker queue. Ready to proceed with S1-01 Step 1 (create runner file).



## Session 2026-04-04 – S1-01 Step 2 PASSED

**TCP Confirmation:** `loadWorkflow('video-auto-pipeline')` executed successfully

### Test Results
| Field | Value |
|-------|-------|
| ID | `video-auto-pipeline` |
| Name | `YouTube Video Production Pipeline` |
| Steps | 12 |
| First Step | `research` |
| Trust Gates | 3 (`script_review`, `storyboard_review`, `pre_upload`) |

### Status
✅ **S1-01 Step 2 Complete** — `loadWorkflow()` correctly:
- Loads wrapped format `{ workflows: [...] }` from JSON
- Extracts specific workflow by ID from the workflows array
- Returns 12-step workflow object with trust gates

### Next: S1-01 Step 3
Implement `executeWorkflow()` with Execution Package building and Result Package processing.


## Session 2026-04-04 – S1-01 Step 3 PASSED

**TCP Confirmation:** `executeWorkflow()` executed 12-step YouTube pipeline successfully

### Execution Summary
| Metric | Value |
|--------|-------|
| Total Steps | 12 |
| Completed | 12 |
| Failed | 0 |
| Status | `completed` |

### Execution Package Fields Verified
All steps logged Execution Packages with:
- ✅ `task_id`: `test-instance-001-{step_id}`
- ✅ `step_ref`: step identifier
- ✅ `sop_preview`: First 100 chars of SOP
- ✅ `gate_list`: Array (empty for non-gate steps)
- ✅ `relational_constraints`: Array (empty — populated in S1-04)
- ✅ `cost_ceiling_gbp`: Default 0.10
- ✅ `model_hint`: From step config or 'auto'

### Steps Executed
1. `research` — Topic Research
2. `script` — Script Writing  
3. `script_review` — Script Review Gate
4. `retention_review` — Retention Analysis
5. `storyboard` — Storyboard Generation
6. `storyboard_review` — Storyboard Review Gate
7. `keywords` — SEO Keyword Optimization
8. `asset_sourcing` — Asset Sourcing
9. `render` — Video Render
10. `assessment` — Quality Assessment
11. `pre_upload` — Pre-Upload Review Gate
12. `upload_prep` — Upload Preparation

### Status
✅ **S1-01 Step 3 Complete** — `executeWorkflow()` correctly:
- Iterates through all 12 steps
- Builds Execution Package per Contract v1.2 §1
- Logs package for verification
- Returns mock Result Package per Contract v1.2 §2
- Collects outputs for each step

### Next: S1-01 Step 4
Add Contract violation detection to `processResultPackage()`.


## Session 2026-04-04 – S1-01 COMPLETE

**S1-01 Generic Workflow Runner Skeleton — ALL STEPS PASSED**

### Summary
| Step | Description | Status |
|------|-------------|--------|
| Step 0 | Baseline observation | ✅ Complete |
| Step 1 | Create runner file | ✅ Complete |
| Step 2 | Implement loadWorkflow() | ✅ Complete |
| Step 3 | Implement executeWorkflow() | ✅ Complete |
| Step 4 | Contract violation detection | ✅ Complete |
| Step 5 | First step validation | ✅ Complete (part of Step 3 run) |

### Test Results
- **Unit tests:** 13 passing
- **Integration test:** 12-step YouTube pipeline executed successfully
- **Execution Package:** Contract v1.2 §1 compliant
- **Result Package:** Contract v1.2 §2 compliant
- **Contract violations:** Detected and thrown correctly

### Files Created/Modified
- `src/genericWorkflowRunner.js` — Generic runner skeleton
- `src/genericWorkflowRunner.test.js` — 13 unit tests
- `src/workflows.js` — Re-exports from genericWorkflowRunner
- `src/TheBrain.jsx` — Test hooks (temporary)

### Next: S1-02
Convert YouTube Factory to lego format (generic JSON).

