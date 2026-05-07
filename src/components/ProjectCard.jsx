import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { HealthBar, BadgeStatus, Dots } from './UI/SmallComponents.jsx';
import QuickTagRow from './QuickTagRow.jsx';
import { C, S } from '../utils/constants.js';

/**
 * ProjectCard — displays a single project with health, status, quick stats,
 * and hover-revealed quick actions (Open, Pause, Archive).
 *
 * Props:
 *   project: { id, name, emoji, desc, nextAction, health, momentum, status, lastTouched, fileCount?, taskCount?, area? }
 *   areas: array of area objects (for area pill)
 *   userTags: array of tag objects attached to project
 *   relEntityTags: array of REL entity tags
 *   onOpen: () => void — opens project in Hub
 *   onPause: (project) => void
 *   onArchive: (project) => void
 *   onExport: (project) => void (optional - existing download action)
 *   attachTag, detachTag: tag operations (passed through to QuickTagRow if used)
 */

export default function ProjectCard({
  project,
  areas,
  userTags = [],
  relEntityTags = [],
  onOpen,
  onPause,
  onArchive,
  onExport,
  attachTag,
  detachTag,
}) {
  const [hovered, setHovered] = useState(false);
  const [actionLoading, setActionLoading] = useState(null); // 'pause' | 'archive' | null

  const area = areas.find((a) => a.id === project.areaId);

  const handleAction = async (action, fn) => {
    setActionLoading(action);
    try {
      await fn(project);
    } catch (err) {
      console.error(`Project ${action} failed:`, err);
    } finally {
      setActionLoading(null);
    }
  };

  // Format last touched (YYYY-MM or date)
  const lastTouched = project.lastTouched
    ? typeof project.lastTouched === 'string' &&
      project.lastTouched.length === 7
      ? project.lastTouched
      : new Date(project.lastTouched).toLocaleDateString('en-US', {
          month: 'short',
          year: 'numeric',
        })
    : '—';

  // Quick actions toolbar shown on hover
  const QuickActions = () => (
    <div
      style={{
        position: 'absolute',
        top: 8,
        right: 8,
        display: 'flex',
        gap: 4,
        opacity: hovered ? 1 : 0,
        transition: 'opacity 0.15s',
      }}
    >
      <button
        style={{
          ...S.btn('ghost'),
          padding: '4px 8px',
          fontSize: 11,
          opacity: actionLoading ? 0.6 : 1,
        }}
        onClick={(e) => {
          e.stopPropagation();
          handleAction('pause', onPause);
        }}
        disabled={actionLoading !== null}
        title={project.status === 'paused' ? 'Resume' : 'Pause'}
      >
        {project.status === 'paused' ? '▶️' : '⏸️'}
      </button>
      <button
        style={{
          ...S.btn('ghost'),
          padding: '4px 8px',
          fontSize: 11,
          opacity: actionLoading ? 0.6 : 1,
        }}
        onClick={(e) => {
          e.stopPropagation();
          handleAction('archive', onArchive);
        }}
        disabled={actionLoading !== null}
        title="Archive"
      >
        🗂️
      </button>
      {onExport && (
        <button
          style={{ ...S.btn('ghost'), padding: '4px 8px', fontSize: 11 }}
          onClick={(e) => {
            e.stopPropagation();
            onExport(project);
          }}
          title="Export"
        >
          ⬇
        </button>
      )}
    </div>
  );

  return (
    <div
      style={{
        ...S.card(
          hovered,
          project.status === 'stalled'
            ? C.amber
            : project.status === 'paused'
              ? C.purple
              : C.blue
        ),
        position: 'relative',
        transition: 'all 0.15s',
        cursor: 'pointer',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onOpen && onOpen(project)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen && onOpen(project)}
    >
      {/* ── Header: name + health + actions ── */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: 8,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 20, lineHeight: 1 }}>
            {project.emoji || '📁'}
          </span>
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: C.text,
                lineHeight: 1.2,
                maxWidth: 200,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={project.name}
            >
              {project.name}
            </div>
            <div style={{ fontSize: 9, color: C.muted }}>
              {project.phase || 'BOOTSTRAP'} · #{project.priority || 1} ·{' '}
              {lastTouched}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
          }}
        >
          <HealthBar score={project.health || 0} />
          <Dots n={project.momentum || 3} max={5} size={4} />
          <BadgeStatus status={project.status || 'active'} />
          <QuickActions />
        </div>
      </div>

      {/* ── Description ── */}
      {project.desc && (
        <div
          style={{
            fontSize: 11,
            color: C.muted,
            lineHeight: 1.4,
            marginBottom: 6,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {project.desc}
        </div>
      )}

      {/* ── Next action ── */}
      {project.nextAction && (
        <div style={{ fontSize: 11, color: C.green, marginBottom: 6 }}>
          → {project.nextAction}
        </div>
      )}

      {/* ── Stats row ── */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          fontSize: 9,
          color: C.dim,
          marginBottom: 8,
          flexWrap: 'wrap',
        }}
      >
        <span>📁 {project.fileCount || 0} files</span>
        <span>✅ {project.taskCount || 0} tasks</span>
        {area && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <AreaPillCompact area={area} />
          </span>
        )}
      </div>

      {/* ── Brain URI ── */}
      <div
        style={{
          fontSize: 8,
          color: C.dim,
          marginBottom: 8,
          fontFamily: C.mono,
          opacity: hovered ? 1 : 0.7,
          transition: 'opacity 0.15s',
        }}
      >
        🧠 brain://project/{project.id}
      </div>

      {/* ── Tags ── */}
      <QuickTagRow
        entityType="project"
        entityId={project.id}
        userTags={userTags}
        relEntityTags={relEntityTags}
        attachTag={attachTag}
        detachTag={detachTag}
      />
    </div>
  );
}

ProjectCard.propTypes = {
  project: PropTypes.object.isRequired,
  onClick: PropTypes.func.isRequired,
  onPause: PropTypes.func,
  onArchive: PropTypes.func,
  onExport: PropTypes.func,
};

/**
 * Compact area pill for stats row
 */
function AreaPillCompact({ area }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        fontSize: 9,
        padding: '1px 6px',
        borderRadius: 10,
        background: `${area.color}22`,
        color: area.color,
        border: `1px solid ${area.color}40`,
      }}
    >
      <span style={{ fontSize: 10 }}>{area.icon}</span> {area.name}
    </span>
  );
}
