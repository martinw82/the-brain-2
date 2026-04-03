-- Archived on [03-04-2026] — see BRAIN_ARCHITECTURE_ANCHOR.md and BRAIN_WORKER_CONTRACT.md for current rules

# WORKFLOW-to-WORKER Debug & Architecture Discussion

**Created:** 2026-03-31
**Status:** Open — needs investigation and architectural decisions

---

## Part 1: File Creation Debug

### The Problem
Workflow agent steps complete successfully (iterations=5, success=true) but NO files appear in project_files table or project hub UI.

### What We Have Tried
1. Fixed write_file INSERT - added missing user_id column (was causing silent failure on TiDB)
2. Fixed fallback INSERT - removed non-existent type column
3. Added fallback file creation - when agent returns text but no tool calls, creates file directly
4. Added retry logic - when expected outputs exist but files=0, pushes you MUST use write_file message
5. Added error logging - console.error in catch blocks
6. Strengthened prompt - rule 6 always mandates file creation

### What We Know
- The SQL INSERT uses correct columns: project_id, user_id, path, content
- The project_files schema has these columns (confirmed via schema.sql)
- The project hub queries the correct table and columns
- The write_file function has its own try/catch
- The fallback code has its own try/catch

### What We Don't Know (Needs Vercel Function Logs)
1. Is the fallback code even running? Need to see [AgentExecute] FALLBACK: log line
2. What is finalContent when the fallback runs? The agent might be making tool calls that consume iterations but never returning a text response with content
3. Is effectiveProjectId set? It comes from project_id in the request body
4. If the INSERT runs, does it succeed? Catch block logs but does not surface to UI
5. Does the FK constraint cause a violation? project_id references projects(id)

### Most Likely Root Cause
The agent loop runs 5 iterations. The LLM (free model from OpenRouter/Groq) likely:
- Makes some tool calls (read_file, search_projects, etc.)
- Returns text responses without calling write_file
- On the final iteration, returns text without tool calls -> finalContent = assistantMessage -> break

BUT: finalContent might be set to the LAST assistant message which could be a tool-call response (not actual content). Or the agent might call mark_complete which updates the task status but the fallback still runs with potentially empty content.

### How to Verify (Next Session)
1. Check Vercel function logs for [AgentExecute] FALLBACK: messages
2. Check Vercel function logs for [AgentExecute] write_file CREATED: messages
3. Add a direct DB query: SELECT * FROM project_files WHERE project_id to see if files ARE being created but not displayed
4. Check if effectiveProjectId is actually set in the request

---

## Part 2: Brain vs Worker Architecture

### Current State
Agent execution runs in Vercel serverless function (api/agent-execute.js):
- Makes LLM API call to configured provider
- LLM can call tools: read_file, write_file, create_task, mark_complete
- All tools are DB operations - no real web search, no browser, no file system

### The Problem
The YouTube pipeline needs agents that can:
- Research: Search the web for trending topics, validate search volume, check competition
- Script writing: Write structured scripts (needs LLM capability, works serverless)
- Storyboard: Generate Remotion JSON (needs LLM capability, works serverless)
- Video rendering: Run Remotion locally (MUST be desktop worker)

Research is the critical bottleneck - the agent literally cannot search the web.

### Architecture Options

**Option A: Keep serverless, add search API tool**
- Add web_search tool to agent-execute.js function definitions
- Tool calls a search API (SerpAPI, Brave Search, Google Custom Search)
- Cost: pennies per search
- Limitation: no browser automation, search results are snippets not full pages

**Option B: Route research steps to desktop worker**
- Research step creates a job in job_queue
- Desktop worker picks up the job
- Worker runs a local CLI agent with web search, browser, shell access
- Worker uploads results (markdown file) to Brain via API
- Brain continues workflow

**Option C: Hybrid approach**
- Simple steps (script, storyboard) -> serverless (cheaper, always available)
- Complex steps (research, render) -> desktop worker (needs real tools)
- Workflow template declares worker_required: true for steps that need desktop

### Recommendation
Option C (Hybrid) is the right long-term architecture. But for now:
- Add web_search tool to serverless agent (Option A) as a quick fix
- Use desktop worker for video rendering (already planned)
- Migrate research to worker later if search API is not sufficient

---

## Part 3: REL Data Tagging and Evolving Knowledge

### The Problem
Each workflow stage produces evolving data:
1. Research -> topic analysis, competition data, trending angles
2. Script -> 4-6 segment video script
3. Storyboard -> Remotion JSON scene definitions
4. Render -> video file (mp4)
5. Assessment -> quality score, improvement suggestions

This data needs to be:
- Stored in the project folder (discoverable by other agents)
- Tagged in the REL entity graph (provenance tracking)
- Scoped to the specific video/project
- Evolving (research informs script, script informs storyboard)

### Current REL System
- rel_entities table: stores entity URIs with type, status, metadata
- rel_entity_links table: stores relationships (generated_by, part_of, depends_on)
- rel_entity_tags table: stores tags for discovery
- Entity URIs follow pattern: brain://project/{id}/file/{path}

### Proposed Project Folder Structure
content assets/
  youtube videos/
    {topic-slug}/
      research.md
      script.md
      storyboard.json
      retention-strategy.md
      thumbnail-brief.md
      render/
        final.mp4
        thumbnail.png

### REL Tagging for Each Stage
Each file should be tagged with:
- stage:research, stage:script, stage:storyboard, etc.
- video:{topic-slug} - links all files for one video
- status:draft | review | approved | final
- generated_by:agent:{agent-id} - which agent created it
- workflow:{instance-id} - which workflow run produced it

### Evolving Knowledge Files
Some files should persist across workflow runs and accumulate knowledge:
- retention-strategy.md - updated each video, learns what works
- competitor-analysis.md - updated with each research run
- audience-personas.md - refined over time

These should have:
- scope:project (not tied to one workflow run)
- memory_type:semantic (accumulated knowledge)
- Regular updates via write_file with ON DUPLICATE KEY UPDATE

---

## Part 4: Open Questions

1. File creation: Is the fallback code running? What does Vercel log show?
2. Worker setup: Is the desktop worker running? Can it handle agent execution?
3. Search API: Which search API should we integrate? Cost budget?
4. Project structure: Should we create the folder structure now or after file creation works?
5. REL scope: Should REL entities be created server-side (in agent-execute) or client-side (in workflows.js)?
6. Evolving knowledge: Where should retention-strategy.md live? Who updates it?
7. Trust gates: Should research outputs require human approval before script writing begins?

---

## Part 5: Next Steps (Prioritized)

1. Verify file creation - Check Vercel logs, add DB query to confirm files exist
2. Fix file creation if broken - Add verbose logging to fallback code path
3. Create project folder structure - Set up content assets/youtube videos/ template
4. Add web_search tool - Integrate search API for research agent
5. Implement REL tagging - Tag each workflow output with metadata
6. Worker integration - Route render steps to desktop worker
7. Evolving knowledge - Implement cross-workflow knowledge accumulation
