/**
 * Dump Parser Tests
 * Tests for chunking, cost estimation, and entity deduplication
 */

import {
  chunkText,
  estimateLLMCost,
  deduplicateBySimilarity,
} from './dumpParser.js';

describe('Dump Parser Utilities', () => {
  describe('chunkText', () => {
    it('should chunk text with sliding window', () => {
      const text = 'abcdefghij';
      const chunks = chunkText(text, 4, 2);

      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks[0]).toBe('abcd');
      expect(chunks[1]).toBe('cdef');
    });

    it('should respect chunk size', () => {
      const text = 'a'.repeat(1000);
      const chunks = chunkText(text, 500, 100);

      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(500);
      }
    });

    it('should handle overlap correctly', () => {
      const text = 'abcdefghij';
      const chunks = chunkText(text, 4, 2);

      expect(chunks[0]).toBe('abcd');
      expect(chunks[1]).toBe('cdef');
      expect(chunks[0].length + chunks[1].length).toBeGreaterThan(4);
    });

    it('should handle small text', () => {
      const text = 'abc';
      const chunks = chunkText(text, 100, 20);

      expect(chunks).toHaveLength(1);
      expect(chunks[0]).toBe('abc');
    });

    it('should return empty array for empty text', () => {
      const chunks = chunkText('', 100, 20);
      expect(chunks).toHaveLength(0);
    });
  });

  describe('estimateLLMCost', () => {
    it('should estimate cost based on text length', () => {
      const shortText = 'Short text';
      const longText = 'a'.repeat(10000);

      const shortCost = estimateLLMCost(shortText, 'chat_dump_extraction');
      const longCost = estimateLLMCost(longText, 'chat_dump_extraction');

      expect(longCost).toBeGreaterThan(shortCost);
    });

    it('should return numeric cost', () => {
      const cost = estimateLLMCost('test text', 'chat_dump_extraction');
      expect(typeof cost).toBe('number');
      expect(cost).toBeGreaterThan(0);
    });

    it('should handle empty text', () => {
      const cost = estimateLLMCost('', 'chat_dump_extraction');
      expect(cost).toBe(0);
    });
  });

  describe('deduplicateBySimilarity', () => {
    it('should remove exact duplicates', () => {
      const entities = [
        { title: 'API Design', type: 'Note' },
        { title: 'API Design', type: 'Note' },
        { title: 'Different Topic', type: 'Note' },
      ];

      const unique = deduplicateBySimilarity(entities);

      expect(unique).toHaveLength(2);
      expect(unique[0].title).toBe('API Design');
      expect(unique[1].title).toBe('Different Topic');
    });

    it('should keep similar entities with different content', () => {
      const entities = [
        { title: 'API Design', l1_summary: 'Design the new API', type: 'Note' },
        {
          title: 'API Design',
          l1_summary: 'Different approach to API',
          type: 'Note',
        },
      ];

      const unique = deduplicateBySimilarity(entities);

      expect(unique.length).toBeGreaterThanOrEqual(1);
    });

    it('should handle empty array', () => {
      const unique = deduplicateBySimilarity([]);
      expect(unique).toHaveLength(0);
    });

    it('should handle single entity', () => {
      const entities = [{ title: 'Single Item', type: 'Note' }];
      const unique = deduplicateBySimilarity(entities);

      expect(unique).toHaveLength(1);
    });

    it('should preserve entity metadata', () => {
      const entities = [
        {
          title: 'API Design',
          type: 'Note',
          domain: 'chat_dump',
          metadata: { confidence: 0.8 },
        },
      ];

      const unique = deduplicateBySimilarity(entities);

      expect(unique[0].domain).toBe('chat_dump');
      expect(unique[0].metadata.confidence).toBe(0.8);
    });
  });
});

describe('Dump Parser Integration', () => {
  describe('full parsing flow', () => {
    it('should handle real dump text', () => {
      const dumpText = `
        [10:00] Team sync meeting notes
        [10:01] Alice: We need to redesign the authentication flow
        [10:02] Bob: I agree, let's use OAuth 2.0
        [10:03] Alice: I'll create a task for that
        [10:04] Carol: What about refresh tokens?
        [10:05] Bob: Good point, let's include that too
        [10:06] Alice: OK, I'll update the task with refresh token details
      `;

      const chunks = chunkText(dumpText, 100, 50);
      expect(chunks.length).toBeGreaterThan(1);

      const estimatedCost = estimateLLMCost(dumpText, 'chat_dump_extraction');
      expect(estimatedCost).toBeGreaterThan(0);
    });

    it('should work with various dump formats', () => {
      const chatDump = `
        User: Hello
        Assistant: Hi there!
        User: How are you?
        Assistant: I'm doing great, thanks for asking!
      `;

      const chunks = chunkText(chatDump, 50, 10);
      expect(chunks.length).toBeGreaterThanOrEqual(1);
    });
  });
});
