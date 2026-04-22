// ── FRAMEWORK REGISTRY ─────────────────────────────────────────────
// Central registry for extensible frameworks
// Add new frameworks here — no other code changes needed

import { STANDARD_FOLDERS } from './constants.js';

// ── FRAMEWORK DEFINITIONS ────────────────────────────────────────
export const FRAMEWORKS = {
  buidl: {
    id: 'buidl',
    name: 'BUIDL Framework',
    description: 'Bootstrap → Unleash → Innovate → Decentralize → Learn → Ship',
    phases: [
      {
        id: 'bootstrap',
        name: 'Bootstrap',
        description: 'Define the problem and validate it exists',
        activeFolders: ['project-artifacts', 'system', 'staging'],
        wizardSteps: [
          {
            id: 'problem',
            label: 'What problem does this solve?',
            field: 'problem',
            required: true,
          },
          {
            id: 'solution',
            label: 'What is your solution?',
            field: 'solution',
            required: true,
          },
          {
            id: 'target_user',
            label: 'Who is the target user?',
            field: 'target_user',
          },
          {
            id: 'revenue_model',
            label: 'How does it make money?',
            field: 'revenue_model',
          },
          {
            id: 'mvp_scope',
            label: 'What is the MVP scope?',
            field: 'mvp_scope',
          },
          {
            id: 'p0_task',
            label: 'What is the very first task?',
            field: 'p0_task',
          },
        ],
        populates: [
          'PROJECT_OVERVIEW.md',
          'project-artifacts/BOOTSTRAP_BRIEF.md',
          'TASKS.md',
          'DEVLOG.md',
        ],
      },
      {
        id: 'unleash',
        name: 'Unleash',
        description: 'Build the first working version',
        activeFolders: ['code-modules', 'design-assets', 'content-assets'],
        wizardSteps: [
          {
            id: 'validated',
            label: 'What did you validate in Bootstrap?',
            field: 'validated',
          },
          {
            id: 'first_version',
            label: 'What is the first working version?',
            field: 'first_version',
          },
          {
            id: 'first_users',
            label: 'Who are your first users?',
            field: 'first_users',
          },
        ],
        populates: ['project-artifacts/UNLEASH_BRIEF.md', 'TASKS.md'],
      },
      {
        id: 'innovate',
        name: 'Innovate',
        description: 'Iterate and improve based on feedback',
        activeFolders: ['code-modules', 'analytics', 'content-assets'],
        wizardSteps: [
          {
            id: 'feedback',
            label: 'What feedback did you get?',
            field: 'feedback',
          },
          {
            id: 'iterations',
            label: 'What are you iterating on?',
            field: 'iterations',
          },
        ],
        populates: ['project-artifacts/INNOVATE_BRIEF.md', 'TASKS.md'],
      },
      {
        id: 'decentralize',
        name: 'Decentralize',
        description: 'Hand off to community or team',
        activeFolders: ['support', 'marketing', 'infrastructure'],
        wizardSteps: [
          {
            id: 'handoff',
            label: 'What are you handing off?',
            field: 'handoff',
          },
          {
            id: 'community',
            label: 'Who will take it over?',
            field: 'community',
          },
        ],
        populates: ['project-artifacts/DECENTRALIZE_BRIEF.md', 'TASKS.md'],
      },
      {
        id: 'learn',
        name: 'Learn',
        description: 'Document lessons learned',
        activeFolders: ['system', 'content-assets'],
        wizardSteps: [
          { id: 'wins', label: 'What worked well?', field: 'wins' },
          { id: 'challenges', label: 'What was hard?', field: 'challenges' },
          {
            id: 'next_time',
            label: 'What would you do differently?',
            field: 'next_time',
          },
        ],
        populates: ['system/LESSONS_LEARNED.md', 'DEVLOG.md'],
      },
      {
        id: 'ship',
        name: 'Ship',
        description: 'Launch and wrap up',
        activeFolders: ['marketing', 'system'],
        wizardSteps: [
          { id: 'launch', label: 'What is the launch plan?', field: 'launch' },
          {
            id: 'metrics',
            label: 'How do you measure success?',
            field: 'metrics',
          },
        ],
        populates: ['PROJECT_OVERVIEW.md', 'DEVLOG.md'],
      },
    ],
  },

  life: {
    id: 'life',
    name: 'Life / Relocation',
    description: 'Research → Planning → Execution → Settled',
    phases: [
      {
        id: 'research',
        name: 'Research',
        description: 'Gather information',
        activeFolders: ['content-assets', 'system', 'staging'],
        wizardSteps: [
          {
            id: 'goal',
            label: 'What is the end goal?',
            field: 'goal',
            required: true,
          },
          {
            id: 'timeline',
            label: 'Target completion date?',
            field: 'timeline',
          },
          {
            id: 'constraints',
            label: 'Key constraints?',
            field: 'constraints',
          },
        ],
        populates: [
          'PROJECT_OVERVIEW.md',
          'content-assets/RESEARCH_NOTES.md',
          'TASKS.md',
        ],
      },
      {
        id: 'planning',
        name: 'Planning',
        description: 'Create a detailed plan',
        activeFolders: ['project-artifacts', 'analytics'],
        wizardSteps: [
          { id: 'milestones', label: 'Key milestones?', field: 'milestones' },
          {
            id: 'resources',
            label: 'What resources needed?',
            field: 'resources',
          },
        ],
        populates: ['project-artifacts/PLAN.md', 'TASKS.md'],
      },
      {
        id: 'execution',
        name: 'Execution',
        description: 'Execute the plan',
        activeFolders: ['project-artifacts', 'content-assets'],
        wizardSteps: [
          { id: 'progress', label: 'Current progress?', field: 'progress' },
          { id: 'blocks', label: 'Any blockers?', field: 'blocks' },
        ],
        populates: ['TASKS.md', 'DEVLOG.md'],
      },
      {
        id: 'settled',
        name: 'Settled',
        description: 'Review and complete',
        activeFolders: ['system'],
        wizardSteps: [
          { id: 'outcome', label: 'What was the outcome?', field: 'outcome' },
          { id: 'lessons', label: 'Lessons learned?', field: 'lessons' },
        ],
        populates: ['SYSTEM_INDEX.md', 'DEVLOG.md'],
      },
    ],
  },

  content: {
    id: 'content',
    name: 'Content Workflow',
    description: 'Research → Drafting → Review → Published',
    phases: [
      {
        id: 'research',
        name: 'Research',
        description: 'Gather素材 and ideas',
        activeFolders: ['content-assets', 'staging'],
        wizardSteps: [
          {
            id: 'topic',
            label: 'What is the topic?',
            field: 'topic',
            required: true,
          },
          { id: 'sources', label: 'What sources?', field: 'sources' },
        ],
        populates: ['content-assets/RESEARCH.md', 'TASKS.md'],
      },
      {
        id: 'drafting',
        name: 'Drafting',
        description: 'Write the content',
        activeFolders: ['content-assets', 'design-assets'],
        wizardSteps: [
          { id: 'format', label: 'What format?', field: 'format' },
          { id: 'key_points', label: 'Key points?', field: 'key_points' },
        ],
        populates: ['content-assets/DRAFT.md', 'TASKS.md'],
      },
      {
        id: 'review',
        name: 'Review',
        description: 'Get feedback',
        activeFolders: ['content-assets', 'system'],
        wizardSteps: [
          { id: 'reviewers', label: 'Who reviews?', field: 'reviewers' },
          { id: 'feedback', label: 'Feedback received?', field: 'feedback' },
        ],
        populates: ['content-assets/REVIEW.md', 'TASKS.md'],
      },
      {
        id: 'published',
        name: 'Published',
        description: 'Content is live',
        activeFolders: ['marketing', 'system'],
        wizardSteps: [
          { id: 'platforms', label: 'Where published?', field: 'platforms' },
          { id: 'response', label: 'How did it perform?', field: 'response' },
        ],
        populates: ['DEVLOG.md'],
      },
    ],
  },
};

