import { lazy, Suspense, useState, useEffect } from 'react';
import {
  HealthBar,
  BadgeStatus,
  Dots,
  Modal,
  TagPill,
} from '../UI/SmallComponents.jsx';
import ProgressTrends from '../ProgressTrends.jsx';
import WeeklyReviewPanel from '../WeeklyReviewPanel.jsx';
import TrustApprovalPanel from '../TrustApprovalPanel.jsx';
import { renderAIResponse } from '../URILink.jsx';
import TasksPanel from './TasksPanel.jsx';
import Dashboard from '../Dashboard.jsx';
import InnerTabContainer from '../InnerTabContainer.jsx';
import RelExplorerPanel from '../RelExplorerPanel.jsx';
import BulkActionBar from '../BulkActionBar.jsx';
import ProjectGrid from '../ProjectGrid.jsx';
import SmartDumpPanel from '../SmartDumpPanel.jsx';
import SynthesisInboxTab from './SynthesisInboxTab.jsx';
import SmartDumpSettingsTab from './SmartDumpSettingsTab.jsx';

// Lazy-loaded tab components to reduce initial bundle (~100KB)
const AgentManager = lazy(() => import('../AgentManager.jsx'));
const WorkflowRunner = lazy(() => import('../WorkflowRunner.jsx'));
const WorkflowBuilder = lazy(() => import('../WorkflowBuilder.jsx'));
const GitHubIntegration = lazy(() => import('../GitHubIntegration.jsx'));
const ProviderTest = lazy(() => import('../ProviderTest.jsx'));
const ProviderDiagnostics = lazy(() => import('../ProviderDiagnostics.jsx'));
const WorkflowsPage = lazy(() => import('../../pages/WorkflowsPage.jsx'));
import { uriToNavigation, entityURI } from '../../uri.js';
import { getBehavior, getMode, shouldShow } from '../../modeHelper.js';
import {
  C,
  S,
  ITEM_TAGS,
  REVIEW_STATUSES,
  BUIDL_VERSION,
} from '../../utils/constants.js';
import { calcHealth } from '../../utils/projectFactory.js';
import { BOOTSTRAP_STEPS } from '../SkillsWorkflows.jsx';
import {
  token,
  ai,
  tasks as tasksApi,
  ideas as ideasApi,
  tags as tagsApi,
  links as linksApi,
} from '../../api.js';

/**
 * BrainTabsPanel — all mainTab content panels.
 * Accepts a single ctx prop with all required state/callbacks.
 */
