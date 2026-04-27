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
    it('should skip exact duplicates, merge them into existing, and log', async () => {
      const existing = {
        uri: 'n:1',
        l0_raw: 'dup',
        title: 'Existing',
        base_type: 'Note',
        metadata: {},
      };
      // Exact duplicate SELECT returns existing row
      mockDb.execute
        .mockResolvedValueOnce([[existing]]) // findExactDuplicates SELECT
        .mockResolvedValueOnce([]) // findTitleMatches SELECT
        .mockResolvedValueOnce([]); // findContentSimilar SELECT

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
      const engine = new DeduplicationEngine();
      const result = await engine.dedupAgainstExisting(mockDb, entities);

      // All incoming merged; none kept as new
      expect(result).toHaveLength(0);
      // Expect: 1) findExact SELECT, 2) performMerge UPDATE, 3) logDedup INSERT
      // plus the subsequent title and content SELECTs (which were also called)
      // Actually flow: exact found -> performMerge (which does UPDATE), then logDedup (INSERT), then continue; then title SELECT still occurs? In our code, after exact match we continue, skipping further checks. So after exact, we do NOT run title or content checks. So remaining mocks for title/content should not be called if exact path taken.
      // Our code: after exactDups.length>0 -> performMerge + continue; so no further layers. So only two DB calls total: exact SELECT + performMerge UPDATE + logDedup INSERT = 3? Actually performMerge itself does UPDATE; logDedup does INSERT. So total 3 execute calls (including initial exact select).
      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });

    it('should skip title matches and merge', async () => {
      const existing = {
        uri: 'n:2',
        l0_raw: 'existing content',
        title: 'Same title',
        base_type: 'Note',
        metadata: {},
      };
      // exact: no match -> empty
      // title: match
      mockDb.execute
        .mockResolvedValueOnce([]) // exact SELECT
        .mockResolvedValueOnce([
          // title matches
          [{ entity: existing, similarity: 0.95 }],
        ]) // titleMatches SELECT (returns array with match)
        .mockResolvedValueOnce([]); // content SELECT (won't be called after title match? Actually after title match we continue, so content SELECT not called. But our mock chain order: second call is title, third call would not occur. We have a third mock for content; it will remain uncalled. That's fine; it's there for safety.

      const engine = new DeduplicationEngine();
      const result = await engine.dedupAgainstExisting(mockDb, [
        {
          title: 'same title',
          l0_raw: 'new content',
          base_type: 'Note',
          metadata: {},
        },
      ]);

      expect(result).toHaveLength(0);
      // Calls: exact SELECT, title SELECT, performMerge UPDATE, logDedup INSERT = 4 calls
      expect(mockDb.execute).toHaveBeenCalledTimes(4);
    });

    it('should skip content fuzzy matches and merge', async () => {
      const existing = {
        uri: 'n:3',
        l0_raw: 'existing content here',
        title: 'Existing',
        base_type: 'Note',
        metadata: {},
      };
      mockDb.execute
        .mockResolvedValueOnce([]) // exact
        .mockResolvedValueOnce([]) // title
        .mockResolvedValueOnce([
          // content matches
          [{ entity: existing, similarity: 0.87 }],
        ]);

      const engine = new DeduplicationEngine();
      const result = await engine.dedupAgainstExisting(mockDb, [
        {
          title: 'New',
          l0_raw: 'new content here similar',
          base_type: 'Note',
          metadata: {},
        },
      ]);

      expect(result).toHaveLength(0);
      // Calls: exact SELECT, title SELECT, content SELECT, performMerge UPDATE, logDedup INSERT = 5
      expect(mockDb.execute).toHaveBeenCalledTimes(5);
    });

    it('should keep distinct entities as new', async () => {
      mockDb.execute
        .mockResolvedValueOnce([]) // exact
        .mockResolvedValueOnce([]) // title
        .mockResolvedValueOnce([]); // content

      const engine = new DeduplicationEngine();
      const entities = [
        {
          title: 'Unique',
          l0_raw: 'unique content',
          base_type: 'Note',
          metadata: {},
        },
      ];
      const result = await engine.dedupAgainstExisting(mockDb, entities);

      expect(result).toHaveLength(1);
      // Calls: 3 SELECTs
      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });
  });
});
