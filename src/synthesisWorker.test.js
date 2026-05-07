/**
 * Unit tests for synthesisWorker.js core helpers
 * S2-01 — Synthesis Worker v3
 */

import {
  generateL1FromChunkSummaries,
  generateL2Insights,
  mergeCrossChunkDuplicates,
} from './synthesisWorker.js';
import DeduplicationEngine from './deduplicationEngine.js';
import ContradictionResolver from './contradictionResolver.js';

describe('Synthesis Worker Core', () => {
  describe('generateL1FromChunkSummaries', () => {
    it('should join first 3 summaries with pipe', () => {
      const summaries = ['First.', 'Second.', 'Third.', 'Fourth.'];
      const result = generateL1FromChunkSummaries(summaries);
      expect(result).toBe('First. | Second. | Third.');
    });

    it('should handle fewer than 3 summaries', () => {
      const result = generateL1FromChunkSummaries(['Only one']);
      expect(result).toBe('Only one');
    });

    it('should handle empty array', () => {
      const result = generateL1FromChunkSummaries([]);
      expect(result).toBe('');
    });
  });

  describe('generateL2Insights', () => {
    it('should join first 3 insights with pipe', () => {
      const insights = ['Insight A', 'Insight B', 'Insight C'];
      const contradictions = [];
      const result = generateL2Insights(insights, contradictions);
      expect(result).toBe('Insight A | Insight B | Insight C');
    });

    it('should append contradiction count when present', () => {
      const insights = ['Insight A'];
      const contradictions = [{}, {}, {}]; // 3 contradictions
      const result = generateL2Insights(insights, contradictions);
      expect(result).toContain('(3 contradictions flagged)');
    });

    it('should truncate to 500 chars', () => {
      const long = 'A'.repeat(600);
      const result = generateL2Insights([long], []);
      expect(result.length).toBeLessThanOrEqual(500);
    });
  });

  describe('mergeCrossChunkDuplicates', () => {
    it('should merge entities with same title (case-insensitive)', () => {
      const entities = [
        { title: 'Task A', confidence: 0.7, content: 'short', metadata: {} },
        {
          title: 'task a',
          confidence: 0.9,
          content: 'longer content here',
          metadata: {},
        },
      ];
      const result = mergeCrossChunkDuplicates(entities);
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('task a');
      expect(result[0].confidence).toBe(0.9);
      expect(result[0].content).toBe('longer content here');
      expect(result[0].metadata.duplicate_count).toBe(1);
    });

    it('should keep separate entities with different titles', () => {
      const entities = [
        { title: 'Task A', confidence: 0.8, content: 'AAA', metadata: {} },
        { title: 'Task B', confidence: 0.8, content: 'BBB', metadata: {} },
      ];
      const result = mergeCrossChunkDuplicates(entities);
      expect(result).toHaveLength(2);
    });
  });

  describe('DeduplicationEngine', () => {
    const engine = new DeduplicationEngine();

    describe('normalizeTitle', () => {
      it('should lowercase and strip punctuation', () => {
        const t1 = engine.normalizeTitle('Hello, World!');
        const t2 = engine.normalizeTitle('hello world');
        expect(t1).toBe(t2);
      });
    });

    describe('createTfidfVector', () => {
      it('should create term frequency vector', () => {
        const vec = engine.createTfidfVector('hello world hello');
        expect(vec.vector.hello).toBe(2);
        expect(vec.vector.world).toBe(1);
        expect(vec.norm).toBeGreaterThan(0);
      });
    });

    describe('cosineSimilarity', () => {
      it('should return 1 for identical vectors', () => {
        const v = engine.createTfidfVector('a b c');
        const sim = engine.cosineSimilarity(v, v);
        expect(sim).toBeCloseTo(1, 10);
      });

      it('should return 0 for disjoint vectors', () => {
        const v1 = engine.createTfidfVector('a b c');
        const v2 = engine.createTfidfVector('x y z');
        const sim = engine.cosineSimilarity(v1, v2);
        expect(sim).toBe(0);
      });
    });
  });

  describe('ContradictionResolver', () => {
    const resolver = new ContradictionResolver();

    describe('checkPair', () => {
      it('should detect direct negation (use vs dont use)', () => {
        const a = {
          title: 'Use Redis',
          content: 'We should use Redis for cache.',
        };
        const b = {
          title: 'Avoid Redis',
          content: "Don't use Redis, it's slow.",
        };
        const result = resolver.checkPair(a, b);
        expect(result).not.toBeNull();
        expect(result.type).toBe('direct');
        expect(result.severity).toBe('high');
      });

      it('should detect priority conflict', () => {
        const a = {
          title: 'Fix bug',
          content: 'P0: critical bug',
          metadata: { priority: 'P0' },
        };
        const b = {
          title: 'Refactor',
          content: 'P2: nice to have',
          metadata: { priority: 'P2' },
        };
        const result = resolver.checkPair(a, b);
        expect(result).not.toBeNull();
        expect(result.type).toBe('partial');
        expect(result.severity).toBe('medium');
      });

      it('should detect temporal mismatch (Q1 vs Q2)', () => {
        const a = { title: 'Q1 goal', content: 'Launch in q1' };
        const b = { title: 'Q2 goal', content: 'Launch in q2' };
        const result = resolver.checkPair(a, b);
        expect(result).not.toBeNull();
        expect(result.type).toBe('temporal');
      });

      it('should detect assumption vs fact', () => {
        const a = { title: 'Maybe', content: 'We might launch next week' };
        const b = {
          title: 'Confirmed',
          content: 'Launch date confirmed: May 1',
        };
        const result = resolver.checkPair(a, b);
        expect(result).not.toBeNull();
        expect(result.type).toBe('assumption');
      });

      it('should return null for non-contradictory pair', () => {
        const a = { title: 'Task A', content: 'Do something' };
        const b = { title: 'Task B', content: 'Do something else' };
        const result = resolver.checkPair(a, b);
        expect(result).toBeNull();
      });
    });
  });
});
