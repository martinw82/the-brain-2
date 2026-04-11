/**
 * Synthesis Worker - Generates L0/L1 summaries for pending entities
 * Phase 09-03
 *
 * Runs periodically to process items with status: pending_synthesis
 * Hybrid logic: simple = light extraction, complex = LLM
 */

import { createNode } from './entityGraph.js';

// Configuration
const DEFAULT_INTERVAL_MINUTES =
  parseInt(process.env.SYNTHESIS_INTERVAL_MINUTES) || 15;
const DEFAULT_BATCH_SIZE = parseInt(process.env.SYNTHESIS_BATCH_SIZE) || 10;

/**
 * Determine if content needs full LLM synthesis or simple extraction
 * @param {string} text - Content to analyze
 * @returns {object} - { needsLLM: boolean, confidence: string, reason: string }
 */
export function analyzeContentComplexity(text) {
  const length = text.trim().length;

  // Simple heuristics
  if (length < 100) {
    return { needsLLM: false, confidence: 'high', reason: 'short_content' };
  }

  // Check for clear patterns
  const lower = text.toLowerCase();
  if (
    lower.includes('meeting') ||
    lower.includes('notes:') ||
    lower.includes('action:')
  ) {
    return {
      needsLLM: false,
      confidence: 'high',
      reason: 'structured_content',
    };
  }

  if (length > 2000) {
    return { needsLLM: true, confidence: 'low', reason: 'long_content' };
  }

  if (
    lower.includes('error') ||
    lower.includes('failed') ||
    lower.includes('exception')
  ) {
    return { needsLLM: true, confidence: 'medium', reason: 'log_analysis' };
  }

  return { needsLLM: true, confidence: 'medium', reason: 'unclear_structure' };
}

/**
 * Light extraction - no LLM, pattern-based
 */
function lightExtract(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const lower = text.toLowerCase();

  // Extract key info
  const extracted = {
    type: 'Note',
    tags: [],
    entities: [],
  };

  // Detect type
  if (lower.includes('meeting') || lower.includes('discussed')) {
    extracted.type = 'Conversation';
    extracted.tags.push('meeting');
  } else if (lower.includes('decision') || lower.includes('decided')) {
    extracted.type = 'Decision';
    extracted.tags.push('decision');
  } else if (lower.includes('error') || lower.includes('failed')) {
    extracted.type = 'Outcome';
    extracted.tags.push('error');
  } else if (lower.includes('rule') || lower.includes('guideline')) {
    extracted.type = 'Guideline';
  }

  // Extract entities (simple name detection)
  const namePattern = /([A-Z][a-z]+ [A-Z][a-z]+)/g;
  const names = text.match(namePattern);
  if (names) {
    extracted.entities = [...new Set(names)].slice(0, 5);
  }

  // l0_summary = first 200 chars
  extracted.l0_summary = text.substring(0, 200);

  // l1 = first line if clear
  if (lines.length > 0 && lines[0].length < 100) {
    extracted.l1_operational = lines[0];
  } else {
    extracted.l1_operational = `${extracted.type} - ${lines.length} items`;
  }

  return extracted;
}

/**
 * Run synthesis on a batch of pending entities
 * @param {object} db - Database connection
 * @param {object} options - { batchSize, dryRun }
 * @returns {Promise<object>} - { processed: [], errors: [] }
 */
