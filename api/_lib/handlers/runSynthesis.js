// Handler for synthesis endpoint — triggers the synthesis worker

import { runSynthesisWorker } from '../../../src/synthesisWorker.js';

export default async function handleRunSynthesis(req, res, { db, ok, err }) {
  // Only GET supported (trigger worker)
  if (req.method !== 'GET') return err(res, 'GET only', 405);

  const { run, uri } = req.query;
  if (run !== 'true') return err(res, 'Missing run=true parameter', 400);

  try {
    // Run worker: if uri provided, processes only that Chat; else processes all pending_synthesis Chats
    const result = await runSynthesisWorker(db, { uri: uri || undefined });
    return ok(res, { 
      success: true, 
      processed: result.processed.length,
      errors: result.errors.length,
      skipped: result.skipped,
      duplicates_found: result.duplicates_found,
      contradictions_detected: result.contradictions_detected,
      auto_approved: result.auto_approved,
      review_required: result.review_required,
    });
  } catch (e) {
    console.error('[Synthesis] Worker failed:', e);
    return err(res, 'Synthesis worker error: ' + e.message, 500);
  }
}