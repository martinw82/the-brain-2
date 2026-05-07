/**
 * Unit tests for src/contradictionResolver.js
 * S2-01 — Contradiction detection
 */

import ContradictionResolver from './contradictionResolver.js';

describe('ContradictionResolver', () => {
  let resolver;

  beforeEach(() => {
    resolver = new ContradictionResolver();
  });

  describe('checkPair', () => {
    it('should detect direct contradiction: use vs dont use', () => {
      const a = { content: 'We should use Redis for caching.' };
      const b = { content: "Don't use Redis, it consumes too much memory." };
      const result = resolver.checkPair(a, b);
      expect(result).not.toBeNull();
      expect(result.type).toBe('direct');
      expect(result.severity).toBe('high');
      expect(result.confidence).toBe(0.95);
    });

    it('should detect direct contradiction: implement vs remove', () => {
      const a = { content: 'Implement the new auth flow.' };
      const b = { content: 'Remove legacy auth, keep only new.' };
      const result = resolver.checkPair(a, b);
      expect(result).not.toBeNull();
      expect(result.description).toMatch(/contradicts/);
    });

    it('should detect priority conflict', () => {
      const a = { metadata: { priority: 'P0' } };
      const b = { metadata: { priority: 'P2' } };
      const result = resolver.checkPair(a, b);
      expect(result).not.toBeNull();
      expect(result.type).toBe('partial');
      expect(result.severity).toBe('medium');
      expect(result.description).toContain('P0');
      expect(result.description).toContain('P2');
    });

    it('should detect temporal mismatch (quarters)', () => {
      const a = { title: 'Q1 goal', content: 'Launch in q1' };
      const b = { title: 'Q2 goal', content: 'Launch in q2' };
      const result = resolver.checkPair(a, b);
      expect(result).not.toBeNull();
      expect(result.type).toBe('temporal');
    });

    it('should detect assumption vs fact', () => {
      const a = { content: 'We might do this next month' };
      const b = { content: 'Confirmed: we are doing this May 1' };
      const result = resolver.checkPair(a, b);
      expect(result).not.toBeNull();
      expect(result.type).toBe('assumption');
    });

    it('should return null for non-contradictory', () => {
      const a = { content: 'Add user login' };
      const b = { content: 'Implement logout flow' };
      expect(resolver.checkPair(a, b)).toBeNull();
    });
  });
});
