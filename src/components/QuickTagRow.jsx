import { useState, useEffect } from 'react';
import { C, S } from '../utils/constants.js';
import { TagPill } from './UI/SmallComponents.jsx';

function buildEntityUri(entityType, entityId) {
  if (entityType === 'idea') return `brain://idea/${entityId}`;
  if (entityType === 'project') return `brain://project/${entityId}`;
  if (entityType === 'staging') return `brain://staging/${entityId}`;
  if (entityType === 'area') return `brain://area/${entityId}`;
  if (entityType === 'goal') return `brain://goal/${entityId}`;
  if (entityType === 'task') return `task:${entityId}`;
  return `${entityType}:${entityId}`;
}

/**
 * QuickTagRow — inline tag input + suggestions
 *
 * Props:
 * - entityType: string
 * - entityId: string
 * - uri: optional precomputed entity URI (overrides type/id)
 * - userTags: array of {id, name, color}
 * - relEntityTags: array of {uri, tag, tag_id?, color}
 * - attachTag: (entityType, entityId, tagName, color, explicitUri) => void
 * - detachTag: (entityType, entityId, tagName, explicitUri) => void
 */
export default function QuickTagRow({
  entityType,
  entityId,
  uri: explicitUri,
  userTags = [],
  relEntityTags = [],
  attachTag,
  detachTag,
}) {
  const [inputVal, setInputVal] = useState('');
  const entityUri = explicitUri || buildEntityUri(entityType, entityId);
  const tags = relEntityTags.filter((et) => et.uri === entityUri);

  // Clear input when entity changes (navigation)
  useEffect(() => {
    setInputVal('');
  }, [entityId]);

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
            detachTag &&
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
          onChange={(e) => setInputVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && inputVal.trim() && attachTag) {
              attachTag(
                entityType,
                entityId,
                inputVal.trim(),
                '#3b82f6',
                explicitUri
              );
              setInputVal('');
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
                  if (attachTag) {
                    attachTag(
                      entityType,
                      entityId,
                      t.name,
                      t.color,
                      explicitUri
                    );
                    setInputVal('');
                  }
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
}
