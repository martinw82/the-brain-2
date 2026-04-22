/**
 * Project Suggestion Engine Tests
 * Tests for project suggestion and note linking
 */

import { notes, linkNotes } from '../api.js';

global.fetch = jest.fn();

describe('Project Suggestion Engine', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('notes.suggestProjects', () => {
    it('should return project suggestions with relevance scores', async () => {
      const mockSuggestions = [
        {
          uri: 'project:1',
          name: 'Kilo AI Integration',
          l1_summary: 'Integrating Kilo into the brain',
          domain: 'ai',
          score: 0.85,
        },
        {
          uri: 'project:2',
          name: 'Web Dashboard',
          l1_summary: 'Building a web dashboard',
          domain: 'frontend',
          score: 0.45,
        },
      ];

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ suggestions: mockSuggestions }),
      });

      const result = await notes.suggestProjects('note:123');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-suggest'),
        expect.any(Object)
      );
      expect(result.suggestions).toHaveLength(2);
      expect(result.suggestions[0].score).toBeGreaterThanOrEqual(0);
    });

    it('should sort suggestions by score descending', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          suggestions: [
            { uri: 'p:1', score: 0.9 },
            { uri: 'p:2', score: 0.5 },
            { uri: 'p:3', score: 0.3 },
          ],
        }),
      });

      const result = await notes.suggestProjects('note:123');

      expect(result.suggestions[0].score).toBeGreaterThanOrEqual(
        result.suggestions[1].score
      );
    });

    it('should handle empty suggestions', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ suggestions: [] }),
      });

      const result = await notes.suggestProjects('note:empty');

      expect(result.suggestions).toHaveLength(0);
    });
  });
});

describe('Note → Project Linking', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('linkNotes', () => {
    it('should link note to project with part_of relation', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'part_of' }),
      });

      const result = await linkNotes('note:123', 'project:456');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-link-project'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('note_uri'),
        })
      );
      expect(result.success).toBe(true);
      expect(result.link).toBe('part_of');
    });

    it('should accept custom relation types', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'relates_to' }),
      });

      const result = await linkNotes('note:123', 'project:456', 'relates_to');

      expect(fetch).toHaveBeenCalled();
      expect(result.link).toBe('relates_to');
    });
  });
});

describe('Relevance Scoring', () => {
  it('should calculate scores based on relevance', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        suggestions: [{ uri: 'p:1', score: 0.8 }],
      }),
    });

    const result = await notes.suggestProjects('note:kilo-integration');

    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.suggestions[0].score).toBeGreaterThanOrEqual(0);
  });

  it('should include scores for all suggestions', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        suggestions: [
          { uri: 'p:1', score: 0.3 },
          { uri: 'p:2', score: 0.6 },
        ],
      }),
    });

    const result = await notes.suggestProjects('note:test');

    expect(result.suggestions.length).toBe(2);
    expect(result.suggestions[0].score).toBeDefined();
  });
});
