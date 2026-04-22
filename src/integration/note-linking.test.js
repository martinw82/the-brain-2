/**
 * Note Linking Integration Tests
 * Tests for auto-linking, suggestion retrieval, and link approval
 */

import { notes } from '../api.js';

global.fetch = jest.fn();

describe('Note Linking Workflow', () => {
  beforeEach(() => {
    fetch.mockClear();
    localStorage.clear();
  });

  describe('Auto-linking', () => {
    it('should create strong matches and return weak suggestions', async () => {
      const mockNote = {
        uri: 'note:123',
        type: 'Note',
        domain: 'idea',
        l1_summary: 'Build a new feature',
        l2_insight: 'We need to implement task: implement-auth',
      };

      const mockProject = {
        uri: 'project:456',
        type: 'Project',
        domain: 'idea',
        name: 'Auth System',
      };

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          links_created: 1,
          suggestions: [
            {
              uri: 'note:789',
              type: 'Note',
              name: 'Related note',
              score: 0.4,
              relation_type: 'relates_to',
            },
          ],
        }),
      });

      const result = await notes.autoLink('note:123');

      expect(result.links_created).toBeGreaterThan(0);
      expect(result.suggestions).toHaveLength(1);
      expect(result.suggestions[0].score).toBeLessThanOrEqual(0.5);
    });

    it('should handle errors when note not found', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'Note not found' }),
      });

      await expect(notes.autoLink('note:nonexistent')).rejects.toThrow();
    });
  });

  describe('Link suggestions', () => {
    it('should fetch suggestions for a note', async () => {
      const mockSuggestions = [
        {
          uri: 'project:1',
          type: 'Project',
          name: 'API Redesign',
          score: 0.4,
          relation_type: 'part_of',
        },
        {
          uri: 'note:2',
          type: 'Note',
          name: 'Previous discussion',
          score: 0.3,
          relation_type: 'relates_to',
        },
      ];

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ suggestions: mockSuggestions }),
      });

      const result = await notes.getLinkSuggestions('note:123');

      expect(result.suggestions).toHaveLength(2);
      result.suggestions.forEach((s) => {
        expect(s.score).toBeLessThanOrEqual(0.5);
      });
    });

    it('should return empty suggestions when none found', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ suggestions: [] }),
      });

      const result = await notes.getLinkSuggestions('note:123');
      expect(result.suggestions).toHaveLength(0);
    });
  });

  describe('Link approval', () => {
    it('should create link when approving suggestion', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'relates_to' }),
      });

      const result = await notes.approveLink(
        'note:123',
        'note:456',
        'relates_to'
      );

      expect(result.success).toBe(true);
      expect(result.link).toBe('relates_to');
    });

    it('should handle duplicate approval gracefully', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'part_of' }),
      });

      const result = await notes.approveLink(
        'note:123',
        'project:456',
        'part_of'
      );
      expect(result.success).toBe(true);
    });

    it('should require all parameters', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: 'target_uri required' }),
      });

      await expect(
        notes.approveLink('note:123', '', 'part_of')
      ).rejects.toThrow();
    });
  });

  describe('Full workflow integration', () => {
    it('should complete auto-link → view suggestions → approve flow', async () => {
      // Step 1: Auto-link creates strong matches
      const autoLinkResponse = {
        links_created: 1,
        suggestions: [
          {
            uri: 'note:weak',
            type: 'Note',
            name: 'Weak match',
            score: 0.4,
            relation_type: 'relates_to',
          },
        ],
      };
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => autoLinkResponse,
      });

      const autoLinkResult = await notes.autoLink('note:123');
      expect(autoLinkResult.links_created).toBe(1);

      // Step 2: Fetch suggestions separately
      const suggestionsResponse = {
        suggestions: [
          {
            uri: 'project:1',
            type: 'Project',
            name: 'Project X',
            score: 0.4,
            relation_type: 'part_of',
          },
        ],
      };
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => suggestionsResponse,
      });

      const suggestions = await notes.getLinkSuggestions('note:123');
      expect(suggestions.suggestions).toHaveLength(1);

      // Step 3: Approve a suggestion
      const approveResponse = { success: true, link: 'part_of' };
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => approveResponse,
      });

      const approveResult = await notes.approveLink(
        'note:123',
        suggestions.suggestions[0].uri,
        suggestions.suggestions[0].relation_type
      );
      expect(approveResult.success).toBe(true);
    });
  });
});
