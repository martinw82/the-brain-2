import { staging as stagingApi } from '../api.js';

/**
 * Hook for staging operations: add, update status, move to folder, approve.
 */
export default function useStagingOps(deps) {
  const { staging, setStaging, hubId, hub, setProjects, showToast } = deps;

  // ── HELPER: Infer target folder from staging item properties ──
  const inferTargetFolder = (item) => {
    const tag = (item.tag || '').toUpperCase();
    const name = (item.name || '').toLowerCase();
    const ext = name.split('.').pop() || '';

    // Prefer tag-based classification
    if (tag.startsWith('CODE_')) return 'code-modules';
    if (
      tag.startsWith('FINAL_') ||
      tag.startsWith('DRAFT_') ||
      tag.startsWith('REWRITE_')
    )
      return 'content-assets';
    if (
      tag.startsWith('IDEA_') ||
      tag.startsWith('SKETCH_') ||
      tag.startsWith('RND_')
    )
      return 'project-artifacts';
    if (tag.startsWith('PROMPT_')) return 'system';

    // Fallback to file extension
    const codeExts = [
      'js',
      'ts',
      'py',
      'sol',
      'go',
      'rs',
      'java',
      'c',
      'cpp',
      'swift',
      'kt',
    ];
    const contentExts = [
      'md',
      'txt',
      'doc',
      'docx',
      'pdf',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
    ];
    const designExts = [
      'png',
      'jpg',
      'jpeg',
      'gif',
      'svg',
      'webp',
      'psd',
      'ai',
      'sketch',
    ];
    const mediaExts = [
      'mp3',
      'wav',
      'ogg',
      'm4a',
      'flac',
      'mp4',
      'mov',
      'avi',
      'mkv',
      'webm',
    ];
    const configExts = ['json', 'yaml', 'yml', 'env', 'config', 'ini', 'toml'];

    if (codeExts.includes(ext)) return 'code-modules';
    if (contentExts.includes(ext)) return 'content-assets';
    if (designExts.includes(ext)) return 'design-assets';
    if (mediaExts.includes(ext)) return 'marketing';
    if (configExts.includes(ext)) return 'system';

    // Default fallback
    return 'project-artifacts';
  };

  const addStaging = async (item) => {
    const tmp = {
      ...item,
      id: `tmp-${Date.now()}`,
      status: 'in-review',
      added: new Date().toISOString().slice(0, 7),
    };
    setStaging((prev) => [...prev, tmp]);
    try {
      const res = await stagingApi.create({
        ...item,
        project_id: item.project || null, // allow null
      });
      setStaging((prev) =>
        prev.map((s) => (s.id === tmp.id ? { ...s, id: res.id } : s))
      );
      showToast('✓ Added to staging');
    } catch (e) {
      console.error('Add staging error:', e);
      showToast('⚠ Staging save failed');
      // rollback optimistic addition
      setStaging((prev) => prev.filter((s) => s.id !== tmp.id));
    }
  };

  const updateStagingStatus = async (id, status) => {
    const prevItem = staging.find((s) => s.id === id);
    setStaging((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    try {
      await stagingApi.update(id, { status });
    } catch (e) {
      console.error('Update staging status error:', e);
      showToast('Failed to update status');
      if (prevItem) {
        setStaging((prev) => prev.map((s) => (s.id === id ? prevItem : s)));
      }
    }
  };

  const updateStagingProject = async (id, projectId) => {
    const prevItem = staging.find((s) => s.id === id);
    setStaging((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, project_id: projectId, project: projectId } : s
      )
    );
    try {
      await stagingApi.update(id, { project_id: projectId });
    } catch (e) {
      console.error('Update staging project error:', e);
      showToast('Failed to update project');
      if (prevItem) {
        setStaging((prev) => prev.map((s) => (s.id === id ? prevItem : s)));
      }
    }
  };

  const moveToFolder = async (stagingId, folderId, itemOverride) => {
    const item = itemOverride || staging.find((s) => s.id === stagingId);
    if (!item || !hub) return;

    // Optimistic update: set folder_path and filed_at
    setStaging((prev) =>
      prev.map((s) =>
        s.id === stagingId
          ? {
              ...s,
              folder_path: `${folderId}/${item.name}`,
              filed_at: new Date().toISOString(),
            }
          : s
      )
    );

    try {
      const res = await stagingApi.moveToFolder(stagingId, folderId, item.name);

      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== hubId) return p;
          const files = { ...(p.files || {}) };
          const oldPath = `staging/${item.name}`;
          const newPath = res.folder_path;

          if (files[oldPath]) {
            files[newPath] = files[oldPath];
            delete files[oldPath];
          }
          return { ...p, files };
        })
      );

      showToast(`✓ Filed as ${res.folder_path}`);
    } catch (e) {
      setStaging((prev) =>
        prev.map((s) =>
          s.id === stagingId ? { ...s, folder_path: null, filed_at: null } : s
        )
      );
      showToast('⚠ Failed to file item');
    }
  };

  // ── APPROVE & FILE ─────────────────────────────────────────────
  const approveStaging = async (item, folderId, newProjectId) => {
    // Step 1: Update project if needed
    if (newProjectId && newProjectId !== (item.project_id || item.project)) {
      await updateStagingProject(item.id, newProjectId);
      // Update local item reference for subsequent steps (optimistic)
      item = { ...item, project_id: newProjectId, project: newProjectId };
    }

    // Step 2: Update status to approved
    await updateStagingStatus(item.id, 'approved');

    // Step 3: Move to target folder (item may have been updated in state)
    await moveToFolder(item.id, folderId, item);
  };

  return {
    addStaging,
    updateStagingStatus,
    moveToFolder,
    updateStagingProject,
    approveStaging,
    inferTargetFolder,
  };
}
