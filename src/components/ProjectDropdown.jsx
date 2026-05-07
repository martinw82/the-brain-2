import { useState, useEffect } from 'react';
import { S, C } from '../utils/constants.js';
import { projects } from '../api.js';

/**
 * ProjectDropdown — dropdown to select a project or "No Project" (orphan pool).
 *
 * Props:
 *   includeOrphan: boolean — if true, adds an option for "No Project — Orphan Pool"
 *   value: string — currently selected project id (or empty string for no project)
 *   onChange: (projectId: string) => void — called when selection changes
 *   disabled: boolean — optional, defaults to false
 */
export default function ProjectDropdown({
  includeOrphan = true,
  value,
  onChange,
  disabled = false,
}) {
  const [options, setOptions] = useState([]); // array of { id, name }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const fetchProjects = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await projects.list();
        // Assuming data is { projects: [...] } or just an array
        const projArray = Array.isArray(data) ? data : data.projects || [];
        const formatted = projArray.map((p) => ({
          id: p.id,
          name: p.name || p.title || 'Unnamed Project',
        }));
        if (!cancelled) {
          setOptions(formatted);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load projects');
          setLoading(false);
        }
      }
    };
    fetchProjects();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <select
        disabled={disabled}
        style={{
          ...S.sel,
          opacity: 0.5,
          cursor: 'not-allowed',
        }}
      >
        <option value="">Loading projects...</option>
      </select>
    );
  }

  if (error) {
    return (
      <select
        disabled={disabled}
        style={{ ...S.sel, color: C.red }}
        onChange={(e) => onChange(e.target.value)}
        value={value}
      >
        <option value="">Error loading projects</option>
      </select>
    );
  }

  return (
    <select
      disabled={disabled}
      style={S.sel}
      onChange={(e) => onChange(e.target.value)}
      value={value}
    >
      {includeOrphan && <option value="">No Project — Orphan Pool</option>}
      {options.map((opt) => (
        <option key={opt.id} value={opt.id}>
          {opt.name}
        </option>
      ))}
    </select>
  );
}
