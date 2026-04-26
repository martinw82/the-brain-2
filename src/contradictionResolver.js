// src/contradictionResolver.js — Detect and handle contradictions

export default class ContradictionResolver {
  /**
   * Detect contradictions within a batch of entities and against recent existing entities.
   * @param {object} db
   * @param {Array} entities — extracted entities from same Chat
   * @param {object} sourceChat — the source Chat entity (for project context)
   * @returns {Promise<Array>} contradiction records
   */
  async detectContradictions(db, entities, sourceChat) {
    const contradictions = [];

    // 1. Within-batch pairwise check
    for (let i = 0; i < entities.length; i++) {
      for (let j = i + 1; j < entities.length; j++) {
        const contra = this.checkPair(entities[i], entities[j]);
        if (contra) {
          contradictions.push({
            ...contra,
            source_chat_uri: sourceChat.uri,
            entity_a_uri: entities[i].uri || null, // may not have URI yet if not created
            entity_b_uri: entities[j].uri || null,
            resolution_status: 'pending',
          });
        }
      }
    }

    // 2. Against recent existing entities in same project (if project_uri known)
    const projectUri = sourceChat?.metadata?.project_uri;
    if (projectUri) {
      const [recent] = await db.execute(
        `SELECT * FROM rel_entities WHERE metadata->>'$.project_uri' = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
        [projectUri]
      );
      for (const ent of entities) {
        for (const existing of recent) {
          const contra = this.checkPair(ent, existing);
          if (contra) {
            contradictions.push({
              ...contra,
              source_chat_uri: sourceChat.uri,
              entity_a_uri: ent.uri || null,
              entity_b_uri: existing.uri,
              resolution_status: 'pending',
            });
          }
        }
      }
    }

    return contradictions;
  }

  /**
   * Check two entities for contradictory patterns.
   * @param {object} a
   * @param {object} b
   * @returns {object|null} contradiction descriptor or null
   */
  checkPair(a, b) {
    const contentA = (a.content || '').toLowerCase();
    const contentB = (b.content || '').toLowerCase();

    // Direct negation: keyword opposites
    const oppositePairs = [
      ['use ', "don't use", 'avoid'],
      ['implement', 'remove', 'delete'],
      ['enable', 'disable'],
      ['increase', 'decrease'],
      ['before', 'after'],
      ['high priority', 'low priority'],
    ];

    for (const [pos, neg1, neg2] of oppositePairs) {
      const aHasPos = contentA.includes(pos);
      const bHasNeg =
        contentB.includes(neg1) || (neg2 && contentB.includes(neg2));
      if (aHasPos && bHasNeg) {
        return {
          entity_a: a.uri || a.title,
          entity_b: b.uri || b.title,
          type: 'direct',
          severity: 'high',
          description: `"${a.title}" contradicts "${b.title}"`,
          confidence: 0.95,
        };
      }
      // Also check reverse
      const bHasPos = contentB.includes(pos);
      const aHasNeg =
        contentA.includes(neg1) || (neg2 && contentA.includes(neg2));
      if (bHasPos && aHasNeg) {
        return {
          entity_a: a.uri || a.title,
          entity_b: b.uri || b.title,
          type: 'direct',
          severity: 'high',
          description: `"${a.title}" contradicts "${b.title}"`,
          confidence: 0.95,
        };
      }
    }

    // Priority conflict
    const priA = a.metadata?.priority;
    const priB = b.metadata?.priority;
    if (priA && priB && priA !== priB) {
      return {
        entity_a: a.uri || a.title,
        entity_b: b.uri || b.title,
        type: 'partial',
        severity: 'medium',
        description: `Priority conflict: ${priA} vs ${priB}`,
        confidence: 0.85,
      };
    }

    // Temporal mismatch (e.g., Q1 vs Q2, different years/months)
    // Content is already lowercased; patterns use lowercase
    const datePatterns = [
      /\bq[1-4]\b/,
      /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/,
      /\b20\d{2}\b/,
    ];
    const aDates = datePatterns.flatMap((p) => contentA.match(p) || []);
    const bDates = datePatterns.flatMap((p) => contentB.match(p) || []);
    if (
      aDates.length &&
      bDates.length &&
      aDates.every((d) => !bDates.includes(d))
    ) {
      return {
        entity_a: a.uri || a.title,
        entity_b: b.uri || b.title,
        type: 'temporal',
        severity: 'medium',
        description: `Time conflict: "${aDates[0]}" vs "${bDates[0]}"`,
        confidence: 0.8,
      };
    }

    // Assumption vs fact
    const assumptionKeywords = [
      'assume',
      'probably',
      'might',
      'could',
      "we'll see",
      'maybe',
    ];
    const factKeywords = [
      'confirmed',
      'verified',
      'decided',
      'agreed',
      'finalized',
    ];
    const aHasAssumption = assumptionKeywords.some((k) => contentA.includes(k));
    const bHasFact = factKeywords.some((k) => contentB.includes(k));
    if (aHasAssumption && bHasFact) {
      return {
        entity_a: a.uri || a.title,
        entity_b: b.uri || b.title,
        type: 'assumption',
        severity: 'medium',
        description: 'Assumption vs confirmed fact',
        confidence: 0.75,
      };
    }

    // No contradiction detected
    return null;
  }
}
