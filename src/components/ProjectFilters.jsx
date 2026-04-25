import React, { useState } from 'react';
import { C, S } from '../utils/constants.js';

/**
 * ProjectFilters — filter and sort controls for project grid.
 *
 * Props:
 *   areas: array of area objects { id, name, color, icon }
 *   initialFilters?: { searchQuery, statusFilter, areaFilter, sortBy }
 *   onFilterChange: (filters) => void — called whenever any filter changes
 *
 * Filters:
 *   - searchQuery: string (matches project name)
 *   - statusFilter: 'all' | 'active' | 'paused' | 'complete'
 *   - areaFilter: areaId string | null (all areas)
 *   - sortBy: 'newest' | 'oldest' | 'alpha' | 'health'
 */
export default function ProjectFilters({
  areas,
  initialFilters = {},
  onFilterChange,
}) {
  const [searchQuery, setSearchQuery] = useState(
    initialFilters.searchQuery || ''
  );
  const [statusFilter, setStatusFilter] = useState(
    initialFilters.statusFilter || 'all'
  );
  const [areaFilter, setAreaFilter] = useState(
    initialFilters.areaFilter || null
  );
  const [sortBy, setSortBy] = useState(initialFilters.sortBy || 'newest');

  // Debounce search? For now immediate update.
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    onFilterChange?.({ searchQuery: val, statusFilter, areaFilter, sortBy });
  };

  const handleStatusChange = (e) => {
    const val = e.target.value;
    setStatusFilter(val);
    onFilterChange?.({ searchQuery, statusFilter: val, areaFilter, sortBy });
  };

  const handleAreaChange = (e) => {
    const val = e.target.value === '' ? null : e.target.value;
    setAreaFilter(val);
    onFilterChange?.({ searchQuery, statusFilter, areaFilter: val, sortBy });
  };

  const handleSortChange = (e) => {
    const val = e.target.value;
    setSortBy(val);
    onFilterChange?.({ searchQuery, statusFilter, areaFilter, sortBy: val });
  };

  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
        alignItems: 'center',
        padding: '10px 0',
        borderBottom: `1px solid ${C.border}`,
        marginBottom: 16,
      }}
    >
      {/* Search */}
      <input
        type="text"
        placeholder="Search projects..."
        value={searchQuery}
        onChange={handleSearchChange}
        style={{
          ...S.input,
          width: 180,
          fontSize: 11,
        }}
      />

      {/* Status filter */}
      <select
        value={statusFilter}
        onChange={handleStatusChange}
        style={{
          ...S.sel,
          width: 130,
          fontSize: 11,
        }}
      >
        <option value="all">All Statuses</option>
        <option value="active">Active</option>
        <option value="paused">Paused</option>
        <option value="complete">Complete</option>
      </select>

      {/* Area filter */}
      <select
        value={areaFilter || ''}
        onChange={handleAreaChange}
        style={{
          ...S.sel,
          width: 150,
          fontSize: 11,
        }}
      >
        <option value="">All Areas</option>
        {areas.map((area) => (
          <option key={area.id} value={area.id}>
            {area.icon} {area.name}
          </option>
        ))}
      </select>

      {/* Sort */}
      <select
        value={sortBy}
        onChange={handleSortChange}
        style={{
          ...S.sel,
          width: 150,
          fontSize: 11,
        }}
      >
        <option value="newest">Newest First</option>
        <option value="oldest">Oldest First</option>
        <option value="alpha">Alphabetical</option>
        <option value="health">Health Score</option>
      </select>

      {/* Clear filters button (only when any filter is active) */}
      {(searchQuery ||
        statusFilter !== 'all' ||
        areaFilter ||
        sortBy !== 'newest') && (
        <button
          style={{ ...S.btn('ghost'), fontSize: 10, marginLeft: 8 }}
          onClick={() => {
            setSearchQuery('');
            setStatusFilter('all');
            setAreaFilter(null);
            setSortBy('newest');
            onFilterChange?.({
              searchQuery: '',
              statusFilter: 'all',
              areaFilter: null,
              sortBy: 'newest',
            });
          }}
        >
          Clear
        </button>
      )}
    </div>
  );
}
