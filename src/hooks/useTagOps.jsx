import { tags as tagsApi } from '../api.js';
import { C, S } from '../utils/constants.js';
import { TagPill } from '../components/UI/SmallComponents.jsx';

/**
 * Hook for tag operations: get, attach, detach, and QuickTagRow component.
 */
export default function useTagOps(deps) {
  const {
    relEntityTags,
    setRelEntityTags,
    userTags,
    setUserTags,
    tagInput,
    setTagInput,
    showToast,
  } = deps;

  const buildEntityUri = (entityType, entityId) => {
    if (entityType === 'idea') {
      return `brain://idea/${entityId}`;
    }
    if (entityType === 'project') {
      return `brain://project/${entityId}`;
    }
    if (entityType === 'staging') {
      return `brain://staging/${entityId}`;
    }
    if (entityType === 'area') {
      return `brain://area/${entityId}`;
    }
    if (entityType === 'goal') {
      return `brain://goal/${entityId}`;
    }
    // For task, keep colon format (legacy)
    if (entityType === 'task') {
      return `task:${entityId}`;
    }
    // Fallback: colon format
    return `${entityType}:${entityId}`;
  };

  const getEntityTags = (entityType, entityId) => {
    const entityUri = buildEntityUri(entityType, entityId);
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
      const entityUri = explicitUri || buildEntityUri(entityType, entityId);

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
      const entityUri = explicitUri || buildEntityUri(entityType, entityId);
      // tagName is the tag name (string). Use tagsApi.detachByUri(tagName, entityUri)
      await tagsApi.detachByUri(tagName, entityUri);
      setRelEntityTags((prev) =>
        prev.filter((et) => !(et.uri === entityUri && et.tag === tagName))
      );
    } catch (e) {
      showToast('Failed to remove tag');
    }
  };

  const QuickTagRow = ({ entityType, entityId, uri: explicitUri }) => {
    const entityUri = explicitUri || buildEntityUri(entityType, entityId);
    const key = `${entityType}:${entityId}`;
    const tags = getEntityTags(entityType, entityId); // uses buildEntityUri internally now
    const inputVal = tagInput[key] || '';
    const suggestions =
      inputVal.length >= 1
        ? userTags.filter(
            (t) =>
              t.name.toLowerCase().includes(inputVal.toLowerCase()) &&
              !tags.find((et) =>
                et.tag_id ? et.tag_id === t.id : et.tag === t.name
              )
          )
        : [];
    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 3,
          alignItems: 'center',
          marginTop: 4,
        }}
      >
        {tags.map((t) => (
          <TagPill
            key={t.tag_id || t.id}
            tag={{
              id: t.tag_id || t.id,
              name: t.tag || t.name,
              color: t.color,
            }}
            onRemove={() =>
              detachTag(entityType, entityId, t.tag || t.name, explicitUri)
            }
          />
        ))}
        <div style={{ position: 'relative', display: 'inline-flex' }}>
          <input
            style={{
              ...S.input,
              width: 90,
              padding: '1px 5px',
              fontSize: 9,
              height: 18,
            }}
            placeholder="+ tag"
            value={inputVal}
            onChange={(e) =>
              setTagInput((prev) => ({ ...prev, [key]: e.target.value }))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && inputVal.trim()) {
                attachTag(
                  entityType,
                  entityId,
                  inputVal.trim(),
                  undefined,
                  explicitUri
                );
                setTagInput((prev) => ({ ...prev, [key]: '' }));
                e.preventDefault();
              }
            }}
          />
          {suggestions.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 20,
                left: 0,
                zIndex: 50,
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 4,
                minWidth: 120,
              }}
            >
              {suggestions.slice(0, 5).map((t) => (
                <div
                  key={t.id}
                  style={{
                    padding: '3px 8px',
                    fontSize: 9,
                    cursor: 'pointer',
                    color: t.color,
                  }}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    attachTag(
                      entityType,
                      entityId,
                      t.name,
                      t.color,
                      explicitUri
                    );
                    setTagInput((prev) => ({ ...prev, [key]: '' }));
                  }}
                >
                  {t.name}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return { getEntityTags, attachTag, detachTag, QuickTagRow };
}
