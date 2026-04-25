import { tags as tagsApi } from '../api.js';
import { C, S } from '../utils/constants.js';
import { TagPill } from '../components/UI/SmallComponents.jsx';
import { entityURI } from '../uri.js';

/**
 * Hook for tag operations: get, attach, detach, and QuickTagRow component.
 */
export default function useTagOps(deps) {
  const { relEntityTags, setRelEntityTags, userTags, setUserTags, showToast } =
    deps;

  const getEntityTags = (entityType, entityId) => {
    const entityUri = entityURI(entityType, entityId);
    return relEntityTags.filter((et) => et.uri === entityUri);
  };

  const attachTag = async (
    entityType,
    entityId,
    tagName,
    color = '#3b82f6',
    explicitUri // Optional: precomputed entity URI
  ) => {
    try {
      const entityUri = explicitUri || entityURI(entityType, entityId);

      const res = await tagsApi.attachByUri(tagName.trim(), entityUri, color);
      const tagId = res.tag_id || res.id;

      // Update local relEntityTags state
      const tagEntry = {
        uri: entityUri,
        tag: tagName.trim(),
        tag_id: tagId,
        color: res.color || color,
      };
      setRelEntityTags((prev) => [...prev, tagEntry]);

      // Update userTags cache if new
      setUserTags((prev) =>
        prev.find((t) => t.id === tagId || t.name === tagName)
          ? prev
          : [...prev, { id: tagId, name: tagName, color: res.color || color }]
      );
    } catch (e) {
      showToast('Failed to attach tag');
    }
  };

  const detachTag = async (entityType, entityId, tagName, explicitUri) => {
    try {
      const entityUri = explicitUri || entityURI(entityType, entityId);
      await tagsApi.detachByUri(tagName, entityUri);
      setRelEntityTags((prev) =>
        prev.filter((et) => !(et.uri === entityUri && et.tag === tagName))
      );
    } catch (e) {
      showToast('Failed to remove tag');
    }
  };

  return { getEntityTags, attachTag, detachTag };
}
