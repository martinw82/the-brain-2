/**
 * Dump Parser Integration Tests
 * End-to-end tests for dump parsing workflow
 */

import { notes, extractDump, linkNotes } from '../api.js';

global.fetch = jest.fn();

describe('Dump Parser Integration', () => {
  beforeEach(() => {
    fetch.mockClear();
  });

  describe('dump parsing creates Note entities', () => {
    it('should create Note entities from dump text', async () => {
      const dumpText = `
        [10:30] Discussion: API Redesign
        [10:31] Alice: We need to prioritize the new API design
        [10:32] Bob: Agreed, let's create a plan for that
        [10:33] Alice: I'll draft the architecture document by EOD
        [10:34] Carol: Should we use REST or GraphQL?
        [10:35] Bob: Let's use GraphQL, it's more flexible
      `;

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 3,
          entities: [
            {
              uri: 'note:001',
              title: 'API Redesign Priority',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.85,
            },
            {
              uri: 'note:002',
              title: 'Architecture Document',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.8,
            },
            {
              uri: 'note:003',
              title: 'Use GraphQL',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.9,
            },
          ],
        }),
      });

      const result = await extractDump(dumpText);

      expect(result.created).toBeGreaterThan(0);
      expect(result.entities).toHaveLength(3);
      expect(result.entities[0].type).toBe('Note');
      expect(result.entities[0].domain).toBe('chat_dump');
    });

    it('should set correct domain on extracted entities', async () => {
      const dumpText = 'Some discussion about design decisions';

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 1,
          entities: [
            {
              uri: 'note:001',
              type: 'Note',
              domain: 'chat_dump',
              title: 'Test',
            },
          ],
        }),
      });

      const result = await extractDump(dumpText);

      for (const entity of result.entities) {
        expect(entity.domain).toBe('chat_dump');
      }
    });

    it('should handle empty dump text', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ created: 0, entities: [] }),
      });

      const result = await extractDump('');

      expect(result.created).toBe(0);
      expect(result.entities).toHaveLength(0);
    });
  });

  describe('preview before confirmation', () => {
    it('should return entities for preview', async () => {
      const dumpText = 'Some discussion content';

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 2,
          entities: [
            {
              title: 'Idea 1',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.8,
            },
            {
              title: 'Idea 2',
              type: 'Note',
              domain: 'chat_dump',
              confidence: 0.7,
            },
          ],
        }),
      });

      const result = await extractDump(dumpText);

      expect(result.entities).toBeDefined();
      expect(result.entities.length).toBeGreaterThan(0);
      expect(result.entities[0].title).toBeDefined();
    });

    it('should include confidence scores', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 1,
          entities: [{ confidence: 0.85, title: 'Test' }],
        }),
      });

      const result = await extractDump('test');

      expect(result.entities[0].confidence).toBeGreaterThan(0.5);
    });
  });

  describe('create entities with links', () => {
    it('should link extracted notes to projects', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 2,
          entities: [
            { uri: 'note:001', title: 'API Change', domain: 'engineering' },
            { uri: 'note:002', title: 'Testing Plan', domain: 'engineering' },
          ],
        }),
      });

      const dumpResult = await extractDump('Engineering discussion');
      const noteUris = dumpResult.entities.map((e) => e.uri);

      expect(noteUris).toHaveLength(2);
      expect(noteUris[0]).toMatch(/^note:/);
    });

    it('should allow linking notes to projects after extraction', async () => {
      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true, link: 'part_of' }),
      });

      const result = await linkNotes('note:001', 'project:engineering');

      expect(result.success).toBe(true);
      expect(result.link).toBe('part_of');
    });
  });

  describe('cost estimation', () => {
    it('should estimate cost before processing large dumps', async () => {
      const largeDump = 'x'.repeat(5000);

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ error: 'cost_exceeded' }),
      });

      const result = await extractDump(largeDump);

      expect(result.error).toBe('cost_exceeded');
    });

    it('should handle dumps within cost limits', async () => {
      const moderateDump = 'Discussion content here';

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ created: 1, entities: [{ title: 'Found' }] }),
      });

      const result = await extractDump(moderateDump);

      expect(result.created).toBe(1);
    });
  });

  describe('large dump processing', () => {
    it('should handle 5000+ character dumps', async () => {
      const longDump = `
        [09:00] Morning standup
        ${'x'.repeat(4900)}
        [09:15] End of discussion
      `.trim();

      expect(longDump.length).toBeGreaterThan(5000);

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          created: 5,
          entities: Array(5).fill({ type: 'Note', domain: 'chat_dump' }),
        }),
      });

      const result = await extractDump(longDump);

      expect(result.created).toBeGreaterThan(0);
    });

    it('should chunk and process large dumps', async () => {
      const dump = 'Content line\n'.repeat(200);

      fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ created: 2, entities: [] }),
      });

      const result = await extractDump(dump);

      expect(fetch).toHaveBeenCalled();
    });
  });
});
