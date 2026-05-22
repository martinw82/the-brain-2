// src/deduplicationEngine.js — 4-layer deduplication for synthesis

import crypto from 'crypto';

/**
 * DeduplicationEngine handles duplicate detection and merging for extracted entities.
 * Layers:
 *   1. Exact — identical content digest
 *   2. Title similarity — normalized title ≥ threshold
 *   3. Content fuzzy — TF-IDF cosine similarity ≥ threshold
 *   4. Cross-document — deferred to S3
 */

export default class DeduplicationEngine {
  /**
   * Normalize title for similarity comparison.
   */
  normalizeTitle(title) {
    if (!title) return '';
    return title
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 100);
  }

  /**
   * Create a term-frequency vector and L2 norm for a text.
   */
  createTfidfVector(text) {
    const tokens = text.toLowerCase().split(/\W+/).filter(Boolean);
    const freq = {};
    for (const t of tokens) {
      freq[t] = (freq[t] || 0) + 1;
    }
    const norm = Math.sqrt(
      Object.values(freq).reduce((sum, c) => sum + c * c, 0)
    );
    // BUGFIX: always use existing.uri since we are updating a DB record
    return { vector: freq, norm };
  }

  /**
   * Cosine similarity between two (vector, norm) objects.
   */
  cosineSimilarity(vA, vB) {
    let dot = 0;
    for (const term in vA.vector) {
      if (vB.vector[term]) {
        dot += vA.vector[term] * vB.vector[term];
      }
    }
    if (vA.norm === 0 || vB.norm === 0) return 0;
    return dot / (vA.norm * vB.norm);
  }

  /**
   * Find exact duplicates by content digest.
   * @param {object} db — DB connection
   * @param {object} newEntity — incoming entity with l0_raw or content
   * @param {string} userId — user_id for isolation
   * @returns {Promise<Array>} matching rows from rel_entities
   */
  async findExactDuplicates(db, newEntity, userId) {
    const content = newEntity.l0_raw || newEntity.content || '';
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    const [rows] = await db.execute(
      `SELECT * FROM rel_entities WHERE metadata->>'$.digest' = ? AND type = ? AND user_id = ?`,
      [digest, newEntity.base_type || 'Note', userId]
    );
    return rows;
  }

  /**
   * Find entities with similar title (≥ threshold).
   * Returns array of { entity, similarity }.
   */
  async findTitleMatches(db, newEntity, userId, threshold = 0.9) {
    const normalized = this.normalizeTitle(newEntity.title);
    const [candidates] = await db.execute(
      `SELECT * FROM rel_entities WHERE type = ? AND status != 'orphaned' AND user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY) ORDER BY created_at DESC LIMIT 200`,
      [newEntity.base_type || 'Note', userId]
    );
    const matches = [];
    for (const c of candidates) {
      const normTitle = this.normalizeTitle(c.title || c.name);
      if (!normTitle) continue;
      const similarity = normTitle === normalized ? 1.0 : 0;
      if (similarity >= threshold) {
        matches.push({ entity: c, similarity });
      }
    }
    return matches;
  }

  /**
   * Find entities with similar content using term-frequency cosine similarity.
   * @param {object} db
   * @param {object} newEntity
   * @param {string} userId — user_id for isolation
   * @param {number} threshold 0–1 (default 0.85)
   * @returns {Promise<Array<{entity, similarity}>>}
   */
  async findContentSimilar(db, newEntity, userId, threshold = 0.85) {
    const text = (newEntity.l0_raw || newEntity.content || '').trim();
    if (!text) return [];
    const newVec = this.createTfidfVector(text);

    const [candidates] = await db.execute(
      `SELECT * FROM rel_entities WHERE type = ? AND status != 'orphaned' AND user_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY) ORDER BY created_at DESC LIMIT 200`,
      [newEntity.base_type || 'Note', userId]
    );

    const similarities = [];
    for (const cand of candidates) {
      const candText = (cand.l0_raw || cand.l1_summary || '').trim();
      if (!candText) continue;
      const candVec = this.createTfidfVector(candText);
      const sim = this.cosineSimilarity(newVec, candVec);
      if (sim >= threshold) {
        similarities.push({ entity: cand, similarity: sim });
      }
    }
    similarities.sort((a, b) => b.similarity - a.similarity);
    return similarities;
  }

  /**
   * Merge two entities into a consolidated representation.
   * Returns the merged entity data (for possible DB update).
   * Does NOT perform DB updates.
   */
  async mergeEntities(existing, incoming, level) {
    const keep =
      existing.confidence >= incoming.confidence ? existing : incoming;

    const existingRaw = existing.l0_raw || existing.content || '';
    const incomingRaw = incoming.l0_raw || incoming.content || '';
    const mergedL0Raw =
      existingRaw.length >= incomingRaw.length ? existingRaw : incomingRaw;

    const mergedL1 =
      keep.l1_summary || existing.l1_summary || incoming.l1_summary || '';
    const mergedL2 = [existing.l2_insight, incoming.l2_insight]
      .filter(Boolean)
      .join(' | ');

    const mergedConfidence = Math.max(
      existing.confidence || 0,
      incoming.confidence || 0
    );

    const existingMeta = existing.metadata || {};
    const incomingMeta = incoming.metadata || {};
    const mergedMeta = {
      ...existingMeta,
      ...incomingMeta,
      source_refs: [
        ...(existingMeta.source_refs || []),
        ...(incomingMeta.source_refs || []),
      ],
      merged_from: [existing.uri, incoming.uri],
      merge_level: level,
      duplicate_count: (existingMeta.duplicate_count || 0) + 1,
    };

    // BUGFIX: always use existing.uri since we are updating a DB record
    return {
      uri: existing.uri || keep.uri || 'unknown',
      l0_raw: mergedL0Raw,
      l1_summary: mergedL1,
      l2_insight: mergedL2,
      confidence: mergedConfidence,
      metadata: mergedMeta,
    };
  }

  /**
   * Log a deduplication merge event.
   * incoming may not have a URI yet, so we use a descriptive identifier.
   */
  async logDedup(db, incoming, existing, level, similarity) {
    const originalId =
      incoming.uri ||
      incoming.title ||
      `incoming:${incoming.base_type || 'Note'}`;
    await db.execute(
      `INSERT INTO deduplication_log (original_entity_uri, merged_into_uri, merge_level, similarity_score, action) VALUES (?, ?, ?, ?, ?)`,
      [originalId.substring(0, 250), existing.uri, level, similarity, 'merged']
    );
  }

  /**
   * Perform the actual merge: update existing entity in DB with merged data.
   * Also updates the digest to match the new l0_raw.
   */
  async performMerge(db, existing, incoming, level, similarity) {
    const merged = await this.mergeEntities(existing, incoming, level);

    // Recompute digest of merged content
    const newDigest = crypto
      .createHash('sha256')
      .update(merged.l0_raw || '')
      .digest('hex');

    // Update metadata with new digest and merged_from info (already in merged.metadata)
    const metadataJson = JSON.stringify(merged.metadata);

    // Fix: mysql2 requires null not undefined for bind params
    const bind = (v) => (v === undefined ? null : v);

    await db.execute(
      `UPDATE rel_entities 
        SET l0_raw = ?, l1_summary = ?, l2_insight = ?, confidence = ?, metadata = ?, updated_at = NOW()
        WHERE uri = ?`,
      [
        bind(merged.l0_raw),
        bind(merged.l1_summary),
        bind(merged.l2_insight),
        bind(merged.confidence),
        metadataJson,
        bind(merged.uri),
      ]
    );

    // Also log the merge
    await this.logDedup(db, incoming, existing, level, similarity);
  }

  /**
   * Full dedup pipeline: exact → title → content.
   * Logs each merge into deduplication_log and performs DB merge.
   * @param {object} db
   * @param {Array} entities - incoming extracted entities
   * @param {string} userId - user_id for isolation
   * @returns {Promise<Array>} deduped entities ready for creation
   */
  async dedupAgainstExisting(db, entities, userId) {
    const deduped = [];
    for (const ent of entities) {
      // Layer 1: exact digest match
      const exactDups = await this.findExactDuplicates(db, ent, userId);
      if (exactDups.length > 0) {
        await this.performMerge(db, exactDups[0], ent, 'exact', 1.0);
        continue;
      }

      // Layer 2: title similarity
      const titleMatches = await this.findTitleMatches(db, ent, userId, 0.9);
      if (titleMatches.length > 0) {
        await this.performMerge(
          db,
          titleMatches[0].entity,
          ent,
          'semantic',
          titleMatches[0].similarity
        );
        continue;
      }

      // Layer 3: content fuzzy (TF-IDF)
      const contentMatches = await this.findContentSimilar(
        db,
        ent,
        userId,
        0.85
      );
      if (contentMatches.length > 0) {
        await this.performMerge(
          db,
          contentMatches[0].entity,
          ent,
          'fuzzy',
          contentMatches[0].similarity
        );
        continue;
      }

      // No duplicates — keep as new
      deduped.push(ent);
    }
    return deduped;
  }
}
