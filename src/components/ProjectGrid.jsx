import React, { useState, useMemo } from 'react';
import ProjectCard from './ProjectCard.jsx';
import ProjectFilters from './ProjectFilters.jsx';
import { C, S } from '../utils/constants.js';

/**
 * ProjectGrid — responsive grid display for projects with filtering/sorting.
 *
 * Props:
 *   projects: array of all project objects
 *   areas: array of area objects
 *   onProjectClick: (project) => void — opens project in Hub
 *   onProjectAction: (action, project) => void — handles pause/archive/etc
 *   isMobile?: boolean (optional — defaults to window.innerWidth < 768)
 *   userTags, relEntityTags: for tag display on cards
 *   attachTag, detachTag: tag operation callbacks
 */
export default function ProjectGrid({
  projects,
  areas,
  onProjectClick,
  onProjectAction,
  isMobile: isMobileProp,
  userTags = [],
  relEntityTags = [],
  attachTag,
  detachTag,
}) {
  // Detect mobile if not explicitly passed
  const [isMobileInternal, setIsMobile] = useState(false);
  React.useEffect(() => {
    if (isMobileProp !== undefined) {
      setIsMobile(isMobileProp);
    } else {
      const check = () => setIsMobile(window.innerWidth < 768);
      check();
      window.addEventListener('resize', check);
      return () => window.removeEventListener('resize', check);
    }
  }, [isMobileProp]);

  // Filter state
  const [filters, setFilters] = useState({
    searchQuery: '',
    statusFilter: 'all',
    areaFilter: null,
    sortBy: 'newest',
  });

  // Compute filtered + sorted projects
  const filteredProjects = useMemo(() => {
    let result = [...projects];

    // Filter by search (name match)
    if (filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase();
      result = result.filter((p) => p.name?.toLowerCase().includes(q));
    }

    // Filter by status
    if (filters.statusFilter !== 'all') {
      result = result.filter((p) => p.status === filters.statusFilter);
    }

    // Filter by area
    if (filters.areaFilter) {
      result = result.filter((p) => p.areaId === filters.areaFilter);
    }

    // Sort
    result.sort((a, b) => {
      switch (filters.sortBy) {
        case 'newest':
          return (
            new Date(b.created || b.lastTouched || 0) -
            new Date(a.created || a.lastTouched || 0)
          );
        case 'oldest':
          return (
            new Date(a.created || a.lastTouched || 0) -
            new Date(b.created || b.lastTouched || 0)
          );
        case 'alpha':
          return (a.name || '').localeCompare(b.name || '');
        case 'health':
          return (b.health || 0) - (a.health || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [projects, filters]);

  // Empty state
  const anyFilterActive =
    filters.searchQuery ||
    filters.statusFilter !== 'all' ||
    filters.areaFilter ||
    filters.sortBy !== 'newest';
  const showEmpty = anyFilterActive && filteredProjects.length === 0;

  return (
    <div>
      {/* Filter bar */}
      <ProjectFilters
        areas={areas}
        initialFilters={filters}
        onFilterChange={setFilters}
      />

      {/* Results count (hidden when showing all) */}
      {!anyFilterActive && (
        <div style={{ fontSize: 10, color: C.muted, marginBottom: 12 }}>
          {filteredProjects.length} project
          {filteredProjects.length !== 1 ? 's' : ''}
        </div>
      )}

      {/* Grid */}
      {showEmpty ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            color: C.dim,
            fontSize: 12,
          }}
        >
          <div style={{ marginBottom: 8 }}>🔍 No projects match filters</div>
          <button
            style={{ ...S.btn('ghost'), fontSize: 10 }}
            onClick={() =>
              setFilters({
                searchQuery: '',
                statusFilter: 'all',
                areaFilter: null,
                sortBy: 'newest',
              })
            }
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 16,
            gridTemplateColumns: isMobileInternal ? '1fr' : 'repeat(2, 1fr)',
            // Later: >1200px → 3 columns via media query or container query
          }}
        />
      )}

      {/* Responsive: >1200px should have 3 columns. We'll use CSS for this. */}
      <style>
        {`
          @media (min-width: 1200px) {
            .project-grid {
              grid-template-columns: repeat(3, 1fr) !important;
            }
          }
          @media (min-width: 768px) and (max-width: 1199px) {
            .project-grid {
              grid-template-columns: repeat(2, 1fr) !important;
            }
          }
        `}
      </style>

      {/* Cards rendered in grid */}
      <div
        className="project-grid"
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: isMobileInternal ? '1fr' : 'repeat(2, 1fr)',
        }}
      >
        {filteredProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            areas={areas}
            userTags={userTags}
            relEntityTags={relEntityTags}
            onOpen={onProjectClick}
            onPause={(p) => onProjectAction?.('pause', p)}
            onArchive={(p) => onProjectAction?.('archive', p)}
            attachTag={attachTag}
            detachTag={detachTag}
          />
        ))}
      </div>

      {/* Still empty? */}
      {filteredProjects.length === 0 && !anyFilterActive && (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            color: C.dim,
            fontSize: 12,
          }}
        >
          <div style={{ fontSize: 24, marginBottom: 8 }}>📂</div>
          <div>No projects yet. Create one above.</div>
        </div>
      )}
    </div>
  );
}
