import { lazy, Suspense, useState } from 'react';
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
import Dashboard from '../Dashboard.jsx';

// Lazy-loaded tab components to reduce initial bundle (~100KB)
const AgentManager = lazy(() => import('../AgentManager.jsx'));
const WorkflowRunner = lazy(() => import('../WorkflowRunner.jsx'));
const WorkflowBuilder = lazy(() => import('../WorkflowBuilder.jsx'));
const GitHubIntegration = lazy(() => import('../GitHubIntegration.jsx'));
const ProviderTest = lazy(() => import('../ProviderTest.jsx'));
const ProviderDiagnostics = lazy(() => import('../ProviderDiagnostics.jsx'));
const WorkflowsPage = lazy(() => import('../../pages/WorkflowsPage.jsx'));
import { uriToNavigation } from '../../uri.js';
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
import { token, ai, tasks as tasksApi, ideas as ideasApi } from '../../api.js';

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
    relEntityTags = [],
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
    setBootstrapWiz,
    setShowImportModal,
    setShowGoalModal,
    setShowTrainingModal,
    setShowOutreachModal,
    setShowTaskModal,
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
    addStaging,
    updateStagingStatus,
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
  } = ctx;

  const [showAllTasks, setShowAllTasks] = useState(false);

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
                setMainTab('tasks');
                setShowTaskModal(true);
                break;
              case 'capture':
                setMainTab('projects');
                break;
              case 'session':
                setMainTab('review');
                break;
              case 'dump':
                setMainTab('staging');
                showToast(
                  'Dump parser UI coming in Smart Dump Reconciliation phase'
                );
                break;
              case 'note':
                setMainTab('skills');
                break;
              case 'settings':
                setMainTab('settings');
                break;
              default:
                break;
            }
          }}
        />
      )}

      {mainTab === 'projects' && (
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
          {projects.map((p) => (
            <div key={p.id} style={S.card(false)}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: 18 }}>{p.emoji}</span>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#f1f5f9',
                      }}
                    >
                      {p.name}
                    </div>
                    <div style={{ fontSize: 8, color: C.muted }}>
                      {p.phase} · #{p.priority} · {p.lastTouched}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: 5,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <HealthBar score={p.health} />
                  <Dots n={p.momentum} />
                  <BadgeStatus status={p.status} />
                  <button
                    style={{ ...S.btn('success'), fontSize: 9 }}
                    onClick={() => openHub(p.id)}
                  >
                    🗂 Hub
                  </button>
                  <button
                    style={{ ...S.btn('ghost'), fontSize: 9 }}
                    onClick={() => exportProject(p.id)}
                  >
                    ⬇
                  </button>
                </div>
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: C.muted,
                  lineHeight: 1.5,
                  marginBottom: 4,
                }}
              >
                {p.desc}
              </div>
              <div style={{ fontSize: 10, color: C.green }}>
                → {p.nextAction}
              </div>
              <div style={{ fontSize: 8, color: C.dim, marginTop: 2 }}>
                🧠 brain://{p.id}
              </div>
              <QuickTagRow
                entityType="project"
                entityId={p.id}
                userTags={userTags}
                relEntityTags={relEntityTags}
                attachTag={attachTag}
                detachTag={detachTag}
              />
            </div>
          ))}
          {projects.length === 0 && (
            <div
              style={{
                fontSize: 11,
                color: C.dim,
                textAlign: 'center',
                padding: '40px 0',
              }}
            >
              No projects yet. Create your first one above.
            </div>
          )}
        </div>
      )}

      {mainTab === 'bootstrap' && (
        <div>
          <div style={{ ...S.card(true, C.green), marginBottom: 10 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <span style={S.label(C.green)}>
                  🚀 Agent Bootstrap Protocol
                </span>
                <div
                  style={{
                    fontSize: 11,
                    color: C.text,
                    lineHeight: 1.8,
                    maxWidth: 560,
                  }}
                >
                  Spin up a new project with agent control baked in from day
                  one. Generates a Bootstrap Brief + ready-to-paste agent
                  prompts, all saved to your database.
                </div>
              </div>
              <button
                style={{
                  ...S.btn('success'),
                  fontSize: 11,
                  padding: '8px 16px',
                }}
                onClick={() => setModal('new-project')}
              >
                + New Project → Bootstrap
              </button>
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile
                ? '1fr'
                : 'repeat(auto-fill,minmax(180px,1fr))',
              gap: 8,
              marginBottom: 14,
            }}
          >
            {BOOTSTRAP_STEPS.map((s, i) => (
              <div
                key={s.id}
                style={{
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 6,
                  padding: '10px 12px',
                }}
              >
                <div style={{ fontSize: 16, marginBottom: 4 }}>{s.icon}</div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontSize: 9, color: C.dim, fontWeight: 700 }}>
                    STEP {i + 1}
                  </span>
                  {s.agent ? (
                    <span style={S.badge(C.blue2)}>{s.agent}</span>
                  ) : (
                    <span style={S.badge(C.amber)}>YOU</span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: '#e2e8f0',
                    fontWeight: 600,
                    marginBottom: 4,
                  }}
                >
                  {s.label}
                </div>
                <div style={{ fontSize: 9, color: C.muted, lineHeight: 1.6 }}>
                  {s.desc}
                </div>
              </div>
            ))}
          </div>
          {projects.map((p) => {
            const bf = p.files || {};
            const briefExists = !!bf['project-artifacts/BOOTSTRAP_BRIEF.md'];
            const stratDone = !!bf['project-artifacts/STRATEGY_OUTPUT.md'];
            const devDone = !!bf['code-modules/DEV_BRIEF.md'];
            const steps = [
              { label: 'Brief', done: briefExists },
              { label: 'Strategy', done: stratDone },
              { label: 'Dev', done: devDone },
              { label: 'Design', done: !!bf['design-assets/UI_SPEC.md'] },
              {
                label: 'Content',
                done: !!bf['content-assets/LAUNCH_COPY.md'],
              },
              {
                label: 'Review',
                done:
                  p.status === 'active' && briefExists && stratDone && devDone,
              },
            ];
            const pct = Math.round(
              (steps.filter((s) => s.done).length / steps.length) * 100
            );
            return (
              <div
                key={p.id}
                style={{
                  ...S.card(false),
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
                onClick={() => setBootstrapWiz(p.id)}
              >
                <span style={{ fontSize: 18, flexShrink: 0 }}>{p.emoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 5,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        color: '#e2e8f0',
                        fontWeight: 600,
                      }}
                    >
                      {p.name}
                    </span>
                    <span
                      style={{
                        fontSize: 9,
                        color:
                          pct === 100 ? C.green : pct > 0 ? C.amber : C.dim,
                      }}
                    >
                      {pct}% bootstrapped
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {steps.map((s) => (
                      <span
                        key={s.label}
                        style={{
                          fontSize: 8,
                          padding: '2px 6px',
                          borderRadius: 3,
                          background: s.done
                            ? 'rgba(16,185,129,0.12)'
                            : 'rgba(255,255,255,0.04)',
                          color: s.done ? C.green : C.dim,
                          border: `1px solid ${s.done ? '#10b98130' : C.border}`,
                        }}
                      >
                        {s.done ? '✓' : ''} {s.label}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                  {briefExists ? (
                    <button
                      style={{ ...S.btn('ghost'), fontSize: 9 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openHub(p.id, 'project-artifacts/BOOTSTRAP_BRIEF.md');
                      }}
                    >
                      📋 Brief
                    </button>
                  ) : (
                    <span style={S.badge(C.amber)}>No Brief</span>
                  )}
                  {briefExists && !stratDone && (
                    <button
                      style={{ ...S.btn('primary'), fontSize: 9 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openHub(p.id, 'project-artifacts/STRATEGY_PROMPT.md');
                      }}
                    >
                      🎯 Strategy →
                    </button>
                  )}
                  {stratDone && !devDone && (
                    <button
                      style={{ ...S.btn('primary'), fontSize: 9 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openHub(p.id, 'project-artifacts/DEV_PROMPT.md');
                      }}
                    >
                      🛠 Dev →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mainTab === 'staging' && (
        <div>
          <div style={S.card(false)}>
            <span style={S.label()}>🌀 Stage Something</span>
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
                  <div style={{ fontSize: 9, color: C.dim }}>Nothing here.</div>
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
                      <div style={{ fontSize: 8, color: C.dim, marginTop: 2 }}>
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
                      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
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
                              onClick={() => updateStagingStatus(item.id, s)}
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

      {mainTab === 'skills' && (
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

      {mainTab === 'workflows' && (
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

      {mainTab === 'workflow-instances' && (
        <div>
          <div
            style={{
              padding: '12px 16px',
              borderBottom: `1px solid ${C.border}`,
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}>
              Workflow Instances
            </span>
          </div>
          <Suspense
            fallback={
              <div style={{ padding: 20, color: '#64748b' }}>Loading...</div>
            }
          >
            <WorkflowsPage />
          </Suspense>
        </div>
      )}

      {mainTab === 'workflow-builder' && (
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

      {mainTab === 'integrations' && (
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

      {mainTab === 'ideas' && (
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
              <button style={S.btn('primary')} onClick={() => addIdea(newIdea)}>
                Bank It
              </button>
            </div>
            <div style={{ fontSize: 8, color: C.dim, marginTop: 4 }}>
              Ideas ≠ projects. Bank now. Promote only when P1–P3 have revenue.
            </div>
          </div>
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
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11, color: C.text }}>{idea.title}</div>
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

      {/* Idea Edit/Create Modal */}
      {showIdeaModal && (
        <Modal
          title={editingIdea ? '✏️ Edit Idea' : '💡 New Idea'}
          onClose={closeIdeaModal}
          width={480}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label
                style={{
                  fontSize: 9,
                  color: C.dim,
                  marginBottom: 4,
                  display: 'block',
                }}
              >
                Title *
              </label>
              <input
                style={S.input}
                value={ideaForm.title}
                onChange={(e) =>
                  setIdeaForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="What's the idea?"
                autoFocus
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: 9,
                  color: C.dim,
                  marginBottom: 4,
                  display: 'block',
                }}
              >
                Content
              </label>
              <textarea
                style={S.input}
                value={ideaForm.content}
                onChange={(e) =>
                  setIdeaForm((f) => ({ ...f, content: e.target.value }))
                }
                placeholder="Describe your idea in detail..."
                rows={4}
              />
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    marginBottom: 4,
                    display: 'block',
                  }}
                >
                  Score
                </label>
                <select
                  style={S.input}
                  value={ideaForm.score}
                  onChange={(e) =>
                    setIdeaForm((f) => ({
                      ...f,
                      score: parseInt(e.target.value),
                    }))
                  }
                >
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    fontSize: 9,
                    color: C.dim,
                    marginBottom: 4,
                    display: 'block',
                  }}
                >
                  Project
                </label>
                <select
                  style={S.input}
                  value={ideaForm.project_id}
                  onChange={(e) =>
                    setIdeaForm((f) => ({ ...f, project_id: e.target.value }))
                  }
                >
                  <option value="">Unassigned</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.emoji} {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label
                style={{
                  fontSize: 9,
                  color: C.dim,
                  marginBottom: 4,
                  display: 'block',
                }}
              >
                Tags (comma-separated)
              </label>
              <input
                style={S.input}
                value={ideaForm.tags.join(', ')}
                onChange={(e) =>
                  setIdeaForm((f) => ({
                    ...f,
                    tags: e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean) || ['new'],
                  }))
                }
                placeholder="tag1, tag2, tag3"
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 8,
              }}
            >
              {editingIdea && (
                <button
                  style={{
                    ...S.btn('danger'),
                    fontSize: 10,
                    padding: '4px 10px',
                  }}
                  onClick={handleDeleteIdea}
                >
                  Delete
                </button>
              )}
              <button
                style={{ ...S.btn('ghost'), fontSize: 10, padding: '4px 10px' }}
                onClick={closeIdeaModal}
              >
                Cancel
              </button>
              <button
                style={{
                  ...S.btn('primary'),
                  fontSize: 10,
                  padding: '4px 10px',
                }}
                onClick={handleIdeaSubmit}
              >
                {editingIdea ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {mainTab === 'ai' && (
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
          {(aiLoad || aiOut) && (
            <div ref={aiRef} style={{ ...S.card(true, C.green) }}>
              <span style={S.label(C.green)}>Response</span>
              {aiLoad ? (
                <div style={{ fontSize: 10, color: C.dim }}>Thinking...</div>
              ) : (
                <div
                  style={{
                    fontSize: 11,
                    color: C.text,
                    lineHeight: 1.8,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {renderAIResponse(aiOut, projectsById, (uri) => {
                    const nav = uriToNavigation(uri);
                    if (!nav) return;
                    if (
                      nav.type === 'OPEN_PROJECT' ||
                      nav.type === 'OPEN_FILE'
                    ) {
                      const proj = projects.find(
                        (p) => p.id === nav.params.projectId
                      );
                      if (proj) {
                        openHub(proj);
                        if (nav.params.filePath) {
                          setTimeout(() => openFile(nav.params.filePath), 100);
                        }
                      }
                    } else if (nav.type === 'OPEN_GOAL') {
                      setShowGoalModal(true);
                    }
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {mainTab === 'review' && (
        <WeeklyReviewPanel
          token={token.get()}
          onAskAI={async (prompt) => {
            const d = await ai.ask(prompt);
            return d.content?.map((b) => b.text || '').join('') || '';
          }}
        />
      )}

      {mainTab === 'approvals' && (
        <TrustApprovalPanel
          token={token.get()}
          onFileClick={(filePath) => {
            // Find the project from the pending gate context
            // For now, open the current hub or first project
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

      {mainTab === 'provider-test' && (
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

      {mainTab === 'diagnostics' && (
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

      {mainTab === 'export' && (
        <div>
          <div style={S.card(true)}>
            <span style={S.label()}>📤 Agent Context + Exports</span>
            ... (rest of export block) ...
          </div>
        </div>
      )}

      {mainTab === 'tasks' && <TasksPanel ctx={ctx} />}

      {mainTab === 'tags' && (
        <div>
          <div style={S.card(false)}>
            <span style={S.label()}>🏷 Tag Cloud</span>
            {userTags.length === 0 ? (
              <div style={{ fontSize: 10, color: C.dim, padding: '8px 0' }}>
                No tags yet. Tag a project, idea, staging item, or file to get
                started.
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
                    <div style={{ fontSize: 10, color: C.dim, marginTop: 8 }}>
                      No entities tagged with this yet.
                    </div>
                  )}
                  {['project', 'idea', 'staging', 'task']
                    .filter((type) => byType[type] && byType[type].length > 0)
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
    </>
  );
}
