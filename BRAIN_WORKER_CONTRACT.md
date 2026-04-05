# BRAIN_WORKER_CONTRACT.md
**Version:** 1.3 — April 2026 (Locked)  
**Status:** Canonical. Changes require explicit architectural review and version bump.
**Change Note:** Added Worker Types section (1.3) clarifying Dumb vs Smart workers — both use same Contract.

The Brain is the sovereign architectural layer. It owns workflow definitions, relational links, adaptive modes, Trust Ladder, Cost Guard, and all permanent state. Workers are executors that obey the Contract — whether they use external AI (dumb) or have built-in AI/tools (smart).

---

## 0. Worker Types (Added v1.3)

The Contract supports two worker implementations. Both use the **same API**, **same registration**, and **same Execution/Result packages**.

### Type A: "Dumb" Worker (External AI)
- Standalone Node.js/Python process
- No built-in AI or tools
- Receives jobs from Brain
- Calls external AI API (Kilo, OpenAI, etc.) for execution
- Reports results back

**Use when:** You have a bare machine with no AI assistant running

**Example:** `docs/openclaw-worker.js` — polls Brain, executes via Kilo API

### Type B: "Smart" Worker (Built-in AI)
- OpenClaw, ClaudeCode, or other AI with tool access
- Has native tools (file write, web search, exec, etc.)
- Polls Brain directly
- Executes using its OWN tools (no external AI API needed)
- Reports results back

**Use when:** You have OpenClaw/ClaudeCode running on the machine

**Example:** OpenClaw AI polls `GET /api/worker?action=poll` and executes directly

### Key Point
The **Brain doesn't know or care** which type you use. It:
1. Checks capability match (does worker advertise `content.storyboard`?)
2. Sends Execution Package via poll response
3. Receives Result Package via callback

The worker implementation handles execution differently, but the Contract remains identical.

---

## 1. Execution Package (Brain → Worker)

The Brain sends a self-contained package per step or task. Workers must not assume context beyond what is in the package.

**Package contains:**
- Task ID and workflow step reference
- SOP (standard operating procedure for this step)
- Hydrated context (relevant entities, relational constraints, prior step outputs)
- Success criteria (what "done" looks like)
- Gate list (which conditions require the worker to pause and report back)
- Cost ceiling in GBP (worker must abort if exceeded)
- Model hint (suggested provider/model — worker may substitute if unavailable)

**Example:**
```
Task: Research competitors for Project X.
Must link to existing Market Analysis entity (ID: rel-442).
Max cost: £0.05.
Pause and report back if pricing data is found — do not continue past this point.
Model hint: claude-sonnet or equivalent.
```

---

## 2. Result Package (Worker → Brain)

All worker responses follow this structure. The Brain will not accept freeform responses.

```json
{
  "task_id": "...",
  "status": "success | partial | failed | gate_request",
  "usage": {
    "tokens": 1450,
    "cost_gbp": 0.02,
    "model_used": "claude-sonnet-4"
  },
  "completed_steps": 2,
  "next_action": "continue | pause_for_gate | abort",
  "manifest": {
    "created_files": ["brain://project/X/file/research.md"],
    "proposed_entities": [
      {
        "temp_id": "local-001",
        "type": "summary",
        "name": "Competitor Analysis Q2",
        "content_hash": "abc123..."
      }
    ]
  },
  "insights": "One sentence max. Observation only — no decisions or recommendations."
}
```

**Note on proposed entities:** Workers propose entities with temporary IDs. The Brain reviews, realises them as permanent entities in the REL graph, and returns the canonical IDs. Workers never create permanent entities directly.

---

## 3. Two-Way Sync Protocol

For complex workflows where intermediate reporting is needed:

1. Worker executes sub-steps → sends partial Result Package with `status: partial`
2. Brain receives, records intermediate state in REL graph, applies mode logic
3. Brain returns next instruction or gate decision
4. Worker continues or pauses based on Brain's response

**When to use two-way sync:**
- Worker generates significant assets during execution (images, files, research outputs)
- A sub-step produces a choice or finding that affects subsequent steps
- Cost ceiling is approaching mid-task

**When to batch (send everything at end):**
- Task is short and self-contained (≤3 steps, no branching decisions)
- No intermediate choices are required
- Cost is clearly within ceiling throughout

---

## 4. Strict Boundaries

### Worker MAY:
- Run local tool-calling loops of **maximum 3 steps** for self-contained sub-tasks
- Use any available CLI-accessible LLM provider for execution
- Generate and store temporary/local files during a task
- Send partial Result Packages at meaningful milestones

### Worker MUST NOT:
- Create or modify permanent entities in the REL graph
- Mark any file or entity as canonical
- Change workflow structure or step order
- Continue past a declared gate without Brain authorisation
- Exceed the cost ceiling declared in the Execution Package
- Make decisions that affect other projects or workflows

### Always forbidden:
- Worker changing its own capabilities or registration without Brain initiation
- Worker-to-worker communication without Brain as intermediary
- Worker persisting state between tasks (workers are stateless per task)

---

## 5. Trust Gates on Long Worker Tasks

For tasks with multiple steps where a gate condition is met mid-task:

1. Worker sends a `gate_request` Result Package immediately
2. Brain evaluates gate (Trust Ladder logic, risk category, mode)
3. Brain notifies user via **Brain UI (primary)** + worker-side notification (e.g. OpenClaw IM) if connected
4. Brain sends continue or abort instruction back to Worker
5. Worker resumes or terminates cleanly

The worker never decides on a gate. It only pauses and waits.

---

## 6. AI Provider Flexibility

Workers handle all LLM tool-calling via CLI — this is intentional. The Brain passes a model hint but does not enforce a specific provider. Workers select the best available provider that meets the task requirements and cost ceiling.

This means:
- The Brain never breaks if a specific provider goes down
- New providers can be added to the worker without Brain changes
- Tool-calling complexity (which varies significantly between providers) is isolated to the worker layer
- The Brain only cares about the Result Package — not which model produced it

---

## Enforcement

Every ticket and PR must open with:
```
Compliant with BRAIN_WORKER_CONTRACT v1.2: [yes / no + one sentence]
```

Violations are drift and must be rolled back immediately.
