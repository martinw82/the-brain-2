Phase 2: REL Hardening & Memory Architecture (Hardened Version)
Directive for Agent:

Tech Stack: TiDB (MySQL-compatible) + JSONB.

Architecture: Recursive CTEs for graph traversals; rel_entities is the Source of Truth.

Safety: Implement "Dry Run" modes for all LLM-heavy tasks.

UX: Keep the "Centaur" model (AI proposes, Human disposes) central to all UI.

Ticket 2.1: L0/L1/L2 Foundation & Fast Capture API
Task: Update rel_entities.metadata for l0_summary, l1_operational, and l2_full.

Extensibility: Document type enums (Asset, Guideline, Decision, Outcome, Note, Conversation) in REL_DICTIONARY.md. Use these as Zod validation defaults but allow for Tag-based sub-typing to keep the core schema minimal.

API: Create /api/rel/capture for quick text dumps; set status: pending_synthesis.

Mitigation: Ensure ensureEntity() handles metadata gracefully even if optional fields are missing.

Ticket 2.2: Dual-Mode Smart Dump (with Cost-Guard)
Processor Alpha (Structural): Map directory trees to part_of links with tag inheritance.

Processor Beta (Distiller): Sliding Window Synthesis for high-noise logs.

Mitigation (Dry Run): Implement a "Pre-flight Estimate" mode. The agent must calculate estimated tokens and cost based on file size/count and prompt length. User must confirm before the LLM "Distiller" actually fires.

Mitigation (Config): Make max_chunk_size and token_budget configurable via environment variables or a per-run UI toggle.

Ticket 2.3: Synthesis Worker & "Needs Your Brain" UI
Worker: Generates L0/L1 proposals for pending_synthesis items.

UI Dashboard: Simple list view of proposed entities.

Mitigation (Anti-Burnout): Add a "Bulk Approve Trusted" button (filters by high-trust sources) and a "Dismiss Low-Importance" action.

Mitigation (UX): Keep the review interface to 3 primary buttons per item: Approve, Edit, Discard. Show the "Source File" link for quick verification.

Ticket 2.4: Temporal Governance & Conflict Detection
Temporal: Add valid_from and valid_until to rel_entity_links.

Worker: Flag entities as status: stale based on age or low measured_by scores.

Conflict Detection: Flag contradictions (e.g., a new "Negative Outcome" vs. an "Active Guideline").

Mitigation (Explainability): In the Review UI, surface a brief "Flag Reason" (e.g., "This Outcome contradicts Guideline: Brand Voice v1"). Start with conservative, rule-based logic to avoid false positives.

Ticket 2.5: Optional Vector Depth (Background Only)
Task: Implement embedding generation for l0_summary only.

Mitigation (Default Off): Set ENABLE_VECTOR=false by default.

Mitigation (Resilience): Implement a fallback mechanism; if the embedding service is down, getContextForStep() must automatically revert to standard SQL/Keyword search without crashing the workflow.

Ticket 2.6: Verification & Seed Data Ingestion
Task: Ingest "Nearly Live" project files using the Structural Smart Dump.

Smoke Tests:

Traceability: Raw Source → L2 → L1 → L0.

Persistence: Verify manual edits to L1 summaries survive background worker sweeps.

Governance: Verify valid_until successfully hides an entity from query results.

Ticket 2.7: REL Explorer (Visualisation)
Task: Integrate react-force-graph for web-like exploration.

Mitigation (Performance): Set a default depth limit of 2–3 hops from the focal node.

Mitigation (Noise): Implement a toggle to "Hide Stale" or "Hide Low Importance" nodes to keep the view clean as data grows. Use WebGL renderer for smoothness.