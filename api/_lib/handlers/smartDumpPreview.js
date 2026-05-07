// Handler for smart-dump-preview — estimates extraction without persisting

import crypto from 'crypto';
import { chunkText } from '../../../src/lib/chunking.js';
import DeduplicationEngine from '../../../src/deduplicationEngine.js';
import ContradictionResolver from '../../../src/contradictionResolver.js';

 export default async function handleSmartDumpPreview(req, res, { db, ok, err }) {
   if (req.method !== 'POST') return err(res, 'POST required', 405);

   const { content, project_uri } = req.body || {};
   console.log('[Preview] full req.body:', JSON.stringify(req.body), '| content type:', typeof content, '| content value:', JSON.stringify(content).substring(0, 200));
   if (!content) return err(res, 'content required');
   if (typeof content !== 'string') return err(res, `content must be string, got ${typeof content}`, 400);

   try {
     // 1. Chunk
     const chunks = content.length > 2000 ? chunkText(content) : [{
       text: content,
       line_start: 0,
       line_end: content.split('\n').length - 1,
       char_start: 0,
       char_end: content.length,
       digest: 'preview-digest',
     }];

     // 2. Estimate cost & time (rough)
     const charCount = content.length;
     const estimatedChunks = chunks.length;
     const estimatedCost = (charCount / 1000) * 0.002; // $0.002 per 1k chars (very rough)
     const estimatedTimeSeconds = Math.max(3, chunks.length * 2);

     // 3. Run fast entity extraction on first chunk only (no LLM calls in preview — use heuristics)
     // For now, just estimate: assume 1-3 entities per chunk
     const estimatedEntities = [
       { type: 'Task', count: Math.ceil(chunks.length * 0.5), confidence: 0.85 },
       { type: 'Note', count: Math.ceil(chunks.length * 1.2), confidence: 0.8 },
       { type: 'Goal', count: Math.ceil(chunks.length * 0.3), confidence: 0.75 },
       { type: 'Metric', count: Math.ceil(chunks.length * 0.2), confidence: 0.7 },
     ];

     // 4. Check for duplicates (cheap exact + title similarity against REL)
     const dedupEngine = new DeduplicationEngine();
     const dupWarnings = [];

     // Exact duplicate: compute digest of entire content and check
     const contentDigest = crypto.createHash('sha256').update(content).digest('hex');
     const exactDupMatches = await dedupEngine.findExactDuplicates(db, {
       l0_raw: content,
       base_type: 'Note', // treat as Note for dedup; chat->Note
     });
     for (const row of exactDupMatches) {
       dupWarnings.push({
         uri: row.uri,
         title: row.title || row.name,
         similarity: 1.0,
         type: 'exact',
       });
     }

     // Title similarity: derive a candidate title from first line
     const firstLine = content.split('\n')[0] || '';
     const candidateTitle = firstLine.trim().substring(0, 200);
     if (candidateTitle.length > 5) {
       const titleMatches = await dedupEngine.findTitleMatches(
         db,
         { title: candidateTitle },
         0.9
       );
       for (const m of titleMatches) {
         // Avoid duplicates already captured as exact
         if (!dupWarnings.some(w => w.uri === m.entity.uri)) {
           dupWarnings.push({
             uri: m.entity.uri,
             title: m.entity.title || m.entity.name,
             similarity: m.similarity,
             type: 'title',
           });
         }
       }
     }

     // 5. No contradiction check in preview (too expensive)

     return ok(res, {
       estimated_chunks: estimatedChunks,
       estimated_cost: estimatedCost,
       estimated_time_seconds: estimatedTimeSeconds,
       entities: estimatedEntities,
       duplicate_warnings: dupWarnings,
       contradictions: 0, // not checked
     });
   } catch (e) {
     console.error('Preview error:', e);
     return err(res, 'Preview failed: ' + e.message, 500);
   }
}