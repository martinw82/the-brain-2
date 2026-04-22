/**
 * Notes Handler Tests
 * Tests for Note CRUD and extraction functionality
 */

import { notes, extractDump, linkNotes } from '../api.js';

// Mock fetch globally
global.fetch = jest.fn();

describe('Notes API', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('notes.list', () => {
    it('should list notes with filters', async () => {
      const mockNotes = [
        {
          uri: 'note:123',
          type: 'Note',
          domain: 'chat_dump',
          l1_summary: 'Test note',
        },
      ];

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ entities: mockNotes }),
      });

      const result = await notes.list({ domain: 'chat_dump' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes'),
        expect.objectContaining({ method: 'GET' })
      );
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].domain).toBe('chat_dump');
    });

    it('should filter notes by type', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ entities: [] }),
      });

      await notes.list({ type: 'Note' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('type=Note'),
        expect.any(Object)
      );
    });
  });

  describe('notes.create', () => {
    it('should create a note entity', async () => {
      const newNote = {
        type: 'Note',
        domain: 'chat_dump',
        l1_summary: 'New idea from dump',
        l2_insight: 'This is interesting',
        metadata: { source_type: 'chat_dump', confidence: 0.8 },
      };

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, uri: 'note:new-123' }),
      });

      const result = await notes.create(newNote);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(newNote),
        })
      );
      expect(result.success).toBe(true);
    });

    it('should include domain in created note', async () => {
      const noteData = {
        type: 'Note',
        domain: 'idea',
        l1_summary: 'Test idea',
      };

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, uri: 'note:456' }),
      });

      await notes.create(noteData);

      const call = fetch.mock.calls[0];
      const body = JSON.parse(call[1].body);
      expect(body.domain).toBe('idea');
    });
  });

  describe('notes.update', () => {
    it('should update note status', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const result = await notes.update('note:123', { status: 'approved' });

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes'),
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ status: 'approved' }),
        })
      );
      expect(result.success).toBe(true);
    });

    it('should update note domain', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      await notes.update('note:123', { domain: 'idea' });

      const body = JSON.parse(fetch.mock.calls[0][1].body);
      expect(body.domain).toBe('idea');
    });
  });

  describe('notes.delete', () => {
    it('should soft-delete a note', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

      const result = await notes.delete('note:123');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes'),
        expect.objectContaining({ method: 'DELETE' })
      );
      expect(result.success).toBe(true);
    });
  });
});

describe('Notes Link API', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('notes.linkProject', () => {
    it('should link note to project', async () => {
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
      expect(result.link).toBe('part_of');
    });
  });

  describe('notes.suggestProjects', () => {
    it('should return project suggestions for a note', async () => {
      const mockSuggestions = [
        { uri: 'project:1', name: 'Project 1', score: 0.8 },
        { uri: 'project:2', name: 'Project 2', score: 0.6 },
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
      expect(result.suggestions[0].score).toBeGreaterThan(0.5);
    });

    it('should return suggestions sorted by score', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          suggestions: [
            { uri: 'p:1', score: 0.9 },
            { uri: 'p:2', score: 0.7 },
            { uri: 'p:3', score: 0.5 },
            { uri: 'p:4', score: 0.3 },
          ],
        }),
      });

      const result = await notes.suggestProjects('note:123');

      expect(result.suggestions.length).toBeGreaterThan(0);
      expect(result.suggestions[0].score).toBeGreaterThanOrEqual(
        result.suggestions[result.suggestions.length - 1].score
      );
    });
  });

  describe('notes.autoLink', () => {
    it('should trigger auto-linking for a note', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ links_created: 2, suggestions: [] }),
      });

      const result = await notes.autoLink('note:123');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-auto-link'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('note_uri'),
        })
      );
      expect(result.links_created).toBe(2);
    });

    it('should return suggestions for weak matches', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          links_created: 1,
          suggestions: [
            { uri: 'note:456', type: 'Note', name: 'Related note', score: 0.4 },
          ],
        }),
      });

      const result = await notes.autoLink('note:123');

      expect(result.suggestions).toHaveLength(1);
      expect(result.suggestions[0].score).toBeLessThanOrEqual(0.5);
    });
  });

  describe('notes.getLinkSuggestions', () => {
    it('should fetch weak suggestions for a note', async () => {
      const mockSuggestions = [
        { uri: 'project:1', type: 'Project', name: 'Project 1', score: 0.4 },
        { uri: 'note:2', type: 'Note', name: 'Related Note', score: 0.3 },
      ];

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ suggestions: mockSuggestions }),
      });

      const result = await notes.getLinkSuggestions('note:123');

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-suggest-links'),
        expect.any(Object)
      );
      expect(result.suggestions).toHaveLength(2);
      // All suggestions should have score <= 0.5
      result.suggestions.forEach((s) => {
        expect(s.score).toBeLessThanOrEqual(0.5);
      });
    });

    it('should require note_uri parameter', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'note_uri required' }),
      });

      await expect(notes.getLinkSuggestions('')).rejects.toThrow();
    });
  });

  describe('notes.approveLink', () => {
    it('should create approved link', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'part_of' }),
      });

      const result = await notes.approveLink(
        'note:123',
        'project:456',
        'part_of'
      );

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-link-approve'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('note_uri'),
        })
      );
      expect(result.success).toBe(true);
    });

    it('should require all parameters', async () => {
      fetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: 'target_uri required' }),
      });

      await expect(
        notes.approveLink('note:123', '', 'part_of')
      ).rejects.toThrow();
    });
  });
});

describe('Extract Dump', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('extractDump', () => {
    it('should extract entities from dump text', async () => {
      const dumpText = `
        [10:30] Alice: Hey team, I think we should prioritize the API redesign
        [10:31] Bob: Good idea! Let's create a plan for that
        [10:32] Alice: I'll draft the architecture doc by EOD
      `;

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 3,
          entities: [
            {
              title: 'API Redesign Priority',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.8,
            },
            {
              title: 'Create Architecture Plan',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.7,
            },
            {
              title: 'Draft Architecture Doc',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.9,
            },
          ],
        }),
      });

      const result = await extractDump(dumpText);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('resource=notes-extract'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ text: dumpText }),
        })
      );
      expect(result.created).toBeGreaterThan(0);
      expect(result.entities).toHaveLength(3);
      expect(result.entities[0].type).toBe('Note');
      expect(result.entities[0].domain).toBe('chat_dump');
    });

    it('should handle large dumps by chunking', async () => {
      const largeDump = 'x'.repeat(5000);

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ created: 5, entities: [] }),
      });

      await extractDump(largeDump);

      expect(fetch).toHaveBeenCalled();
      const body = JSON.parse(fetch.mock.calls[0][1].body);
      expect(body.text.length).toBeGreaterThan(0);
    });

    it('should return error for cost exceeded', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ error: 'cost_exceeded' }),
      });

      const result = await extractDump('x'.repeat(100000));

      expect(result.error).toBe('cost_exceeded');
    });
  });
});
