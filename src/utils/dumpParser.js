// Dump Parser Utilities
// Functions for chunking text, estimating cost, and deduplicating entities

export function chunkText(text, size = 1000, overlap = 200) {
  if (!text || text.length === 0) return [];

  const chunks = [];
  let i = 0;

  while (i < text.length) {
    chunks.push(text.slice(i, i + size));
    i += size - overlap;
  }

  return chunks;
}

export function estimateLLMCost(text, prompt) {
  if (!text || text.length === 0) return 0;

  // Rough estimation: ~4 chars per token for typical LLM
  const tokens = Math.ceil(text.length / 4);

  // Cost per 1K tokens varies by model (simplified)
  const COST_PER_1K_TOKENS = 0.0001;

  return (tokens / 1000) * COST_PER_1K_TOKENS;
}

export function deduplicateBySimilarity(entities) {
  if (!entities || entities.length === 0) return [];

  const unique = [];
  const seen = new Set();

  for (const entity of entities) {
    // Create a key based on title or summary
    const key = (entity.title || entity.l1_summary || '').toLowerCase().trim();

    if (!seen.has(key) && key.length > 0) {
      seen.add(key);
      unique.push(entity);
    }
  }

  return unique;
}

export function calculateTextSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;

  const words1 = new Set(text1.split(/\s+/).filter((w) => w.length > 3));
  const words2 = new Set(text2.split(/\s+/).filter((w) => w.length > 3));

  const intersection = [...words1].filter((w) => words2.has(w));
  const union = new Set([...words1, ...words2]);

  return union.size > 0 ? intersection.length / union.size : 0;
}

export function extractKeywords(text) {
  if (!text) return [];

  const commonWords = new Set([
    'the',
    'and',
    'for',
    'are',
    'but',
    'not',
    'you',
    'all',
    'can',
    'had',
    'her',
    'was',
    'one',
    'our',
    'out',
    'day',
    'get',
    'has',
    'him',
    'his',
    'how',
    'its',
    'may',
    'new',
    'now',
    'old',
    'see',
    'two',
    'way',
    'who',
    'boy',
    'did',
    'own',
    'say',
    'she',
    'too',
    'use',
    'this',
    'that',
    'with',
  ]);

  const words = text
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3 && !commonWords.has(w));

  return [...new Set(words)];
}
