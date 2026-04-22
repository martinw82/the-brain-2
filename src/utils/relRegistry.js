// relRegistry.js - The Constitution of The Brain's Entity Graph
// All entity types, relationships, and URI prefixes are defined here.
// DO NOT add new types without updating this file.

export const REL_TYPES = {
  // Structural
  Project: { memory: 'semantic', triage: 'structured' },
  SubProject: { memory: 'semantic', triage: 'structured' },
  Framework: { memory: 'semantic', triage: 'structured' },
  Person: { memory: 'semantic', triage: 'structured' },
  Goal: { memory: 'policy', triage: 'structured' },
  LifeArea: { memory: 'policy', triage: 'structured' },
  Area: { memory: 'policy', triage: 'structured' }, // alias for LifeArea
  File: { memory: 'semantic', triage: 'light' },

  // Episodic (time-stamped)
  Session: { memory: 'episodic', triage: 'full' },
  Chat: { memory: 'episodic', triage: 'full' },
  DailyCheckin: { memory: 'episodic', triage: 'structured' },
  TrainingLog: { memory: 'episodic', triage: 'structured' },
  OutreachLog: { memory: 'episodic', triage: 'structured' },

  // Extracted (synthesis outputs)
  Note: { memory: 'episodic', triage: 'light' },
  Decision: { memory: 'policy', triage: 'light' },
  Action: { memory: 'procedural', triage: 'light' },
  Task: { memory: 'procedural', triage: 'light' },
  Insight: { memory: 'semantic', triage: 'light' },
  Idea: { memory: 'semantic', triage: 'light' },
  Blocker: { memory: 'semantic', triage: 'light' },
};

export const REL_RELATIONS = {
  part_of: 'entity belongs to a parent container',
  child_of: 'explicit hierarchy (SubProject → Project)',
  owns: 'Person owns a Project',
  uses: 'Project uses a Framework',
  depends_on: 'Task/Project depends on another',
  generated_by: 'output was created by a workflow step',
  relates_to: 'loose connection',
  blocks: 'this entity is blocking another',
  informed_by: 'Decision/Insight/Task was extracted from a Chat/Session',
  belongs_to: 'entity belongs to an area (health, business, etc)',
};

export const URI_PREFIX = {
  Project: 'project',
  SubProject: 'project',
  Framework: 'framework',
  Person: 'identity',
  Goal: 'goal',
  LifeArea: 'lifearea',
  Area: 'area',
  Session: 'session',
  Chat: 'chat',
  DailyCheckin: 'checkin',
  TrainingLog: 'training',
  OutreachLog: 'outreach',
  Note: 'note',
  Decision: 'decision',
  Action: 'action',
  Task: 'task',
  Insight: 'insight',
  Idea: 'idea',
  Blocker: 'blocker',
  File: 'file',
};

// Framework definitions - each with its own phase list
export const FRAMEWORKS = {
  buidl: {
    label: 'BUIDL (Business)',
    phases: [
      'BOOTSTRAP',
      'UNLEASH',
      'INNOVATE',
      'DECENTRALIZE',
      'LEARN',
      'SHIP',
    ],
  },
  life: {
    label: 'Life / Relocation',
    phases: ['RESEARCH', 'PLANNING', 'EXECUTION', 'SETTLING'],
  },
  content: {
    label: 'Content Production',
    phases: ['CONCEPT', 'PRODUCTION', 'REVIEW', 'PUBLISHED'],
  },
  admin: {
    label: 'Simple Admin',
    phases: ['TODO', 'IN-PROGRESS', 'BLOCKED', 'DONE'],
  },
  learning: {
    label: 'Learning / Skill Building',
    phases: ['RESEARCH', 'PRACTICE', 'MASTER', 'TEACH'],
  },
};

export function makeUri(type, label = '') {
  const prefix = URI_PREFIX[type] || 'entity';
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 40);
  return slug ? `${prefix}:${slug}-${Date.now()}` : `${prefix}:${Date.now()}`;
}

export function getTypeConfig(type) {
  return REL_TYPES[type] || { memory: 'semantic', triage: 'light' };
}

export function getPhasesForFramework(framework) {
  const fw = FRAMEWORKS[framework?.toLowerCase()];
  return fw ? fw.phases : FRAMEWORKS.buidl.phases;
}

export function getFrameworkLabel(framework) {
  const fw = FRAMEWORKS[framework?.toLowerCase()];
  return fw ? fw.label : 'BUIDL (Business)';
}
