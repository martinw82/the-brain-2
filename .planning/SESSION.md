## Session: 2026-04-25 — Phase U1-04 Debug Sprint (U1-04-23 shipped→processed)

**Alignment:** YES — U1-04 in progress. Completed U1-04-23: Weekly Review stat label renamed from "Shipped" to "Processed" for staging items. Next: U1-04-26 — Add file upload button to Hub Editor.

---

## What Was Done (U1-04-23)

- Changed WeeklyReviewPanel stat card label: "Shipped" → "Processed"
- Staging count continues to use `stats.staging_done` from backend (items with `status != 'in-review'` and `filed_at` within week)

**Verification:**
- Build: `npm run build` ✓

**Files Changed:**
- `src/components/WeeklyReviewPanel.jsx`

---

## Next Ticket

**U1-04-26** — Add file upload button to Hub Editor