// ── HELPER FUNCTIONS ────────────────────────────────────────

/** Get framework by key, fallback to buidl */
export function getFramework(key) {
  return FRAMEWORKS[key] || FRAMEWORKS.buidl;
}

/** Get all framework keys */
export function getFrameworkKeys() {
  return Object.keys(FRAMEWORKS);
}

/** Get phase config for a framework + phase */
export function getPhaseConfig(frameworkKey, phaseId) {
  const fw = getFramework(frameworkKey);
  return fw.phases.find((p) => p.id === phaseId) || fw.phases[0];
}

/** Get first phase of a framework */
export function getFirstPhase(frameworkKey) {
  const fw = getFramework(frameworkKey);
  return fw.phases[0];
}

/** Get next phase in sequence */
export function getNextPhase(frameworkKey, currentPhaseId) {
  const fw = getFramework(frameworkKey);
  const idx = fw.phases.findIndex((p) => p.id === currentPhaseId);
  return fw.phases[idx + 1] || null;
}

/** Get wizard steps for a phase */
export function getWizardSteps(frameworkKey, phaseId) {
  const phase = getPhaseConfig(frameworkKey, phaseId);
  return phase?.wizardSteps || [];
}

/** Get files that a phase populates */
export function getPhaseFiles(frameworkKey, phaseId) {
  const phase = getPhaseConfig(frameworkKey, phaseId);
  return phase?.populates || [];
}

/** Build template config from framework (for projectFactory) */
export function buildTemplateConfig(frameworkKey, phaseId) {
  const phase = getPhaseConfig(frameworkKey, phaseId);
  return {
    phases: getFramework(frameworkKey).phases.map((p) => p.id),
    folders: phase.activeFolders,
  };
}

// ── TEMPLATE MAPPING (for useProjectLifecycle) ─────────────────
// Maps your existing template names to framework keys
export const TEMPLATE_TO_FRAMEWORK = {
  'BUIDL Framework': 'buidl',
  'Software Project': 'buidl',
  'Content Project': 'content',
  'Health & Fitness': 'life',
  Blank: 'buidl', // fallback
};
