# SPRINT_3_STATE_SMART_DUMP.md
**Status:** ⏳ WAITING  
**Depends on:** Sprints 1 and 2 validated  

---

## Goal
Clean up TheBrain.jsx state management. Deliver Smart Dump feature end-to-end.

## Known Tickets (stub — detail written at sprint start)

- **M-01:** Audit TheBrain.jsx — line count, state clusters, prop drilling, top 5 tangled deps
- **M-02:** Extract state into dedicated hooks — incremental, one at a time, test suite green after each
- **M-03:** Basic session checkpointing — persist pipeline step + state to TiDB at each major gate
- **SD-01 through SD-06:** Full Smart Dump feature — staging schema, file ingestion worker, analysis agent, suggestion UI, post-dump summary, onboarding modal

Full Smart Dump ticket detail is in `/archive/SPINE_HARDENING_PLAN_2026_04.md` — pull it into this file at sprint start.

## Dependencies to Assess at Sprint Start
- How stable is the generic workflow engine after Sprint 2?
- What did REL graph audit reveal about complexity — does it affect Smart Dump design?
- Is the worker bridge reliable enough for bulk file ingestion?

---

*Detailed tickets will be written when Sprint 2 is declared complete. Do not expand this stub until then.*