export default function BrainTabsPanel({ ctx }) {
  const {
    mainTab,
    projects,
    filteredProjects,
    hub,
    staging,
    ideas,
    areas,
    goals,
    templates,
    tasks,
    tasksLoading,
    userTags = [],
    setUserTags,
    relEntityTags = [],
    setRelEntityTags,
    integrations,
    isMobile,
    areaStats,
    activeAreaFilter,
    setActiveAreaFilter,
    driftFlags,
    driftExpanded,
    setDriftExpanded,
    focusId,
    setFocusId,
    focusP,
    totalIncome,
    activeGoal,
    weeklyTraining,
    currentMode,
    weeklyOutreach,
    todayOutreach,
    modal,
    setModal,
    setMainTab,
    setView,
    // Inner tab state (U1-03)
    workInnerTab,
    setWorkInnerTab,
    automateInnerTab,
    setAutomateInnerTab,
    ideasInnerTab,
    setIdeasInnerTab,
    brainInnerTab,
    setBrainInnerTab,
    settingsInnerTab,
    setSettingsInnerTab,
    setBootstrapWiz,
    setShowImportModal,
    setShowGoalModal,
    setShowTrainingModal,
    setShowOutreachModal,
    showIdeaModal,
    setShowIdeaModal,
    setSessionOn,
    sessionActive,
    hubId,
    newStaging,
    setNewStaging,
    newIdea,
    setNewIdea,
    setIdeas,
    aiIn,
    setAiIn,
    aiOut,
    aiLoad,
    selectedTagId,
    setSelectedTagId,
    projectsById,
    openHub,
    saveFile,
    exportProject,
    updateProject,
    addStaging,
    updateStagingStatus,
    approveStaging,
    openStagingApproval,
    inferTargetFolder,
    addIdea,
    askAI,
    completeTask,
    deleteTask,
    dismissDriftFlag,
    QuickTagRow,
    attachTag,
    detachTag,
    copied,
    briefProj,
    buildCtx,
    buildBrief,
    copy,
    showToast,
    showUndoableToast,
    pendingTrustCount,
    setPendingTrustCount,
    globalPendingReviewCount,
  } = ctx;

  const [showAllTasks, setShowAllTasks] = useState(false);
  const [selectedStagingIds, setSelectedStagingIds] = useState([]);
  const [selectedIdeaIds, setSelectedIdeaIds] = useState([]);

  // Bulk link form state for staging and ideas
  const [stagingLinkFormVisible, setStagingLinkFormVisible] = useState(false);
  const [stagingLinkForm, setStagingLinkForm] = useState({
    targetType: 'project',
    targetId: '',
    relationship: 'related',
  });
  const [ideasLinkFormVisible, setIdeasLinkFormVisible] = useState(false);
  const [ideasLinkForm, setIdeasLinkForm] = useState({
    targetType: 'project',
    targetId: '',
    relationship: 'related',
  });

  // ── STAGING APPROVAL HANDLER ─────────────────────────────────
  const handleApprove = (item) => {
    if (!item.project) {
      // No project assigned — open modal to select
      openStagingApproval(item);
    } else {
      // Has project — auto-approve with inferred folder
      const folderId = inferTargetFolder(item);
      approveStaging(item, folderId);
    }
  };

  // ── PROJECT QUICK ACTIONS HANDLER ─────────────────────────────
  const handleProjectAction = async (action, project) => {
    if (action === 'pause') {
      const newStatus = project.status === 'paused' ? 'active' : 'paused';
      await updateProject(project.id, { status: newStatus });
      showToast(`Project ${newStatus === 'paused' ? 'paused' : 'resumed'}`);
    } else if (action === 'archive') {
      await updateProject(project.id, { status: 'archived' });
      showToast('Project archived');
    }
  };

  // Ensure brainInnerTab always points to a valid tab (handles AI-hide mode changes)
  useEffect(() => {
    const available = [
      ...(getBehavior('ai_coach_tab', currentMode) !== 'hidden'
        ? [{ id: 'ai' }]
        : []),
      { id: 'skills' },
    ];
    if (!available.find((t) => t.id === brainInnerTab)) {
      setBrainInnerTab(available[0]?.id || 'skills');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMode]);

  // Idea modal state (controlled by parent via ctx)
  // const [showIdeaModal, setShowIdeaModal] = useState(false); // removed - using ctx props
  const [editingIdea, setEditingIdea] = useState(null);
  const [ideaForm, setIdeaForm] = useState({
    title: '',
    content: '',
    score: 5,
    tags: ['new'],
    project_id: '',
  });

  // Idea modal handlers
  const openIdeaModal = (idea = null) => {
    if (idea) {
      setEditingIdea(idea);
      setIdeaForm({
        title: idea.title,
        content: idea.content || '',
        score: idea.score,
        tags: idea.tags || ['new'],
        project_id: idea.project_id || '',
      });
    } else {
      setEditingIdea(null);
      setIdeaForm({
        title: '',
        content: '',
        score: 5,
        tags: ['new'],
        project_id: '',
      });
    }
    setShowIdeaModal(true);
  };

  const closeIdeaModal = () => {
    setShowIdeaModal(false);
    setEditingIdea(null);
    setIdeaForm({
      title: '',
      content: '',
      score: 5,
      tags: ['new'],
      project_id: '',
    });
  };

  const handleIdeaSubmit = async () => {
    if (!ideaForm.title.trim()) {
      showToast('⚠ Title required');
      return;
    }
    try {
      if (editingIdea) {
        // Update existing idea
        const updateData = {
          title: ideaForm.title,
          content: ideaForm.content,
          score: ideaForm.score,
          tags: ideaForm.tags,
          project_id: ideaForm.project_id || null,
        };
        await ideasApi.update(editingIdea.id, updateData);
        setIdeas((prev) =>
          prev.map((i) =>
            i.id === editingIdea.id ? { ...i, ...updateData } : i
          )
        );
        showToast('✓ Idea updated');
      } else {
        // Create new idea
        const res = await ideasApi.create({
          title: ideaForm.title,
          content: ideaForm.content,
          score: ideaForm.score,
          tags: ideaForm.tags,
          project_id: ideaForm.project_id || null,
        });
        const newIdea = {
          id: res.id,
          title: ideaForm.title,
          content: ideaForm.content,
          score: ideaForm.score,
          tags: ideaForm.tags,
          project_id: ideaForm.project_id || null,
          added: new Date().toISOString().slice(0, 7),
        };
        setIdeas((prev) => [newIdea, ...prev]);
        showToast('✓ Idea created');
      }
      closeIdeaModal();
    } catch (e) {
      console.error('Idea save error:', e);
      showToast('⚠ Failed to save idea');
    }
  };

  const handleDeleteIdea = async () => {
    if (!editingIdea) return;
    try {
      await ideasApi.delete(editingIdea.id);
      setIdeas((prev) => prev.filter((i) => i.id !== editingIdea.id));
      showToast('✓ Idea deleted');
      closeIdeaModal();
    } catch (e) {
      console.error('Idea delete error:', e);
      showToast('⚠ Failed to delete idea');
    }
  };

  return (
    <>
      {mainTab === 'command' && (
        <Dashboard
          onQuickAction={(action) => {
            switch (action) {
              case 'new-task':
                setShowTaskModal(true);
                break;
              case 'dump':
                setModal('brain-dump');
                break;
              case 'run-workflow':
                setMainTab('automate');
                setAutomateInnerTab('workflows');
                break;
              case 'new-idea':
                setShowIdeaModal(true);
                break;
              case 'new-project':
                setModal('new-project');
                break;
              default:
                break;
            }
          }}
        />
      )}

      {mainTab === 'work' && (
        <InnerTabContainer
          tabs={[
            { id: 'projects', label: 'Projects' },
            { id: 'tasks', label: 'Tasks' },
            {
              id: 'staging',
              label: `Staging (${staging.filter((s) => s.status === 'in-review').length})`,
            },
            { id: 'review', label: 'Weekly Review' },
            {
              id: 'synthesis',
              label: `Synthesis${globalPendingReviewCount > 0 ? ` (${globalPendingReviewCount})` : ''}`,
            },
          ]}
          activeTab={workInnerTab}
          onTabChange={setWorkInnerTab}
        >
          {workInnerTab === 'projects' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  marginBottom: 12,
                  flexWrap: 'wrap',
                }}
              >
                <button
                  style={S.btn('primary')}
                  onClick={() => setModal('new-project')}
                >
                  + New Project
                </button>
                <button
                  style={S.btn('ghost')}
                  onClick={() => setShowImportModal(true)}
                >
                  ⬆ Import
                </button>
              </div>
              <ProjectGrid
                projects={projects.filter((p) => p.status !== 'archived')}
                areas={areas}
                userTags={userTags}
                relEntityTags={relEntityTags}
                attachTag={attachTag}
                detachTag={detachTag}
                isMobile={isMobile}
                onProjectClick={(p) => openHub(p.id)}
                onProjectAction={handleProjectAction}
                onExport={(p) => exportProject(p.id)}
              />
            </div>
          )}

          {workInnerTab === 'tasks' && <TasksPanel ctx={ctx} />}

          {workInnerTab === 'staging' && (
            <div>
              <div style={S.card(false)}>
                <span style={S.label()}>🌀 Stage Something</span>
                <div
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    marginBottom: 8,
                    lineHeight: 1.4,
                  }}
                >
                  Intake across all projects. Items without a project appear
                  here only. Once assigned to a project, they appear in that
                  project's <strong>Review</strong> tab for processing.
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <select
                    style={S.sel}
                    value={newStaging.tag}
                    onChange={(e) =>
                      setNewStaging((s) => ({
                        ...s,
                        tag: e.target.value,
                      }))
                    }
                  >
                    {ITEM_TAGS.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    style={S.sel}
                    value={newStaging.project}
                    onChange={(e) =>
                      setNewStaging((s) => ({
                        ...s,
                        project: e.target.value,
                      }))
                    }
                  >
                    <option value="">No project (intake)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  style={{ ...S.input, marginBottom: 6 }}
                  placeholder="Name or description..."
                  value={newStaging.name}
                  onChange={(e) =>
                    setNewStaging((s) => ({ ...s, name: e.target.value }))
                  }
                />
                <input
                  style={{ ...S.input, marginBottom: 6 }}
                  placeholder="Notes..."
                  value={newStaging.notes}
                  onChange={(e) =>
                    setNewStaging((s) => ({ ...s, notes: e.target.value }))
                  }
                />
                <button
                  style={S.btn('primary')}
                  onClick={() => {
                    if (newStaging.name.trim()) {
                      addStaging(newStaging);
                      setNewStaging({
                        name: '',
                        tag: 'IDEA_',
                        project: projects[0]?.id || '',
                        notes: '',
                      });
                    }
                  }}
                >
                  → Stage It
                </button>
              </div>
              {/* Clarification: Staging shows all items globally; assigned items also appear in project's Review tab */}
              <div
                style={{
                  fontSize: 9,
                  color: C.dim,
                  marginBottom: 12,
                  padding: '6px 10px',
                  background: C.bg,
                  borderRadius: 4,
                  borderLeft: `2px solid ${C.blue}`,
                }}
              >
                <span style={{ color: C.blue, fontWeight: 600 }}>ℹ️ </span>
                This view shows all staging items across every project. Items
                assigned to a project also appear in that project's{' '}
                <strong>Review</strong> tab.
              </div>
              {selectedStagingIds.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <BulkActionBar
                    selectedCount={selectedStagingIds.length}
                    onTagAction={async (tagName) => {
                      const uris = selectedStagingIds.map((id) =>
                        entityURI('staging', id)
                      );
                      const res = await tagsApi.bulk(
                        'attach',
                        tagName,
                        null,
                        uris
                      );
                      const tagId = res.tag_id;
                      const newEntries = selectedStagingIds.map((id) => ({
                        uri: entityURI('staging', id),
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
                        `Tagged ${selectedStagingIds.length} staging items`,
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
                      setSelectedStagingIds([]);
                    }}
                    onLinkAction={() => setStagingLinkFormVisible(true)}
                    onClear={() => setSelectedStagingIds([])}
                  />
                  {stagingLinkFormVisible && (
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
                          value={stagingLinkForm.targetType}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
                              ...f,
                              targetType: e.target.value,
                              targetId: '',
                            }))
                          }
                        >
                          <option value="project">Project</option>
                          <option value="idea">Idea</option>
                          <option value="staging">Staging Item</option>
                          <option value="goal">Goal</option>
                        </select>
                      </div>
                      <div>
                        <span style={S.label()}>Target Entity</span>
                        <select
                          style={S.sel}
                          value={stagingLinkForm.targetId}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
                              ...f,
                              targetId: e.target.value,
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          {stagingLinkForm.targetType === 'project' &&
                            projects
                              .filter((p) => p.id !== hubId)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.emoji} {p.name}
                                </option>
                              ))}
                          {stagingLinkForm.targetType === 'idea' &&
                            ideas.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.title}
                              </option>
                            ))}
                          {stagingLinkForm.targetType === 'staging' &&
                            staging.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          {stagingLinkForm.targetType === 'goal' &&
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
                          value={stagingLinkForm.relationship}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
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
                            stagingLinkForm;
                          if (!targetId) {
                            showToast('Select a target');
                            return;
                          }
                          const linkDefs = selectedStagingIds.map(
                            (sourceId) => ({
                              source_type: 'staging',
                              source_id: sourceId,
                              target_type: targetType,
                              target_id: targetId,
                              relationship,
                            })
                          );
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
                            setSelectedStagingIds([]);
                            setStagingLinkFormVisible(false);
                            setStagingLinkForm({
                              targetType: 'project',
                              targetId: '',
                              relationship: 'related',
                            });
                          } catch (e) {
                            showToast('Link creation failed');
                          }
                        }}
                      >
                        Create {selectedStagingIds.length} Links
                      </button>
                      <button
                        style={S.btn('ghost')}
                        onClick={() => {
                          setStagingLinkFormVisible(false);
                          setStagingLinkForm({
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
              {['in-review', 'approved', 'deferred', 'rejected'].map((sk) => {
                const items = staging.filter((s) => s.status === sk);
                if (!items.length && sk !== 'in-review') return null;
                const sc = REVIEW_STATUSES[sk];
                return (
                  <div key={sk} style={{ marginBottom: 14 }}>
                    <div
                      style={{
                        fontSize: 9,
                        color: sc.color,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        marginBottom: 6,
                      }}
                    >
                      {sc.icon} {sc.label} ({items.length})
                    </div>
                    {!items.length && (
                      <div style={{ fontSize: 9, color: C.dim }}>
                        Nothing here.
                      </div>
                    )}
                    {items.map((item) => {
                      const proj = projects.find((p) => p.id === item.project);
                      const isc = REVIEW_STATUSES[item.status];
                      return (
                        <div
                          key={item.id}
                          style={{
                            background: C.surface,
                            border: `1px solid ${isc.color}22`,
                            borderLeft: `3px solid ${isc.color}`,
                            borderRadius: '0 5px 5px 0',
                            padding: '8px 13px',
                            marginBottom: 5,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={selectedStagingIds.includes(item.id)}
                            onChange={(e) => {
                              e.stopPropagation();
                              setSelectedStagingIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id]
                              );
                            }}
                            style={{ accentColor: C.blue }}
                          />
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 5,
                              marginBottom: 3,
                            }}
                          >
                            <div>
                              <span
                                style={{
                                  fontSize: 9,
                                  background: C.border,
                                  padding: '1px 5px',
                                  borderRadius: 3,
                                  marginRight: 6,
                                }}
                              >
                                {item.tag}
                              </span>
                              <span style={{ fontSize: 11 }}>{item.name}</span>
                            </div>
                            <span style={{ fontSize: 8, color: C.muted }}>
                              {proj?.emoji} {proj?.name} · {item.added}
                            </span>
                          </div>
                          {item.notes && (
                            <div
                              style={{
                                fontSize: 9,
                                color: C.muted,
                                marginBottom: 5,
                              }}
                            >
                              {item.notes}
                            </div>
                          )}
                          <div
                            style={{ fontSize: 8, color: C.dim, marginTop: 2 }}
                          >
                            🧠 brain://{item.project_id}/staging/{item.name}
                          </div>
                          <QuickTagRow
                            entityType="staging"
                            entityId={item.id}
                            userTags={userTags}
                            relEntityTags={relEntityTags}
                            attachTag={attachTag}
                            detachTag={detachTag}
                          />
                          <div
                            style={{ display: 'flex', gap: 4, marginTop: 4 }}
                          >
                            {['approved', 'rejected', 'deferred']
                              .filter((s) => s !== sk)
                              .map((s) => (
                                <button
                                  key={s}
                                  style={{
                                    ...S.btn(
                                      s === 'approved'
                                        ? 'success'
                                        : s === 'rejected'
                                          ? 'danger'
                                          : 'ghost'
                                    ),
                                    padding: '2px 7px',
                                    fontSize: 8,
                                  }}
                                  onClick={() =>
                                    s === 'approved'
                                      ? handleApprove(item)
                                      : updateStagingStatus(item.id, s)
                                  }
                                >
                                  {REVIEW_STATUSES[s].icon} {s}
                                </button>
                              ))}
                            <button
                              style={{
                                ...S.btn('ghost'),
                                padding: '2px 7px',
                                fontSize: 8,
                              }}
                              onClick={() => openHub(item.project)}
                            >
                              🗂 Hub
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {workInnerTab === 'review' && (
            <WeeklyReviewPanel
              token={token.get()}
              onAskAI={async (prompt) => {
                const d = await ai.ask(prompt);
                return d.content?.map((b) => b.text || '').join('') || '';
              }}
            />
          )}

          {workInnerTab === 'synthesis' && (
            <Suspense
              fallback={
                <div style={{ padding: 20, color: C.dim }}>
                  Loading Synthesis Inbox...
                </div>
              }
            >
              <SynthesisInboxTab />
            </Suspense>
          )}

          {workInnerTab === 'tasks' && <TasksPanel ctx={ctx} />}

          {workInnerTab === 'staging' && (
            <div>
              <div style={S.card(false)}>
                <span style={S.label()}>🌀 Stage Something</span>
                <div
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    marginBottom: 8,
                    lineHeight: 1.4,
                  }}
                >
                  Intake across all projects. Items without a project appear
                  here only. Once assigned to a project, they appear in that
                  project's <strong>Review</strong> tab for processing.
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <select
                    style={S.sel}
                    value={newStaging.tag}
                    onChange={(e) =>
                      setNewStaging((s) => ({ ...s, tag: e.target.value }))
                    }
                  >
                    {ITEM_TAGS.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    style={S.sel}
                    value={newStaging.project}
                    onChange={(e) =>
                      setNewStaging((s) => ({
                        ...s,
                        project: e.target.value,
                      }))
                    }
                  >
                    <option value="">No project (intake)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  style={{ ...S.input, marginBottom: 6 }}
                  placeholder="Name or description..."
                  value={newStaging.name}
                  onChange={(e) =>
                    setNewStaging((s) => ({ ...s, name: e.target.value }))
                  }
                />
                <input
                  style={{ ...S.input, marginBottom: 6 }}
                  placeholder="Notes..."
                  value={newStaging.notes}
                  onChange={(e) =>
                    setNewStaging((s) => ({ ...s, notes: e.target.value }))
                  }
                />
                <button
                  style={S.btn('primary')}
                  onClick={() => {
                    if (newStaging.name.trim()) {
                      addStaging(newStaging);
                      setNewStaging({
                        name: '',
                        tag: 'IDEA_',
                        project: projects[0]?.id || '',
                        notes: '',
                      });
                    }
                  }}
                >
                  → Stage It
                </button>
              </div>
              {/* Clarification: Staging shows all items globally; assigned items also appear in project's Review tab */}
              <div
                style={{
                  fontSize: 9,
                  color: C.dim,
                  marginBottom: 12,
                  padding: '6px 10px',
                  background: C.bg,
                  borderRadius: 4,
                  borderLeft: `2px solid ${C.blue}`,
                }}
              >
                <span style={{ color: C.blue, fontWeight: 600 }}>ℹ️ </span>
                This view shows all staging items across every project. Items
                assigned to a project also appear in that project's{' '}
                <strong>Review</strong> tab.
              </div>
              {/* Bulk Action Bar for staging */}
              {selectedStagingIds.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <BulkActionBar
                    selectedCount={selectedStagingIds.length}
                    onTagAction={async (tagName) => {
                      const uris = selectedStagingIds.map((id) =>
                        entityURI('staging', id)
                      );
                      const res = await tagsApi.bulk(
                        'attach',
                        tagName,
                        null,
                        uris
                      );
                      const tagId = res.tag_id;
                      const newEntries = selectedStagingIds.map((id) => ({
                        uri: entityURI('staging', id),
                        tag: tagName,
                        tag_id: tagId,
                        color: '#3b82f6',
                      }));
                      setRelEntityTags((prev) => [...prev, ...newEntries]);
                      // Update userTags if this tag is new
                      setUserTags((prev) =>
                        prev.find((t) => t.name === tagName)
                          ? prev
                          : [
                              ...prev,
                              { id: tagId, name: tagName, color: '#3b82f6' },
                            ]
                      );
                      showUndoableToast(
                        `Tagged ${selectedStagingIds.length} staging items`,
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
                      setSelectedStagingIds([]);
                    }}
                    onLinkAction={() => setStagingLinkFormVisible(true)}
                    onClear={() => setSelectedStagingIds([])}
                  />
                  {stagingLinkFormVisible && (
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
                          value={stagingLinkForm.targetType}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
                              ...f,
                              targetType: e.target.value,
                              targetId: '',
                            }))
                          }
                        >
                          <option value="project">Project</option>
                          <option value="idea">Idea</option>
                          <option value="staging">Staging Item</option>
                          <option value="goal">Goal</option>
                        </select>
                      </div>
                      <div>
                        <span style={S.label()}>Target Entity</span>
                        <select
                          style={S.sel}
                          value={stagingLinkForm.targetId}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
                              ...f,
                              targetId: e.target.value,
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          {stagingLinkForm.targetType === 'project' &&
                            projects
                              .filter((p) => p.id !== hubId)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.emoji} {p.name}
                                </option>
                              ))}
                          {stagingLinkForm.targetType === 'idea' &&
                            ideas.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.title}
                              </option>
                            ))}
                          {stagingLinkForm.targetType === 'staging' &&
                            staging.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          {stagingLinkForm.targetType === 'goal' &&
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
                          value={stagingLinkForm.relationship}
                          onChange={(e) =>
                            setStagingLinkForm((f) => ({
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
                            stagingLinkForm;
                          if (!targetId) {
                            showToast('Select a target');
                            return;
                          }
                          const linkDefs = selectedStagingIds.map(
                            (sourceId) => ({
                              source_type: 'staging',
                              source_id: sourceId,
                              target_type: targetType,
                              target_id: targetId,
                              relationship,
                            })
                          );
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
                            setSelectedStagingIds([]);
                            setStagingLinkFormVisible(false);
                            setStagingLinkForm({
                              targetType: 'project',
                              targetId: '',
                              relationship: 'related',
                            });
                          } catch (e) {
                            showToast('Link creation failed');
                          }
                        }}
                      >
                        Create {selectedStagingIds.length} Links
                      </button>
                      <button
                        style={S.btn('ghost')}
                        onClick={() => {
                          setStagingLinkFormVisible(false);
                          setStagingLinkForm({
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
              {['in-review', 'approved', 'deferred', 'rejected'].map((sk) => {
                const items = staging.filter((s) => s.status === sk);
                if (!items.length && sk !== 'in-review') return null;
                const sc = REVIEW_STATUSES[sk];
                return (
                  <div key={sk} style={{ marginBottom: 14 }}>
                    <div
                      style={{
                        fontSize: 9,
                        color: sc.color,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        marginBottom: 6,
                      }}
                    >
                      {sc.icon} {sc.label} ({items.length})
                    </div>
                    {!items.length && (
                      <div style={{ fontSize: 9, color: C.dim }}>
                        Nothing here.
                      </div>
                    )}
                    {items.map((item) => {
                      const proj = projects.find((p) => p.id === item.project);
                      const isc = REVIEW_STATUSES[item.status];
                      return (
                        <div
                          key={item.id}
                          style={{
                            background: C.surface,
                            border: `1px solid ${isc.color}22`,
                            borderLeft: `3px solid ${isc.color}`,
                            borderRadius: '0 5px 5px 0',
                            padding: '8px 13px',
                            marginBottom: 5,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={selectedStagingIds.includes(item.id)}
                            onChange={(e) => {
                              e.stopPropagation();
                              setSelectedStagingIds((prev) =>
                                prev.includes(item.id)
                                  ? prev.filter((id) => id !== item.id)
                                  : [...prev, item.id]
                              );
                            }}
                            style={{ accentColor: C.blue }}
                          />
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 5,
                              marginBottom: 3,
                            }}
                          >
                            <div>
                              <span
                                style={{
                                  fontSize: 9,
                                  background: C.border,
                                  padding: '1px 5px',
                                  borderRadius: 3,
                                  marginRight: 6,
                                }}
                              >
                                {item.tag}
                              </span>
                              <span style={{ fontSize: 11 }}>{item.name}</span>
                            </div>
                            <span style={{ fontSize: 8, color: C.muted }}>
                              {proj?.emoji} {proj?.name} · {item.added}
                            </span>
                          </div>
                          {item.notes && (
                            <div
                              style={{
                                fontSize: 9,
                                color: C.muted,
                                marginBottom: 5,
                              }}
                            >
                              {item.notes}
                            </div>
                          )}
                          <div
                            style={{ fontSize: 8, color: C.dim, marginTop: 2 }}
                          >
                            🧠 brain://{item.project_id}/staging/{item.name}
                          </div>
                          <QuickTagRow
                            entityType="staging"
                            entityId={item.id}
                            userTags={userTags}
                            relEntityTags={relEntityTags}
                            attachTag={attachTag}
                            detachTag={detachTag}
                          />
                          <div
                            style={{ display: 'flex', gap: 4, marginTop: 4 }}
                          >
                            {['approved', 'rejected', 'deferred']
                              .filter((s) => s !== sk)
                              .map((s) => (
                                <button
                                  key={s}
                                  style={{
                                    ...S.btn(
                                      s === 'approved'
                                        ? 'success'
                                        : s === 'rejected'
                                          ? 'danger'
                                          : 'ghost'
                                    ),
                                    padding: '2px 7px',
                                    fontSize: 8,
                                  }}
                                  onClick={() =>
                                    s === 'approved'
                                      ? handleApprove(item)
                                      : updateStagingStatus(item.id, s)
                                  }
                                >
                                  {REVIEW_STATUSES[s].icon} {s}
                                </button>
                              ))}
                            <button
                              style={{
                                ...S.btn('ghost'),
                                padding: '2px 7px',
                                fontSize: 8,
                              }}
                              onClick={() => openHub(item.project)}
                            >
                              🗂 Hub
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {workInnerTab === 'review' && (
            <WeeklyReviewPanel
              token={token.get()}
              onAskAI={async (prompt) => {
                const d = await ai.ask(prompt);
                return d.content?.map((b) => b.text || '').join('') || '';
              }}
            />
          )}
        </InnerTabContainer>
      )}

      {mainTab === 'automate' && (
        <InnerTabContainer
          tabs={[
            { id: 'workflows', label: 'Workflows' },
            { id: 'instances', label: 'Instances' },
            { id: 'builder', label: 'Builder' },
            {
              id: 'approvals',
              label: 'Approvals',
              badge: pendingTrustCount > 0 ? pendingTrustCount : undefined,
            },
          ]}
          activeTab={automateInnerTab}
          onTabChange={setAutomateInnerTab}
        >
          {automateInnerTab === 'workflows' && (
            <div style={{ height: 'calc(100vh - 200px)' }}>
              <Suspense
                fallback={
                  <div style={{ padding: 20, color: '#64748b' }}>
                    Loading workflows...
                  </div>
                }
              >
                <WorkflowRunner
                  projectId={focusId}
                  project={projects.find((p) => p.id === focusId)}
                  agents={[]}
                />
              </Suspense>
            </div>
          )}

          {automateInnerTab === 'instances' && (
            <div>
              <div
                style={{
                  padding: '12px 16px',
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                <span
                  style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}
                >
                  Workflow Instances
                </span>
              </div>
              <Suspense
                fallback={
                  <div style={{ padding: 20, color: '#64748b' }}>
                    Loading...
                  </div>
                }
              >
                <WorkflowsPage />
              </Suspense>
            </div>
          )}

          {automateInnerTab === 'builder' && (
            <div style={{ height: 'calc(100vh - 200px)' }}>
              <Suspense
                fallback={
                  <div style={{ padding: 20, color: '#64748b' }}>
                    Loading workflow builder...
                  </div>
                }
              >
                <WorkflowBuilder
                  projectId={focusId}
                  project={projects.find((p) => p.id === focusId)}
                  agents={[]}
                />
              </Suspense>
            </div>
          )}

          {automateInnerTab === 'approvals' && (
            <TrustApprovalPanel
              token={token.get()}
              onFileClick={(filePath) => {
                const projectId = hubId || projects[0]?.id;
                if (projectId) {
                  openHub(projectId, filePath);
                }
              }}
              onNavigateToProject={(projectId, filePath) => {
                openHub(projectId, filePath);
              }}
            />
          )}
        </InnerTabContainer>
      )}

      {mainTab === 'ideas' && (
        <InnerTabContainer
          tabs={[
            { id: 'ideas', label: 'Ideas' },
            { id: 'tags', label: 'Tags' },
          ]}
          activeTab={ideasInnerTab}
          onTabChange={setIdeasInnerTab}
        >
          {ideasInnerTab === 'ideas' && (
            <div>
              <div style={S.card(false)}>
                <span style={S.label()}>💡 Bank an Idea</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    style={S.input}
                    value={newIdea}
                    onChange={(e) => setNewIdea(e.target.value)}
                    placeholder="Describe it..."
                    onKeyDown={(e) => e.key === 'Enter' && addIdea(newIdea)}
                  />
                  <button
                    style={S.btn('primary')}
                    onClick={() => addIdea(newIdea)}
                  >
                    Bank It
                  </button>
                </div>
                <div style={{ fontSize: 8, color: C.dim, marginTop: 4 }}>
                  Ideas ≠ projects. Bank now. Promote only when P1–P3 have
                  revenue.
                </div>
              </div>
              {/* Bulk Action Bar for ideas */}
              {selectedIdeaIds.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <BulkActionBar
                    selectedCount={selectedIdeaIds.length}
                    onTagAction={async (tagName) => {
                      const uris = selectedIdeaIds.map((id) =>
                        entityURI('idea', id)
                      );
                      const res = await tagsApi.bulk(
                        'attach',
                        tagName,
                        null,
                        uris
                      );
                      const tagId = res.tag_id;
                      const newEntries = selectedIdeaIds.map((id) => ({
                        uri: entityURI('idea', id),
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
                        `Tagged ${selectedIdeaIds.length} ideas`,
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
                      setSelectedIdeaIds([]);
                    }}
                    onLinkAction={() => setIdeasLinkFormVisible(true)}
                    onClear={() => setSelectedIdeaIds([])}
                  />
                  {ideasLinkFormVisible && (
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
                          value={ideasLinkForm.targetType}
                          onChange={(e) =>
                            setIdeasLinkForm((f) => ({
                              ...f,
                              targetType: e.target.value,
                              targetId: '',
                            }))
                          }
                        >
                          <option value="project">Project</option>
                          <option value="idea">Idea</option>
                          <option value="staging">Staging Item</option>
                          <option value="goal">Goal</option>
                        </select>
                      </div>
                      <div>
                        <span style={S.label()}>Target Entity</span>
                        <select
                          style={S.sel}
                          value={ideasLinkForm.targetId}
                          onChange={(e) =>
                            setIdeasLinkForm((f) => ({
                              ...f,
                              targetId: e.target.value,
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          {ideasLinkForm.targetType === 'project' &&
                            projects
                              .filter((p) => true) // no hubId exclusion needed maybe
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.emoji} {p.name}
                                </option>
                              ))}
                          {ideasLinkForm.targetType === 'idea' &&
                            ideas.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.title}
                              </option>
                            ))}
                          {ideasLinkForm.targetType === 'staging' &&
                            staging.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          {ideasLinkForm.targetType === 'goal' &&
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
                          value={ideasLinkForm.relationship}
                          onChange={(e) =>
                            setIdeasLinkForm((f) => ({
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
                            ideasLinkForm;
                          if (!targetId) {
                            showToast('Select a target');
                            return;
                          }
                          const linkDefs = selectedIdeaIds.map((sourceId) => ({
                            source_type: 'idea',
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
                            setSelectedIdeaIds([]);
                            setIdeasLinkFormVisible(false);
                            setIdeasLinkForm({
                              targetType: 'project',
                              targetId: '',
                              relationship: 'related',
                            });
                          } catch (e) {
                            showToast('Link creation failed');
                          }
                        }}
                      >
                        Create {selectedIdeaIds.length} Links
                      </button>
                      <button
                        style={S.btn('ghost')}
                        onClick={() => {
                          setIdeasLinkFormVisible(false);
                          setIdeasLinkForm({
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
              {ideas.map((idea) => (
                <div
                  key={idea.id}
                  style={{
                    ...S.card(false),
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedIdeaIds.includes(idea.id)}
                    onChange={(e) => {
                      e.stopPropagation();
                      setSelectedIdeaIds((prev) =>
                        prev.includes(idea.id)
                          ? prev.filter((id) => id !== idea.id)
                          : [...prev, idea.id]
                      );
                    }}
                    style={{ accentColor: C.blue }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, color: C.text }}>
                      {idea.title}
                    </div>
                    <div style={{ fontSize: 9, color: C.dim, marginTop: 2 }}>
                      {idea.project_id ? (
                        <span>
                          {(() => {
                            const proj = projects.find(
                              (p) => p.id === idea.project_id
                            );
                            return proj
                              ? `${proj.emoji} ${proj.name}`
                              : 'Unassigned';
                          })()}
                        </span>
                      ) : (
                        <span style={{ fontStyle: 'italic' }}>Unassigned</span>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: 3,
                        marginTop: 3,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      {/* Display tags from idea.tags */}
                      {idea.tags && idea.tags.length > 0
                        ? idea.tags.map((tag, idx) => (
                            <TagPill
                              key={idx}
                              tag={{
                                id: `${idea.id}-${tag}`,
                                name: tag,
                                color: C.blue,
                              }}
                            />
                          ))
                        : null}
                      <button
                        style={{
                          fontSize: 8,
                          color: C.dim,
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          padding: 0,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openIdeaModal(idea);
                        }}
                        title="Open idea details"
                      >
                        🧠 brain://rel/{idea.id.slice(0, 8)}...
                      </button>
                      <span
                        style={{
                          fontSize: 8,
                          padding: '1px 5px',
                          borderRadius: 8,
                          background: C.border,
                          color: C.muted,
                        }}
                      >
                        {idea.added}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 12,
                        padding: '2px 6px',
                        opacity: 0.7,
                      }}
                      onClick={() => {
                        const proj = idea.project_id || focusId;
                        if (!proj) {
                          showToast('⚠ No project: focus a project first');
                          return;
                        }
                        addStaging({
                          name: idea.title,
                          project: proj,
                          tag: 'IDEA_',
                        });
                        showToast('✓ Promoted to Staging');
                      }}
                      title="Promote to Staging"
                    >
                      ⤏
                    </button>
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 12,
                        padding: '2px 6px',
                        opacity: 0.6,
                      }}
                      onClick={() => openIdeaModal(idea)}
                      title="Edit idea"
                    >
                      ✏️
                    </button>
                    <button
                      style={{
                        ...S.btn('ghost'),
                        fontSize: 12,
                        padding: '2px 6px',
                        opacity: 0.6,
                      }}
                      onClick={() => {
                        setEditingIdea(idea);
                        if (confirm('Delete this idea?')) {
                          handleDeleteIdea();
                        }
                      }}
                      title="Delete idea"
                    >
                      🗑
                    </button>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color:
                          idea.score >= 7
                            ? C.green
                            : idea.score >= 5
                              ? C.amber
                              : C.red,
                      }}
                    >
                      {idea.score}/10
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {ideasInnerTab === 'tags' && (
            <div>
              <div style={S.card(false)}>
                <span style={S.label()}>🏷 Tag Cloud</span>
                {userTags.length === 0 ? (
                  <div style={{ fontSize: 10, color: C.dim, padding: '8px 0' }}>
                    No tags yet. Tag a project, idea, staging item, or file to
                    get started.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      marginTop: 6,
                    }}
                  >
                    {userTags.map((t) => {
                      const count = relEntityTags.filter(
                        (et) => et.tag_id === t.id
                      ).length;
                      const isSel = selectedTagId === t.id;
                      return (
                        <span
                          key={t.id}
                          onClick={() => setSelectedTagId(isSel ? null : t.id)}
                          style={{
                            padding: '3px 10px',
                            borderRadius: 12,
                            border: `1px solid ${isSel ? t.color || C.blue : C.border}`,
                            background: isSel
                              ? (t.color || C.blue) + '22'
                              : 'transparent',
                            color: t.color || C.blue,
                            fontSize: 10,
                            cursor: 'pointer',
                            userSelect: 'none',
                          }}
                        >
                          {t.name}{' '}
                          <span style={{ fontSize: 8, color: C.muted }}>
                            {count}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
              {selectedTagId &&
                (() => {
                  const tag = userTags.find((t) => t.id === selectedTagId);
                  if (!tag) return null;
                  const matches = relEntityTags.filter(
                    (et) => et.tag_id === selectedTagId
                  );
                  const byType = {};
                  matches.forEach((et) => {
                    let type, id;
                    if (et.uri && et.uri.startsWith('brain://')) {
                      const parts = et.uri.replace('brain://', '').split('/');
                      type = parts[0];
                      id = parts[1] || '';
                    } else if (et.uri && et.uri.includes(':')) {
                      const [t, ...rest] = et.uri.split(':');
                      type = t;
                      id = rest.join('');
                    } else {
                      return;
                    }
                    if (!byType[type]) byType[type] = [];
                    byType[type].push({ ...et, parsedId: id });
                  });
                  const TYPE_LABELS = {
                    project: 'Projects',
                    idea: 'Ideas',
                    staging: 'Staging',
                    goal: 'Goals',
                    area: 'Areas',
                    task: 'Tasks',
                    file: 'Files',
                  };
                  const renderEntity = (type, et) => {
                    if (type === 'project') {
                      const p = projects.find(
                        (p) =>
                          String(p.id) === String(et.parsedId) ||
                          et.uri.includes(p.id)
                      );
                      if (!p) return null;
                      return (
                        <div
                          key={et.uri}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '4px 8px',
                            background: C.surface,
                            marginBottom: 4,
                            borderRadius: 4,
                          }}
                        >
                          <span style={{ fontSize: 10 }}>
                            {p.emoji} {p.name}
                          </span>
                        </div>
                      );
                    }
                    if (type === 'idea') {
                      const idea = ideas.find((i) => i.id === et.parsedId);
                      if (!idea) return null;
                      return (
                        <div
                          key={et.uri}
                          style={{ padding: '4px 8px', fontSize: 10 }}
                        >
                          💡 {idea.title}
                        </div>
                      );
                    }
                    if (type === 'staging') {
                      const s = staging.find((i) => i.id === et.parsedId);
                      if (!s) return null;
                      return (
                        <div
                          key={et.uri}
                          style={{ padding: '4px 8px', fontSize: 10 }}
                        >
                          🌀 {s.name}
                        </div>
                      );
                    }
                    if (type === 'task') {
                      const task = tasks.find((t) => t.id === et.parsedId);
                      if (!task) return null;
                      return (
                        <div
                          key={et.uri}
                          style={{ padding: '4px 8px', fontSize: 10 }}
                        >
                          ✅ {task.title}
                        </div>
                      );
                    }
                    return null;
                  };
                  return (
                    <div style={S.card(false)}>
                      <span style={S.label()}>
                        All entities tagged{' '}
                        <span style={{ color: tag.color || C.blue }}>
                          {tag.name}
                        </span>{' '}
                        ({matches.length})
                      </span>
                      {matches.length === 0 && (
                        <div
                          style={{ fontSize: 10, color: C.dim, marginTop: 8 }}
                        >
                          No entities tagged with this yet.
                        </div>
                      )}
                      {['project', 'idea', 'staging', 'task']
                        .filter(
                          (type) => byType[type] && byType[type].length > 0
                        )
                        .map((type) => (
                          <div key={type} style={{ marginBottom: 12 }}>
                            <div
                              style={{
                                fontSize: 8,
                                color: C.dim,
                                textTransform: 'uppercase',
                                letterSpacing: '0.1em',
                                marginBottom: 4,
                              }}
                            >
                              {TYPE_LABELS[type]} ({byType[type].length})
                            </div>
                            {byType[type].map((et) => renderEntity(type, et))}
                          </div>
                        ))}
                    </div>
                  );
                })()}
            </div>
          )}
        </InnerTabContainer>
      )}

      {mainTab === 'brain' && (
        <InnerTabContainer
          tabs={[
            ...(getBehavior('ai_coach_tab', currentMode) !== 'hidden'
              ? [{ id: 'ai', label: 'AI Coach' }]
              : []),
            { id: 'skills', label: 'Skills' },
            { id: 'graph', label: 'Graph Explorer' },
          ]}
          activeTab={brainInnerTab}
          onTabChange={setBrainInnerTab}
        >
          {brainInnerTab === 'ai' && (
            <div>
              <div style={S.card(false)}>
                <span style={S.label()}>💬 AI Coach</span>
                {getBehavior('ai_coach_tab', currentMode) === 'full' && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 5,
                      flexWrap: 'wrap',
                      marginBottom: 10,
                    }}
                  >
                    {[
                      'What should I work on today?',
                      'Where am I looping?',
                      'Thailand income path?',
                      'Triage staging',
                      'Rank by revenue potential',
                      'Which project is dying?',
                    ].map((p) => (
                      <button
                        key={p}
                        style={S.btn('ghost')}
                        onClick={() => askAI(p)}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  style={S.input}
                  value={aiIn}
                  placeholder="Ask anything..."
                  onChange={(e) => setAiIn(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && aiIn.trim()) {
                      askAI(aiIn);
                      setAiIn('');
                    }
                  }}
                />
                <button
                  style={S.btn('primary')}
                  onClick={() => {
                    if (aiIn.trim()) {
                      askAI(aiIn);
                      setAiIn('');
                    }
                  }}
                  disabled={aiLoad}
                >
                  Ask
                </button>
              </div>
            </div>
          )}

          {brainInnerTab === 'skills' && (
            <div style={{ height: 'calc(100vh - 200px)' }}>
              <Suspense
                fallback={
                  <div style={{ padding: 20, color: '#64748b' }}>
                    Loading agents...
                  </div>
                }
              >
                <AgentManager
                  projectId={hubId}
                  projectFiles={hub?.files}
                  onSaveAgent={async (agentId, content) => {
                    // Save custom agent to project files
                    if (hubId) {
                      await saveFile(hubId, `agents/${agentId}.md`, content);
                      showToast(`✓ Agent ${agentId} created`);
                    }
                  }}
                />
              </Suspense>
            </div>
          )}

          {brainInnerTab === 'graph' && (
            <div>
              <Suspense
                fallback={
                  <div style={{ padding: 20, color: '#64748b' }}>
                    Loading REL Explorer...
                  </div>
                }
              >
                <RelExplorerPanel ctx={ctx} />
              </Suspense>
            </div>
          )}
        </InnerTabContainer>
      )}

       {mainTab === 'settings' && (
         <InnerTabContainer
           tabs={[
             { id: 'integrations', label: 'Integrations' },
             { id: 'diagnostics', label: 'Diagnostics' },
             { id: 'provider-test', label: 'Provider Test' },
             { id: 'smart-dump', label: 'Smart Dump' },
             { id: 'export', label: 'Export' },
           ]}
           activeTab={settingsInnerTab}
           onTabChange={setSettingsInnerTab}
         >
          {settingsInnerTab === 'integrations' && (
            <Suspense
              fallback={
                <div style={{ padding: 20, color: '#64748b' }}>
                  Loading integrations...
                </div>
              }
            >
              <GitHubIntegration projects={projects} isMobile={isMobile} />
            </Suspense>
          )}

          {settingsInnerTab === 'diagnostics' && (
            <Suspense
              fallback={
                <div style={{ padding: 20, color: '#64748b' }}>
                  Loading diagnostics...
                </div>
              }
            >
              <ProviderDiagnostics />
            </Suspense>
          )}

           {settingsInnerTab === 'provider-test' && (
             <Suspense
               fallback={
                 <div style={{ padding: 20, color: '#64748b' }}>
                   Loading provider test...
                 </div>
               }
             >
               <ProviderTest />
             </Suspense>
           )}

           {settingsInnerTab === 'smart-dump' && (
             <SmartDumpSettingsTab />
           )}

           {settingsInnerTab === 'export' && (
             <div>
               <div style={S.card(true)}>
                 <span style={S.label()}>📤 Agent Context + Exports</span>
                 ... (rest of export block) ...
               </div>
             </div>
           )}
        </InnerTabContainer>
      )}
    </>
  );
}
