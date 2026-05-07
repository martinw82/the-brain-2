import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { S, C } from '../../utils/constants.js';
import { smartDump } from '../../api.js';
import EntityApprovalCard from './EntityApprovalCard.jsx';
import useInterval from '../../hooks/useInterval.js';
import ContradictionResolutionModal from './ContradictionResolutionModal.jsx';

/**
 * FilterBar component for ReviewTab
 */
function FilterBar({ filters, onChange, isGlobal, initialProject }) {
  const [type, setType] = useState(filters.type);
  const [projectUris, setProjectUris] = useState(filters.project_uris);
  const [confidenceMin, setConfidenceMin] = useState(filters.confidence_min);
  const [confidenceMax, setConfidenceMax] = useState(filters.confidence_max);
  const [dateFrom, setDateFrom] = useState(
    filters.date_from ? new Date(filters.date_from) : null
  );
  const [dateTo, setDateTo] = useState(
    filters.date_to ? new Date(filters.date_to) : null
  );
  const [search, setSearch] = useState(filters.search);

  const handleApplyFilters = () => {
    onChange({
      type,
      project_uris: projectUris,
      confidence_min: confidenceMin,
      confidence_max: confidenceMax,
      date_from: dateFrom ? dateFrom.toISOString() : null,
      date_to: dateTo ? dateTo.toISOString() : null,
      search,
    });
  };

  return (
    <div style={{ ...S.card(false), marginBottom: 12, padding: 12 }}>
      <div
        style={{
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 8,
        }}
      >
        <div>
          <label style={{ ...S.label() }}>Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            style={{ ...S.sel }}
          >
            <option value="all">All Types</option>
            <option value="Task">Task</option>
            <option value="Note">Note</option>
            <option value="Goal">Goal</option>
            <option value="Metric">Metric</option>
          </select>
        </div>

        {!isGlobal && (
          <div>
            <label style={{ ...S.label() }}>Project</label>
            <select
              multiple
              value={projectUris}
              onChange={(e) => {
                setProjectUris(
                  Array.from(e.target.selectedOptions).map((opt) => opt.value)
                );
              }}
              style={{ ...S.sel, height: 60 }}
            >
              <option value="proj1">Project 1</option>
              <option value="proj2">Project 2</option>
            </select>
          </div>
        )}

        <div>
          <label style={{ ...S.label() }}>Confidence</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="number"
              value={confidenceMin}
              onChange={(e) =>
                setConfidenceMin(parseFloat(e.target.value) || 0)
              }
              style={{ ...S.input, width: 60 }}
              min="0"
              max="1"
              step="0.01"
            />
            <span>to</span>
            <input
              type="number"
              value={confidenceMax}
              onChange={(e) =>
                setConfidenceMax(parseFloat(e.target.value) || 1)
              }
              style={{ ...S.input, width: 60 }}
              min="0"
              max="1"
              step="0.01"
            />
          </div>
        </div>

        <div>
          <label style={{ ...S.label() }}>Date From</label>
          <input
            type="date"
            value={dateFrom ? dateFrom.toISOString().split('T')[0] : ''}
            onChange={(e) => {
              const val = e.target.value;
              setDateFrom(val ? new Date(val) : null);
            }}
            style={{ ...S.input }}
          />
        </div>

        <div>
          <label style={{ ...S.label() }}>Date To</label>
          <input
            type="date"
            value={dateTo ? dateTo.toISOString().split('T')[0] : ''}
            onChange={(e) => {
              const val = e.target.value;
              setDateTo(val ? new Date(val) : null);
            }}
            style={{ ...S.input }}
          />
        </div>

        <div>
          <label style={{ ...S.label() }}>Search</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title or content"
            style={{ ...S.input }}
          />
        </div>

        <button
          onClick={handleApplyFilters}
          style={{ ...S.btn('primary'), marginTop: 8 }}
        >
          Apply Filters
        </button>
        <button
          onClick={() => {
            setType('all');
            setProjectUris([]);
            setConfidenceMin(0);
            setConfidenceMax(1);
            setDateFrom(null);
            setDateTo(null);
            setSearch('');
            onChange({
              type: 'all',
              project_uris: [],
              confidence_min: 0,
              confidence_max: 1,
              date_from: null,
              date_to: null,
              search: '',
            });
          }}
          style={{ ...S.btn('ghost'), marginTop: 8, marginLeft: 8 }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

/**
 * SortSelector component
 */
function SortSelector({ value, onChange }) {
  return (
    <div style={{ ...S.card(false), marginBottom: 12, padding: 12 }}>
      <label style={{ ...S.label() }}>Sort By</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ ...S.sel }}
      >
        <option value="confidence_desc">Confidence (High → Low)</option>
        <option value="confidence_asc">Confidence (Low → High)</option>
        <option value="date_desc">Date (Newest → Oldest)</option>
        <option value="date_asc">Date (Oldest → Newest)</option>
        <option value="type_asc">Type (Task → Metric)</option>
      </select>
    </div>
  );
}

export default function ReviewTab({
  isGlobal = false,
  initialProject,
  isHubView = false,
}) {
  const [entities, setEntities] = useState([]);
  const [filters, setFilters] = useState({
    type: 'all',
    project_uris: [],
    confidence_min: 0,
    confidence_max: 1,
    date_from: null,
    date_to: null,
    search: '',
  });
  const [sortBy, setSortBy] = useState('confidence_desc');
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [showAllProjects, setShowAllProjects] = useState(false);
  // Contradiction resolution modal state
  const [resolveModal, setResolveModal] = useState({
    open: false,
    entity: null,
    contradiction: null,
    loading: false,
    error: null,
  });

  const showToast = (msg) => {
    alert(msg);
  };

  // Sync filter when showAll changes or initialProject changes
  useEffect(() => {
    if (initialProject && !isGlobal && !isHubView) {
      if (showAllProjects) {
        setFilters((prev) => ({
          ...prev,
          project_uris: [],
        }));
      } else {
        setFilters((prev) => ({
          ...prev,
          project_uris: [initialProject],
        }));
      }
    }
  }, [initialProject, isGlobal, isHubView, showAllProjects]);

  const fetchEntities = async () => {
    setLoading(true);
    try {
      const response = await smartDump.getReviewQueue(filters);
      const entities = Array.isArray(response.entities)
        ? response.entities
        : [];
      setEntities(entities);
    } catch (err) {
      console.error('Failed to fetch review queue:', err);
      showToast('Failed to load review queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEntities();
    const intervalId = setInterval(fetchEntities, 10000);
    return () => clearInterval(intervalId);
  }, [filters, sortBy, isGlobal]);

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    setSelected(new Set());
  };

  const handleSortChange = (newSortBy) => {
    setSortBy(newSortBy);
  };

  const toggleSelect = (uri) => {
    setSelected((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(uri)) {
        newSet.delete(uri);
      } else {
        newSet.add(uri);
      }
      return newSet;
    });
  };

  const handleApproveSelected = async () => {
    const selectedArray = Array.from(selected);
    if (selectedArray.length === 0) return;
    try {
      for (const uri of selectedArray) {
        await smartDump.approveEntity(uri);
      }
      showToast(`Approved ${selectedArray.length} items`);
      setSelected(new Set());
    } catch (err) {
      console.error('Bulk approve failed:', err);
      showToast('Bulk approve failed');
    }
  };

  const handleDismissSelected = async () => {
    const selectedArray = Array.from(selected);
    if (selectedArray.length === 0) return;
    try {
      for (const uri of selectedArray) {
        await smartDump.dismissEntity(uri);
      }
      showToast(`Dismissed ${selectedArray.length} items`);
      setSelected(new Set());
    } catch (err) {
      console.error('Bulk dismiss failed:', err);
      showToast('Bulk dismiss failed');
    }
  };

  const handleResolveContradictions = async (entity) => {
    try {
      const resp = await smartDump.getEntityContradictions(entity.uri);
      const contradictions = resp.contradictions || [];
      if (contradictions.length === 0) {
        showToast('No pending contradictions for this entity');
        return;
      }
      // Open modal for first contradiction (could extend to selection later)
      setResolveModal({
        open: true,
        entity,
        contradiction: contradictions[0],
        loading: false,
        error: null,
      });
    } catch (err) {
      console.error('Failed to load contradictions:', err);
      showToast('Error loading contradictions');
    }
  };

  const handleResolveSubmit = async ({
    contradiction_id,
    resolution_strategy,
    resolution_notes,
  }) => {
    setResolveModal((prev) => ({ ...prev, loading: true, error: null }));
    try {
      await smartDump.resolveContradiction({
        contradiction_id,
        resolution_strategy: resolution_strategy,
        resolution_notes: resolution_notes,
      });
      showToast('Contradiction resolved');
      closeResolveModal();
      fetchEntities(); // refresh list
    } catch (err) {
      setResolveModal((prev) => ({
        ...prev,
        loading: false,
        error: err.message,
      }));
    }
  };

  const closeResolveModal = () => {
    setResolveModal({
      open: false,
      entity: null,
      contradiction: null,
      loading: false,
      error: null,
    });
  };

  const sortedEntities = [...entities].sort((a, b) => {
    if (sortBy === 'confidence_desc') return b.confidence - a.confidence;
    if (sortBy === 'confidence_asc') return a.confidence - b.confidence;
    if (sortBy === 'date_desc')
      return new Date(b.created_at) - new Date(a.created_at);
    if (sortBy === 'date_asc')
      return new Date(a.created_at) - new Date(b.created_at);
    if (sortBy === 'type_asc') {
      const order = { Task: 0, Note: 1, Goal: 2, Metric: 3 };
      return (order[a.type] || 99) - (order[b.type] || 99);
    }
    return 0;
  });

  if (loading && entities.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 20, color: C.dim }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={{ padding: 16 }}>
      {/* Hub view: project filter toggle */}
      {initialProject && !isGlobal && !isHubView && (
        <div
          style={{
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <label
            style={{
              fontSize: 9,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={showAllProjects}
              onChange={(e) => setShowAllProjects(e.target.checked)}
            />
            Show all projects
          </label>
          {!showAllProjects && (
            <span style={{ fontSize: 9, color: C.dim }}>
              (filtered to current project)
            </span>
          )}
        </div>
      )}

      <div style={{ marginBottom: 16 }}>
        <FilterBar
          filters={filters}
          onChange={handleFilterChange}
          isGlobal={isGlobal}
          initialProject={initialProject}
        />
        <SortSelector value={sortBy} onChange={handleSortChange} />
      </div>

      {selected.size > 0 && (
        <div
          style={{
            marginBottom: 12,
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ ...S.label() }}>{selected.size} selected</span>
          <button onClick={handleApproveSelected} style={S.btn('primary')}>
            Approve Selected
          </button>
          <button onClick={handleDismissSelected} style={S.btn('ghost')}>
            Dismiss Selected
          </button>
          <button
            onClick={() => showToast('Project assigner not implemented')}
            style={S.btn('ghost')}
          >
            Assign Project
          </button>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto' }}>
        {sortedEntities.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 20, color: C.dim }}>
            No items in review queue
          </div>
        ) : (
          <div>
            {sortedEntities.map((entity) => (
              <EntityApprovalCard
                key={entity.uri}
                entity={entity}
                isSelected={selected.has(entity.uri)}
                onToggleSelect={toggleSelect}
                onApprove={(uri, edits) => smartDump.approveEntity(uri, edits)}
                onDismiss={(uri) => smartDump.dismissEntity(uri)}
                onEdit={(entity) => console.log('Edit entity:', entity)}
                onResolveContradictions={handleResolveContradictions}
              />
            ))}
          </div>
        )}
      </div>

      {/* Contradiction Resolution Modal */}
      {resolveModal.open && resolveModal.contradiction && (
        <ContradictionResolutionModal
          contradiction={resolveModal.contradiction}
          onResolve={handleResolveSubmit}
          onClose={closeResolveModal}
        />
      )}
    </div>
  );
}

ReviewTab.propTypes = {
  isGlobal: PropTypes.bool,
  initialProject: PropTypes.object,
  isHubView: PropTypes.bool,
};
