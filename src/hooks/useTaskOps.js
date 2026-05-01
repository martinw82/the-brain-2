import { useEffect, useRef, useMemo } from 'react';
import { tasks as tasksApi, agentExecution } from '../api.js';

/**
 * Hook for task CRUD and agent task polling.
 */
export default function useTaskOps(deps) {
  const {
    tasks,
    setTasks,
    setTasksLoading,
    setShowTaskModal,
    setTaskForm,
    setTaskAgents,
    showToast,
  } = deps;

  // Map REL entity to UI task shape
  const mapRelTaskToUiShape = (t) => ({
    id: t.uri.replace('task:', ''),
    title: t.l1_summary,
    project_id: t.domain,
    priority: t.metadata?.priority || 'medium',
    due_date: t.metadata?.due_date || '',
    status: t.status,
    assignee_type: t.metadata?.assignee_type || 'agent',
    assignee_id: t.metadata?.assignee_id || 'agent',
    uri: t.uri, // preserve full entity URI for tagging
    source: 'rel',
  });

  // Fetch all tasks from both sources and merge
  const fetchAllTasks = async () => {
    // Load UI tasks from tasks table
    const data = await tasksApi.myTasks();
    const uiTasks =
      data && data.tasks
        ? data.tasks.map((t) => ({ ...t, uri: `task:${t.id}`, source: 'ui' }))
        : [];

    // Load REL tasks (type=Task) from knowledge graph
    let relTasks = [];
    try {
      const relRes = await fetch('/api/data?resource=rel&type=Task');
      const relData = await relRes.json();
      if (relData.entities) {
        relTasks = relData.entities
          .filter((t) => t.status !== 'complete')
          .map(mapRelTaskToUiShape);
      }
    } catch (e) {
      console.error('REL tasks load error:', e);
    }

    // Merge with deduplication (UI tasks take precedence on id conflict)
    const tasksMap = new Map();
    relTasks.forEach((t) => {
      tasksMap.set(t.id, t);
    });
    uiTasks.forEach((t) => {
      tasksMap.set(t.id, t);
    });
    return Array.from(tasksMap.values());
  };

  const loadTasks = async () => {
    try {
      setTasksLoading(true);
      const merged = await fetchAllTasks();
      setTasks(merged);
    } catch (e) {
      console.error('Tasks load error:', e);
    } finally {
      setTasksLoading(false);
    }
  };

  // Phase 5.6: Poll executing agent tasks (with backoff and stable dependency)
  const hasExecutingTasks = tasks.some(
    (t) => t.assignee_type === 'agent' && t.status === 'in_progress'
  );
  const pollCountRef = useRef(0);

  useEffect(() => {
    if (!hasExecutingTasks) {
      pollCountRef.current = 0;
      return;
    }

    const MAX_POLLS = 60;
    let timeoutId;

    const poll = async () => {
      if (pollCountRef.current >= MAX_POLLS) {
        console.warn('[TaskOps] Max poll count reached, stopping');
        return;
      }
      pollCountRef.current++;

      try {
        const merged = await fetchAllTasks();
        setTasks(merged);
      } catch (e) {
        console.error('[TaskOps] Poll error:', e.message);
      }

      const delay = Math.min(
        3000 * Math.pow(1.5, pollCountRef.current - 1),
        30000
      );
      timeoutId = setTimeout(poll, delay);
    };

    timeoutId = setTimeout(poll, 3000);
    return () => clearTimeout(timeoutId);
  }, [hasExecutingTasks]);

  // Refresh tasks every 30 seconds
  useEffect(() => {
    const intervalId = setInterval(() => {
      loadTasks();
    }, 30000);
    return () => clearInterval(intervalId);
  }, []);

  const createTask = async (taskData) => {
    try {
      const result = await tasksApi.create(taskData);
      if (result.success) {
        showToast(
          `Task created${taskData.assignee_type === 'agent' ? ` → assigned to ${taskData.assignee_id}` : ''}`
        );
        loadTasks();
        setShowTaskModal(false);
        setTaskForm({
          id: '',
          title: '',
          description: '',
          priority: 'medium',
          project_id: '',
          assignee_type: 'human',
          assignee_id: 'user',
          due_date: '',
        });
        setTaskAgents([]);
      }
    } catch (e) {
      console.error('Create task error:', e);
      showToast('Failed to create task');
    }
  };

  const completeTask = async (id) => {
    try {
      await tasksApi.complete(id, 'Completed manually');
      showToast('Task completed');
      loadTasks();
    } catch (e) {
      console.error('Complete task error:', e);
      showToast('Failed to complete task');
    }
  };

  const deleteTask = async (id) => {
    try {
      await tasksApi.delete(id);
      showToast('Task deleted');
      loadTasks();
    } catch (e) {
      console.error('Delete task error:', e);
      showToast('Failed to delete task');
    }
  };

  const updateTask = async (id, updates) => {
    try {
      await tasksApi.update(id, updates);
      showToast('Task updated');
      loadTasks();
    } catch (e) {
      console.error('Update task error:', e);
      showToast('Failed to update task');
    }
  };

  return { loadTasks, createTask, completeTask, deleteTask, updateTask };
}
