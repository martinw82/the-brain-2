import { useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { C, S } from '../../utils/constants.js';
import BulkActionBar from '../BulkActionBar.jsx';
import { tags as tagsApi, links as linksApi } from '../../api.js';

export default function TasksPanel({ ctx }) {
  const {
    tasks,
    setTasks,
    tasksLoading,
    loadTasks,
    createTask,
    completeTask,
    deleteTask,
    projects,
    ideas,
    goals,
    staging,
    showToast,
    showUndoableToast,
    setShowTaskModal,
    setTaskForm,
    setTaskAgents,
    QuickTagRow,
    userTags,
    setUserTags,
    relEntityTags,
    setRelEntityTags,
    attachTag,
    detachTag,
    focusId,
  } = ctx;

  const [filterStatus, setFilterStatus] = useState('all');
  const [filterProject, setFilterProject] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('due_date');

  // Bulk selection
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [taskLinkFormVisible, setTaskLinkFormVisible] = useState(false);
  const [taskLinkForm, setTaskLinkForm] = useState({
    targetType: 'project',
    targetId: '',
    relationship: 'related',
  });

  // Compute filtered and sorted tasks
  const filteredTasks = useMemo(() => {
    let result = [...tasks];
    if (filterStatus !== 'all') {
      result = result.filter((t) => t.status === filterStatus);
    }
    if (filterProject) {
      result = result.filter((t) => t.project_id === filterProject);
    }
    if (filterAssignee !== 'all') {
      result = result.filter((t) => t.assignee_type === filterAssignee);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((t) => t.title.toLowerCase().includes(q));
    }
    // Sorting - Critical tasks always first, then by selected criteria
    result.sort((a, b) => {
      // Critical tasks always come first
      if (a.priority === 'critical' && b.priority !== 'critical') return -1;
      if (b.priority === 'critical' && a.priority !== 'critical') return 1;

      // Then apply selected sort criteria
      if (sortBy === 'due_date') {
        return (a.due_date || '').localeCompare(b.due_date || '');
      }
      if (sortBy === 'priority') {
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        return (order[a.priority] ?? 3) - (order[b.priority] ?? 3);
      }
      if (sortBy === 'created') {
        return new Date(b.created_at) - new Date(a.created_at);
      }

      // Default: sort by created date desc
      return new Date(b.created_at) - new Date(a.created_at);
    });
    return result;
  }, [tasks, filterStatus, filterProject, filterAssignee, searchQuery, sortBy]);

  const handleOpenNew = () => {
    setTaskForm({
      title: '',
      description: '',
      priority: 'medium',
      due_date: '',
      project_id: focusId || '',
      assignee_type: 'human',
      assignee_id: 'user',
    });
    setTaskAgents([]);
    setShowTaskModal(true);
  };

  const handleEdit = (task) => {
    setTaskForm({
      id: task.id,
      title: task.title,
      description: task.description || '',
      priority: task.priority,
      due_date: task.due_date || '',
      project_id: task.project_id || '',
      assignee_type: task.assignee_type || 'human',
      assignee_id: task.assignee_id || 'user',
    });
    // setTaskAgents maybe fetch if needed
    setShowTaskModal(true);
  };

  if (tasksLoading) {
    return <div style={{ padding: 20 }}>Loading tasks...</div>;
  }

  return (
    <div style={{ padding: 16 }}>
      {/* Filters bar */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 16,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <input
          style={{ ...S.input, width: 200 }}
          placeholder="Search tasks..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <select
          style={S.sel}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="complete">Complete</option>
        </select>
        <select
          style={S.sel}
          value={filterProject}
          onChange={(e) => setFilterProject(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.emoji} {p.name}
            </option>
          ))}
        </select>
        <select
          style={S.sel}
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
        >
          <option value="all">All assignees</option>
          <option value="human">Human</option>
          <option value="agent">Agent</option>
          <option value="brain">Brain</option>
        </select>
        <select
          style={S.sel}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="due_date">Sort by Due Date</option>
          <option value="priority">Sort by Priority</option>
          <option value="created">Sort by Created</option>
          <option value="alpha">Sort by Title</option>
        </select>
        <button
          style={{ ...S.btn('primary'), marginLeft: 'auto' }}
          onClick={handleOpenNew}
        >
          + New Task
        </button>
      </div>

      {/* Task list */}
      {filteredTasks.length === 0 ? (
        <div
          style={{
            color: C.dim,
            fontSize: 11,
            padding: 20,
            textAlign: 'center',
          }}
        >
          No tasks match current filters.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* Bulk Action Bar for tasks */}
          {selectedTaskIds.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <BulkActionBar
                selectedCount={selectedTaskIds.length}
                onTagAction={async (tagName) => {
                  const uris = selectedTaskIds.map((id) => `task:${id}`);
                  const res = await tagsApi.bulk('attach', tagName, null, uris);
                  const tagId = res.tag_id;
                  const newEntries = selectedTaskIds.map((id) => ({
                    uri: `task:${id}`,
                    tag: tagName,
                    tag_id: tagId,
                    color: '#3b82f6',
                  }));
                  setRelEntityTags((prev) => [...prev, ...newEntries]);
                  setUserTags((prev) =>
                    prev.find((t) => t.name === tagName)
                      ? prev
                      : [
                          ...prev,
                          { id: tagId, name: tagName, color: '#3b82f6' },
                        ]
                  );
                  showUndoableToast(
                    `Tagged ${selectedTaskIds.length} tasks`,
                    async () => {
                      await tagsApi.bulk('detach', tagName, null, uris);
                      setRelEntityTags((prev) =>
                        prev.filter(
                          (et) =>
                            !newEntries.some(
                              (ne) => ne.uri === et.uri && ne.tag === et.tag
                            )
                        )
                      );
                    }
                  );
                  setSelectedTaskIds([]);
                }}
                onLinkAction={() => setTaskLinkFormVisible(true)}
                onClear={() => setSelectedTaskIds([])}
              />
              {taskLinkFormVisible && (
                <div
                  style={{
                    ...S.card(false),
                    marginTop: 8,
                    padding: 10,
                    display: 'flex',
                    gap: 8,
                    flexWrap: 'wrap',
                    alignItems: 'flex-end',
                  }}
                >
                  <div>
                    <span style={S.label()}>Target Type</span>
                    <select
                      style={S.sel}
                      value={taskLinkForm.targetType}
                      onChange={(e) =>
                        setTaskLinkForm((f) => ({
                          ...f,
                          targetType: e.target.value,
                          targetId: '',
                        }))
                      }
                    >
                      <option value="project">Project</option>
                      <option value="idea">Idea</option>
                      <option value="task">Task</option>
                      <option value="staging">Staging Item</option>
                      <option value="goal">Goal</option>
                    </select>
                  </div>
                  <div>
                    <span style={S.label()}>Target Entity</span>
                    <select
                      style={S.sel}
                      value={taskLinkForm.targetId}
                      onChange={(e) =>
                        setTaskLinkForm((f) => ({
                          ...f,
                          targetId: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select...</option>
                      {taskLinkForm.targetType === 'project' &&
                        projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.emoji} {p.name}
                          </option>
                        ))}
                      {taskLinkForm.targetType === 'idea' &&
                        ideas.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.title}
                          </option>
                        ))}
                      {taskLinkForm.targetType === 'task' &&
                        tasks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      {taskLinkForm.targetType === 'staging' &&
                        staging.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      {taskLinkForm.targetType === 'goal' &&
                        goals.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <span style={S.label()}>Relationship</span>
                    <select
                      style={S.sel}
                      value={taskLinkForm.relationship}
                      onChange={(e) =>
                        setTaskLinkForm((f) => ({
                          ...f,
                          relationship: e.target.value,
                        }))
                      }
                    >
                      <option value="related">Related</option>
                      <option value="parent">Parent of</option>
                      <option value="child">Child of</option>
                      <option value="supports">Supports</option>
                      <option value="blocks">Blocks</option>
                    </select>
                  </div>
                  <button
                    style={S.btn('primary')}
                    onClick={async () => {
                      const { targetType, targetId, relationship } =
                        taskLinkForm;
                      if (!targetId) {
                        showToast('Select a target');
                        return;
                      }
                      const linkDefs = selectedTaskIds.map((sourceId) => ({
                        source_type: 'task',
                        source_id: sourceId,
                        target_type: targetType,
                        target_id: targetId,
                        relationship,
                      }));
                      try {
                        const res = await linksApi.bulk(linkDefs);
                        showUndoableToast(
                          `Created ${res.count} links`,
                          async () => {
                            for (const linkId of res.ids) {
                              await linksApi.delete(linkId);
                            }
                          }
                        );
                        setSelectedTaskIds([]);
                        setTaskLinkFormVisible(false);
                        setTaskLinkForm({
                          targetType: 'project',
                          targetId: '',
                          relationship: 'related',
                        });
                      } catch (e) {
                        showToast('Link creation failed');
                      }
                    }}
                  >
                    Create {selectedTaskIds.length} Links
                  </button>
                  <button
                    style={S.btn('ghost')}
                    onClick={() => {
                      setTaskLinkFormVisible(false);
                      setTaskLinkForm({
                        targetType: 'project',
                        targetId: '',
                        relationship: 'related',
                      });
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
          {filteredTasks.map((task) => {
            const isOverdue =
              task.due_date &&
              task.status !== 'complete' &&
              new Date(task.due_date) < new Date();
            const proj = projects.find((p) => p.id === task.project_id);
            const priorityColor =
              task.priority === 'critical'
                ? C.red
                : task.priority === 'high'
                  ? C.orange
                  : task.priority === 'medium'
                    ? C.blue
                    : C.gray;
            const statusColor =
              task.status === 'complete'
                ? C.green
                : task.status === 'in_progress'
                  ? C.yellow
                  : C.gray;
            return (
              <div
                key={task.id}
                style={{
                  ...S.card(false),
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 10,
                  borderLeft: isOverdue
                    ? `3px solid ${C.red}`
                    : '3px solid transparent',
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedTaskIds.includes(task.id)}
                  onChange={(e) => {
                    e.stopPropagation();
                    setSelectedTaskIds((prev) =>
                      prev.includes(task.id)
                        ? prev.filter((id) => id !== task.id)
                        : [...prev, task.id]
                    );
                  }}
                  style={{ accentColor: C.blue }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight:
                        task.status === 'complete' ? 'normal' : 'bold',
                      textDecoration:
                        task.status === 'complete' ? 'line-through' : 'none',
                      color: task.status === 'complete' ? C.dim : C.text,
                    }}
                  >
                    {task.title}
                  </div>
                  {task.description && (
                    <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>
                      {task.description}
                    </div>
                  )}
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      marginTop: 4,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: 8, color: C.muted }}>
                      {proj ? `${proj.emoji} ${proj.name}` : 'No project'}
                    </span>
                    <span
                      style={{
                        fontSize: 8,
                        padding: '1px 6px',
                        borderRadius: 6,
                        background: priorityColor,
                        color: '#fff',
                      }}
                    >
                      {task.priority}
                    </span>
                    <span
                      style={{
                        fontSize: 8,
                        padding: '1px 6px',
                        borderRadius: 6,
                        background: statusColor,
                        color: '#fff',
                      }}
                    >
                      {task.status.replace('_', ' ')}
                    </span>
                    {task.assignee_type && (
                      <span style={{ fontSize: 8, color: C.dim }}>
                        {task.assignee_type === 'human'
                          ? '👤'
                          : task.assignee_type === 'agent'
                            ? '🤖'
                            : '🧠'}{' '}
                        {task.assignee_type}
                      </span>
                    )}
                    {task.due_date && (
                      <span
                        style={{
                          fontSize: 8,
                          color: isOverdue ? C.red : C.dim,
                        }}
                      >
                        Due: {task.due_date}
                      </span>
                    )}
                  </div>
                  {/* Tags */}
                  {QuickTagRow && (
                    <QuickTagRow
                      entityType="task"
                      entityId={task.id}
                      uri={task.uri}
                      userTags={userTags}
                      relEntityTags={relEntityTags}
                      attachTag={attachTag}
                      detachTag={detachTag}
                    />
                  )}
                </div>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  <button
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 9,
                      padding: '2px 6px',
                    }}
                    onClick={() => handleEdit(task)}
                  >
                    Edit
                  </button>
                  <button
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 9,
                      padding: '2px 6px',
                      color: C.red,
                    }}
                    onClick={() => {
                      if (confirm('Delete task?')) {
                        deleteTask(task.id);
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

TasksPanel.propTypes = {
  ctx: PropTypes.shape({
    tasks: PropTypes.array,
    setTasks: PropTypes.func,
    tasksLoading: PropTypes.bool,
    loadTasks: PropTypes.func,
    createTask: PropTypes.func,
    completeTask: PropTypes.func,
    deleteTask: PropTypes.func,
    projects: PropTypes.array,
    ideas: PropTypes.array,
    goals: PropTypes.array,
    staging: PropTypes.array,
    showToast: PropTypes.func,
    showUndoableToast: PropTypes.func,
    setShowTaskModal: PropTypes.func,
    setTaskForm: PropTypes.func,
    setTaskAgents: PropTypes.func,
    QuickTagRow: PropTypes.elementType,
    userTags: PropTypes.array,
    setUserTags: PropTypes.func,
    relEntityTags: PropTypes.array,
    setRelEntityTags: PropTypes.func,
    attachTag: PropTypes.func,
    detachTag: PropTypes.func,
    // ... others as needed
  }).isRequired,
};

TasksPanel.propTypes = {
  ctx: PropTypes.shape({
    tasks: PropTypes.array,
    setTasks: PropTypes.func,
    tasksLoading: PropTypes.bool,
    loadTasks: PropTypes.func,
    createTask: PropTypes.func,
    completeTask: PropTypes.func,
    deleteTask: PropTypes.func,
    projects: PropTypes.array,
    ideas: PropTypes.array,
    goals: PropTypes.array,
    staging: PropTypes.array,
    showToast: PropTypes.func,
    showUndoableToast: PropTypes.func,
    setShowTaskModal: PropTypes.func,
    setTaskForm: PropTypes.func,
    setTaskAgents: PropTypes.func,
    QuickTagRow: PropTypes.elementType,
    userTags: PropTypes.array,
    setUserTags: PropTypes.func,
    relEntityTags: PropTypes.array,
    setRelEntityTags: PropTypes.func,
    attachTag: PropTypes.func,
    detachTag: PropTypes.func,
    // ... others as needed
  }).isRequired,
};
