import React, { useState } from 'react';
import PropTypes from 'prop-types';
import PropTypes from 'prop-types';
import { S, C } from '../../utils/constants.js';

/**
 * EntityApprovalCard — card for reviewing and approving an entity.
 * Props:
 *   entity: object — the rel_entity (Task, Note, Goal, Metric) with fields: uri, name, type, confidence, l2_insight, metadata, etc.
 *   isSelected: boolean — whether this entity is selected for bulk actions
 *   onToggleSelect: (uri: string) => void — called to toggle selection
 *   onApprove: (uri: string, edits: object) => void — function to approve entity
 *   onDismiss: (uri: string) => void — function to dismiss entity
 *   onEdit: (entity: object) => void — called when user wants to edit (we'll implement inline editing)
 *   onResolveContradictions: (entity: object) => void — called to open contradiction resolution modal
 */
export default function EntityApprovalCard({
  entity,
  isSelected,
  onToggleSelect,
  onApprove,
  onDismiss,
  onEdit,
  onResolveContradictions,
}) {
  const {
    uri,
    name,
    type,
    confidence,
    l2_insight,
    metadata = {},
    has_contradiction,
    contradiction_count,
  } = entity;
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editTitle, setEditTitle] = useState(name);
  const [editDescription, setEditDescription] = useState(l2_insight || '');

  const showToast = (msg) => {
    alert(msg);
  };

  // Determine if entity has a project
  const hasProject = metadata.project_uri && metadata.project_uri !== '';
  const projectName = metadata.project_name || 'No Project';

  // Confidence badge color
  let confidenceColor = C.red;
  if (confidence >= 0.9) confidenceColor = C.green;
  else if (confidence >= 0.7) confidenceColor = C.amber;

  const handleSaveTitle = async () => {
    setIsEditingTitle(false);
    try {
      await onApprove(uri, { name: editTitle });
      showToast('Title updated');
    } catch (err) {
      console.error('Failed to update title:', err);
      showToast('Failed to update title');
    }
  };

  const handleSaveDescription = async () => {
    setIsEditingDescription(false);
    try {
      await onApprove(uri, { l2_insight: editDescription });
      showToast('Description updated');
    } catch (err) {
      console.error('Failed to update description:', err);
      showToast('Failed to update description');
    }
  };

  const handleApprove = async () => {
    try {
      await onApprove(uri, {}); // No edits, just approve
      showToast('Approved');
    } catch (err) {
      console.error('Failed to approve:', err);
      showToast('Failed to approve');
    }
  };

  const handleDismiss = async () => {
    if (confirm('Dismiss this entity?')) {
      try {
        await onDismiss(uri);
        showToast('Dismissed');
      } catch (err) {
        console.error('Failed to dismiss:', err);
        showToast('Failed to dismiss');
      }
    }
  };

  const handleResolve = () => {
    onResolveContradictions(entity);
  };

  return (
    <div
      style={{
        ...S.card(false),
        borderLeft: `3px solid ${confidenceColor}`,
        background: isSelected ? `${C.blue2}0a` : C.surface,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Type icon */}
          <div style={{ fontSize: 16 }}>
            {type === 'Task' && '📋'}
            {type === 'Note' && '📝'}
            {type === 'Goal' && '🎯'}
            {type === 'Metric' && '📊'}
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              {isEditingTitle ? (
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onBlur={handleSaveTitle}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                  style={{ ...S.input, fontSize: 12, width: 180 }}
                  autoFocus
                />
              ) : (
                <span>{name || uri}</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ ...S.label(), color: confidenceColor }}>
                {Math.round(confidence * 100)}%
              </span>
              {has_contradiction && (
                <span
                  style={{ ...S.label(), color: C.red }}
                  title={`Contradictions: ${contradiction_count}`}
                >
                  ⚠️{contradiction_count}
                </span>
              )}
              {!hasProject && (
                <span style={{ ...S.label(), color: C.red }}>Orphan</span>
              )}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(uri)}
            style={{ accentColor: C.blue }}
          />
        </div>
      </div>

      <div style={{ marginBottom: 8 }}>
        {isEditingDescription ? (
          <textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            onBlur={handleSaveDescription}
            onKeyDown={(e) =>
              e.key === 'Enter' &&
              (e.ctrlKey || e.metaKey) &&
              handleSaveDescription()
            }
            style={{
              width: '100%',
              minHeight: 60,
              ...S.input,
              fontSize: 11,
              resize: 'vertical',
            }}
          />
        ) : (
          <div
            onDoubleClick={() => setIsEditingDescription(true)}
            style={{
              cursor: 'pointer',
              fontSize: 11,
              color: C.text,
              lineHeight: 1.5,
              minHeight: 40,
            }}
          >
            {l2_insight || '<i>No description</i>'}
          </div>
        )}
      </div>

      <div style={{ fontSize: 9, color: C.dim, marginBottom: 8 }}>
        Origin: {metadata.source_file || 'unknown'}
        {metadata.line_start &&
          metadata.line_end &&
          ` (lines ${metadata.line_start}–${metadata.line_end})`}
      </div>

      {/* Confidence breakdown tooltip - we'll show on hover for simplicity */}
      <div
        style={{
          position: 'relative',
          display: 'inline-block',
          marginBottom: 8,
        }}
      >
        <div
          style={{
            ...S.label(),
            color: C.dim,
            fontSize: 9,
          }}
        >
          Confidence Breakdown:
        </div>
        {/* Tooltip content */}
        {metadata.confidence_factors && (
          <div
            style={{
              position: 'absolute',
              top: 20,
              left: 0,
              background: C.surface,
              border: `1px solid ${C.border}`,
              borderRadius: 4,
              padding: 8,
              zIndex: 10,
              minWidth: 200,
            }}
          >
            <div style={{ fontSize: 9, marginBottom: 4 }}>
              <strong>Factors:</strong>
            </div>
            <div>
              {Object.entries(metadata.confidence_factors).map(
                ([key, value]) => (
                  <div key={key} style={{ marginBottom: 2 }}>
                    {key}: {Math.round(value * 100)}%
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>

      <div
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}
      >
        {/* Project Assigner */}
        <div>
          <label style={{ ...S.label(), fontSize: 9 }}>Project:</label>
          <select
            value={metadata.project_uri || ''}
            onChange={(e) => {
              // Update project via approve action? We'll defer to approve button.
              // For now, just update local state and let the user approve to persist.
            }}
            disabled
            style={{ ...S.sel, width: 120 }}
          >
            <option value="">No Project</option>
            {/* We would need to populate with actual projects. For now, placeholder. */}
            <option value="proj1">Project 1</option>
            <option value="proj2">Project 2</option>
          </select>
        </div>

        {/* Tags */}
        <div>
          <label style={{ ...S.label(), fontSize: 9 }}>Tags:</label>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(metadata.tags || []).map((tag, idx) => (
              <span
                key={idx}
                style={{
                  ...S.label(),
                  background: `${C.blue2}22`,
                  color: C.blue2,
                  borderRadius: 3,
                  padding: '2px 6px',
                  fontSize: 9,
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={handleApprove} style={S.btn('primary')}>
          Approve
        </button>
        <button onClick={() => setIsEditingTitle(true)} style={S.btn('ghost')}>
          Edit Title
        </button>
        <button
          onClick={() => setIsEditingDescription(true)}
          style={S.btn('ghost')}
        >
          Edit Description
        </button>
        <button onClick={handleDismiss} style={S.btn('danger')}>
          Dismiss
        </button>
        {has_contradiction && (
          <button onClick={handleResolve} style={S.btn('ghost')}>
            Resolve
          </button>
        )}
      </div>
    </div>
  );
}

EntityApprovalCard.propTypes = {
  entity: PropTypes.object.isRequired,
  onApprove: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
  onEdit: PropTypes.func,
  showConfidence: PropTypes.bool,
};

EntityApprovalCard.propTypes = {
  entity: PropTypes.object.isRequired,
  onApprove: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
  onEdit: PropTypes.func,
  showConfidence: PropTypes.bool,
};
