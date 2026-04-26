/**
 * Unit tests for src/deduplicationEngine.js
 * S2-01 — 4-layer deduplication
 */

import DeduplicationEngine from './deduplicationEngine.js';

// Mock database
const mockDb = {
  execute: jest.fn(),
};

describe('DeduplicationEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new DeduplicationEngine();
    mockDb.execute.mockClear();
  });

  describe('normalizeTitle', () => {
    it('should lowercase and remove punctuation', () => {
      const result = engine.normalizeTitle('Hello, World!');
      expect(result).toBe('hello world');
    });

    it('should collapse whitespace', () => {
      const result = engine.normalizeTitle('  many   spaces  ');
      expect(result).toBe('many spaces');
    });
  });

  describe('createTfidfVector', () => {
    it('should count term frequencies', () => {
      const vec = engine.createTfidfVector('hello world hello');
      expect(vec.vector.hello).toBe(2);
      expect(vec.vector.world).toBe(1);
    });

    it('should compute L2 norm', () => {
      const vec = engine.createTfidfVector('a a b');
      // freq: a=2, b=1 -> sqrt(4+1) = sqrt(5) ~ 2.236
      expect(vec.norm).toBeCloseTo(Math.sqrt(5), 5);
    });
  });

  describe('cosineSimilarity', () => {
    it('should return 1 for identical vectors', () => {
      const v = engine.createTfidfVector('a b c');
      expect(engine.cosineSimilarity(v, v)).toBeCloseTo(1, 10);
    });

    it('should return 0 for disjoint vectors', () => {
      const v1 = engine.createTfidfVector('a b c');
      const v2 = engine.createTfidfVector('x y z');
      expect(engine.cosineSimilarity(v1, v2)).toBe(0);
    });

    it('should return correct similarity for overlapping vectors', () => {
      // 'a a b' vs 'a b b'
      const v1 = engine.createTfidfVector('a a b');
      const v2 = engine.createTfidfVector('a b b');
      // v1: a=2, b=1 -> norm sqrt(5)
      // v2: a=1, b=2 -> norm sqrt(5)
      // dot = 2*1 + 1*2 = 4
      // sim = 4/5 = 0.8
      expect(engine.cosineSimilarity(v1, v2)).toBeCloseTo(0.8, 5);
    });
  });

  describe('findExactDuplicates', () => {
    it('should find by digest match', async () => {
      const existing = {
        uri: 'note:123',
        l0_raw: 'same content',
        base_type: 'Note',
      };
      mockDb.execute.mockResolvedValueOnce([[existing]]);

      const result = await engine.findExactDuplicates(mockDb, {
        l0_raw: 'same content',
        base_type: 'Note',
      });
      expect(result).toHaveLength(1);
    });
  });

  describe('dedupAgainstExisting', () => {
    it('should skip exact duplicates and log them', async () => {
      mockDb.execute
        .mockResolvedValueOnce([
          [
            {
              uri: 'n:1',
              l0_raw: 'dup',
              base_type: 'Note',
              title: '',
              metadata: {},
            },
          ],
        ]) // exact
        .mockResolvedValueOnce([]) // title
        .mockResolvedValueOnce([]); // content

      const entities = [
        {
          title: 'New',
          l0_raw: 'dup',
          base_type: 'Note',
          confidence: 0.8,
          content: 'dup',
          metadata: {},
        },
      ];
      const result = await engine.dedupAgainstExisting(mockDb, entities);

      expect(result).toHaveLength(0); // all merged/dropped
      expect(mockDb.execute).toHaveBeenCalledTimes(2); // exact + log
    });
  });
});
