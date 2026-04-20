/**
 * Vector Search with Fallback
 * Phase 09-05
 *
 * Optional embedding generation for l1_summary
 * Hybrid query: vector → SQL fallback
 * ENABLE_VECTOR=false by default
 */

import { queryGraph } from './entityGraph.js';

// Configuration
const ENABLE_VECTOR = process.env.ENABLE_VECTOR === 'true';
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';

/**
 * Generate embedding for text
 * Calls external embedding service
 * @returns {Promise<number[]>} - embedding vector
 */
export async function generateEmbedding(text) {
  if (!ENABLE_VECTOR) {
    throw new Error('Vector embeddings disabled (ENABLE_VECTOR=false)');
  }

  // In production, call embedding service (OpenAI, Cohere, etc.)
  // Placeholder - would use actual API
  const placeholder = Array(1536)
    .fill(0)
    .map(() => Math.random() * 2 - 1);
  return placeholder;
}

/**
 * Store embedding for entity
 */
export async function storeEmbedding(db, uri, text) {
  if (!ENABLE_VECTOR) {
    return { stored: false, reason: 'disabled' };
  }

  try {
    const embedding = await generateEmbedding(text);
    const tokens = Math.ceil(text.length / 4);

    await db.execute(
      `INSERT INTO rel_entity_embeddings (uri, embedding, model, tokens)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE embedding = ?, model = ?, tokens = ?`,
      [
        uri,
        JSON.stringify(embedding),
        EMBEDDING_MODEL,
        tokens,
        embedding,
        EMBEDDING_MODEL,
        tokens,
      ]
    );

    return { stored: true, model: EMBEDDING_MODEL };
  } catch (e) {
    console.error('Embedding generation failed:', e.message);
    return { stored: false, error: e.message };
  }
}

/**
 * Semantic search (placeholder - would use vector DB in production)
 */
export async function semanticSearch(db, query, options = {}) {
  if (!ENABLE_VECTOR) {
    return { method: 'disabled', results: [] };
  }

  try {
    // Would generate query embedding and search vector store
    // Placeholder returns empty
    return { method: 'semantic', results: [] };
  } catch (e) {
    // Fallback on error
    return { method: 'error', results: [], fallback: true };
  }
}

/**
 * Hybrid search: vector first, fallback to SQL
 */
export async function hybridSearch(db, query, options = {}) {
  const limit = options.limit || 50;
  const useVector = ENABLE_VECTOR;

  // Try vector search first
  if (useVector) {
    try {
      const vectorResults = await semanticSearch(db, query, options);
      if (vectorResults.results.length > 0) {
        return { method: 'vector', results: vectorResults.results };
      }
    } catch (e) {
      console.warn('Vector search failed, falling back to SQL:', e.message);
    }
  }

  // Fallback: SQL/keyword search on l1_summary
  const searchTerm = `%${query}%`;
  const [rows] = await db.execute(
    const limitVal = Math.max(1, Math.min(100, limit || 50));
  const [rows] = await db.execute(
    `SELECT re.*, 'sql' as method 
     FROM rel_entities re
     WHERE re.l1_summary LIKE ?
     AND re.status != 'orphaned'
     ORDER BY re.created_at DESC
     LIMIT ${limitVal}`,
    [searchTerm]
  );

  return { method: 'sql_fallback', results: rows };
}

/**
 * Get embeddings status for entity
 */
export async function getEmbeddingStatus(db, uri) {
  const [rows] = await db.execute(
    `SELECT * FROM rel_entity_embeddings WHERE uri = ?`,
    [uri]
  );

  if (rows.length === 0) {
    return { exists: false };
  }

  return {
    exists: true,
    model: rows[0].model,
    created_at: rows[0].created_at,
  };
}

/**
 * Check if vector search is enabled
 */
export function isVectorEnabled() {
  return ENABLE_VECTOR;
}