export async function runSynthesisWorker(db, options = {}) {
  const batchSize = options.batchSize || DEFAULT_BATCH_SIZE;
  const dryRun = options.dryRun === true;

  // Fetch pending items
  const limitVal = Math.max(1, Math.min(100, batchSize || 50));
  const [rows] = await db.execute(
    `SELECT * FROM rel_entities 
     WHERE status = 'pending_synthesis' 
     ORDER BY created_at ASC 
     LIMIT ${limitVal}`
  );

  const results = { processed: [], errors: [], skipped: 0 };

  for (const entity of rows) {
    try {
      const text = entity.l0_summary || entity.metadata || '';
      const { needsLLM, confidence } = analyzeContentComplexity(text);

      // Skip if already has L1 summary (fully synthesized)
      if (entity.l1_operational && entity.l1_operational.length > 10) {
        results.skipped++;
        continue;
      }

      // Use stored text or full metadata for synthesis
      const synthesisText = entity.l2_full || entity.l0_summary || text;
      let summary, l1, source;

if (needsLLM) {
        // Use the established /api/agents endpoint which handles provider cascade
        let llmResult = null;
        let providerUsed = null;
        
        const synthesizePrompt = `You are a synthesis engine. Extract summaries from this note. 
Respond ONLY with valid JSON like: {"l0":"summary","l1":"action","l2":"analysis"}

Note content:
${synthesisText.substring(0, 3000)}`;

        try {
          // Use the site's base URL
          const baseUrl = process.env.VERCEL_URL 
            ? `https://${process.env.VERCEL_URL}` 
            : 'http://localhost:3000';

          // Call the established /api/agents endpoint
          const response = await fetch(`${baseUrl}/api/agents`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'execute',
              prompt: synthesizePrompt,
              mode: 'fast',
            }),
          });

          if (response.ok) {
            const data = await response.json();
            llmResult = data.content || data.response || '';
            providerUsed = data.provider || 'kilo/free';
            console.log('[Synthesis] LLM success, provider:', providerUsed);
          } else {
            console.log('[Synthesis] /api/agents failed:', response.status);
          }
        } catch (e) {
          console.log('[Synthesis] /api/agents error:', e.message);
        }

        if (llmResult) {
          try {
            const parsed = JSON.parse(llmResult);
            summary = parsed.l0 || synthesisText.substring(0, 200);
            l1 = parsed.l1 || synthesisText.substring(0, 100);
          } catch {
            summary = llmResult.substring(0, 200);
            l1 = synthesisText.substring(0, 100);
          }
          source = `llm_synthesis:${providerUsed}`;
        } else {
          const extracted = lightExtract(synthesisText);
          summary = extracted.l0_summary;
          l1 = extracted.l1_operational;
          source = 'llm_fallback';
        }
      }
            } catch (e) {
              console.log(`[Synthesis] ${p.key} failed: ${e.message}`);
            }
          }
        } catch (e) {
          console.warn('[Synthesis] LLM error:', e.message);
        }

        if (llmResult) {
          try {
            const parsed = JSON.parse(llmResult);
            summary = parsed.l0 || synthesisText.substring(0, 200);
            l1 = parsed.l1 || synthesisText.substring(0, 100);
          } catch {
            summary = llmResult.substring(0, 200);
            l1 = synthesisText.substring(0, 100);
          }
          source = `llm_synthesis:${providerUsed}`;
        } else {
          const extracted = lightExtract(synthesisText);
          summary = extracted.l0_summary;
          l1 = extracted.l1_operational;
          source = 'llm_fallback';
        }
      } else {
        const extracted = lightExtract(synthesisText);
        summary = extracted.l0_summary;
        l1 = extracted.l1_operational;
        source = 'light_extraction';
      }

      if (!dryRun) {
        await db.execute(
          `UPDATE rel_entities 
           SET l0_summary = ?, l1_operational = ?, status_detail = ?, updated_at = NOW()
           WHERE uri = ?`,
          [summary, l1, source, entity.uri]
        );
      }

      results.processed.push({
        uri: entity.uri,
        confidence,
        source,
        needsLLM,
      });
    } catch (e) {
      results.errors.push({ uri: entity.uri, error: e.message });
    }
  }

  return results;
}

/**
 * Get pending count
 */
export async function getPendingCount(db) {
  const [rows] = await db.execute(
    `SELECT COUNT(*) as count FROM rel_entities WHERE status = 'pending_synthesis'`
  );
  return rows[0].count;
}

/**
 * Bulk approve trusted sources
 * @param {object} db - Database connection
 * @param {string} trustSource - 'manual' | 'smart-dump' | 'api'
 * @returns {Promise<object>}
 */
export async function bulkApproveTrusted(db, trustSource = 'manual') {
  // Note: This would filter by source stored in metadata
  // For now, approve all pending from manual entries
  const metadataFilter = `%${trustSource}%`;

  const [result] = await db.execute(
    `UPDATE rel_entities 
     SET status = 'complete', status_detail = 'auto_approved', updated_at = NOW()
     WHERE status = 'pending_synthesis' 
     AND metadata LIKE ?`,
    [metadataFilter]
  );

  return { affected: result.affectedRows };
}

/**
 * Dismiss low-importance items
 */
export async function dismissLowImportance(db) {
  const [result] = await db.execute(
    `UPDATE rel_entities 
     SET status = 'orphaned', status_detail = 'dismissed', updated_at = NOW()
     WHERE status = 'pending_synthesis' 
     AND (l0_summary IS NULL OR LENGTH(l0_summary) < 20)`
  );

  return { affected: result.affectedRows };
}
