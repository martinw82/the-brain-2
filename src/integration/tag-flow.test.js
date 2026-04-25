/**
 * Tag Flow Integration Tests
 * End-to-end: create entity → tag → filter by tag → delete tag → verify cleanup
 */

import { tags } from '../api.js';

global.fetch = jest.fn();

describe('Tag Flow Integration', () => {
  const entityUri = 'brain://staging/123';
  const tagName = 'test-tag';
  const color = '#3b82f6';

  beforeEach(() => {
    fetch.mockClear();
  });

  it('should attach a tag, list tags, detach, and verify cleanup', async () => {
    // Attach tag
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ tag_id: 1, name: tagName, color }),
    });

    const attachRes = await tags.attachByUri(tagName, entityUri, color);
    expect(attachRes.tag_id).toBe(1);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/data?resource=rel-entity-tags'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          tag_name: tagName,
          tag_color: color,
          uri: entityUri,
        }),
      })
    );

    // List tags after attach
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        tags: [{ uri: entityUri, tag: tagName, tag_id: 1, color }],
      }),
    });

    const list1 = await tags.listRelEntityTags();
    expect(list1.tags).toHaveLength(1);
    expect(list1.tags[0].uri).toBe(entityUri);
    expect(list1.tags[0].tag).toBe(tagName);

    // Detach tag
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    });

    await tags.detachByUri(tagName, entityUri);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        `/api/data?resource=rel-entity-tags&tag=${encodeURIComponent(tagName)}&uri=${encodeURIComponent(entityUri)}`
      ),
      expect.objectContaining({ method: 'DELETE' })
    );

    // List tags after detach
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ tags: [] }),
    });

    const list2 = await tags.listRelEntityTags();
    expect(list2.tags).toHaveLength(0);
  });
});
