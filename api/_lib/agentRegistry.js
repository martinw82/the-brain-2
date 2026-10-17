// api/_lib/agentRegistry.js — A3 explicit agent-id resolution (agent-OS)
//
// File-based agent registry. Agent definitions live in public/agents/**/*.md
// with YAML-ish frontmatter (id, name, capabilities, ignore_patterns, ...).
// Workflow steps reference agents by file STEP ("youtube-research") or by
// capability ("content.research"); agent-execute receives either form.
// This module makes the mapping explicit:
//
//   resolveAgentRef(ref)  ref -> agent, resolution order:
//     1. frontmatter id        system-youtube-research-v1
//     2. relative path stem    youtube/youtube-research
//     3. file stem             youtube-research
//     4. exact capability      content.research
//     5. null (caller falls back to legacy behaviour)
//
// Cache: 60s TTL, invalidated by clearAgentCache(). AGENTS_DIR env overrides
// the scan root (used by tests).

import { readdirSync, readFileSync, existsSync } from 'fs';
import { join, dirname, extname, basename, relative, sep } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_AGENTS_DIR = join(__dirname, '..', '..', 'public', 'agents');
const CACHE_TTL_MS = 60000;

let cache = null;
let cacheAt = 0;
let warnOnce = new Set();

function warn(key, msg) {
  if (warnOnce.has(key)) return;
  warnOnce.add(key);
  console.warn(`[AgentRegistry] ${msg}`);
}

/**
 * Parse frontmatter from markdown content.
 * Mirrors src/agents.js parseFrontmatter (frontend parity) with one fix:
 * numbers must be fully numeric so "2026-03-25" stays a string.
 * @returns {{frontmatter: object, body: string}}
 */
export function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: (content || '').trim() };

  const frontmatterText = match[1];
  const body = match[2].trim();

  const frontmatter = {};
  let currentKey = null;
  let currentList = null;

  for (const line of frontmatterText.split('\n')) {
    const listMatch = line.match(/^  - (.+)$/);
    if (listMatch && currentKey) {
      if (!currentList) {
        currentList = [];
        frontmatter[currentKey] = currentList;
      }
      currentList.push(listMatch[1]);
      continue;
    }

    const keyMatch = line.match(/^([a-z_]+):\s*(.+)?$/);
    if (keyMatch) {
      currentKey = keyMatch[1];
      currentList = null;
      const value = keyMatch[2];
      if (value === undefined || value === '') {
        frontmatter[currentKey] = true;
      } else if (/^\d+(\.\d+)?$/.test(value)) {
        frontmatter[currentKey] = parseFloat(value);
      } else {
        frontmatter[currentKey] = value;
      }
      continue;
    }
    // anything else (indented sub-keys like handoff_rules) is ignored
  }

  return { frontmatter, body };
}

function listMarkdownFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) listMarkdownFiles(full, out);
    else if (entry.isFile() && extname(entry.name) === '.md') out.push(full);
  }
  return out;
}

function buildRegistry(rootDir) {
  const agents = [];
  const byId = new Map();
  const byStem = new Map();
  const byPathStem = new Map();
  const byCapability = new Map();

  const add = (index, key, agent) => {
    if (!key) return;
    if (index.has(key)) {
      warn(
        `dup:${key}`,
        `duplicate key "${key}" in ${agent.file_path} (kept ${index.get(key).file_path})`
      );
      return;
    }
    index.set(key, agent);
  };

  for (const file of listMarkdownFiles(rootDir)) {
    const relPath = relative(rootDir, file);
    const pathStem = relPath.slice(0, -extname(relPath).length); // youtube/youtube-research
    const stem = basename(file, extname(file)); // youtube-research
    let parsed;
    try {
      parsed = parseFrontmatter(readFileSync(file, 'utf8'));
    } catch (e) {
      warn(`read:${relPath}`, `failed to read ${relPath}: ${e.message}`);
      continue;
    }
    const fm = parsed.frontmatter;
    const agent = {
      ...fm,
      id: typeof fm.id === 'string' ? fm.id : pathStem.split(sep).join('/'),
      name: typeof fm.name === 'string' ? fm.name : stem,
      capabilities: Array.isArray(fm.capabilities) ? fm.capabilities : [],
      ignore_patterns: Array.isArray(fm.ignore_patterns)
        ? fm.ignore_patterns
        : [],
      body: parsed.body,
      stem,
      path_stem: pathStem.split(sep).join('/'),
      file_path: `agents/${relPath.split(sep).join('/')}`,
    };
    agents.push(agent);
    add(byId, agent.id, agent);
    add(byPathStem, agent.path_stem, agent);
    add(byStem, stem, agent);
    for (const cap of agent.capabilities) {
      if (!byCapability.has(cap)) byCapability.set(cap, []);
      byCapability.get(cap).push(agent);
    }
  }

  // Capability collisions are legitimate (several agents can share a skill).
  // Deterministic pick: system/ agents first (generic skills), then path order.
  for (const list of byCapability.values()) {
    list.sort((a, b) => {
      const as = a.path_stem.startsWith('system/') ? 0 : 1;
      const bs = b.path_stem.startsWith('system/') ? 0 : 1;
      return as - bs || a.path_stem.localeCompare(b.path_stem);
    });
  }

  agents.sort((a, b) => a.path_stem.localeCompare(b.path_stem));
  return { agents, byId, byStem, byPathStem, byCapability, rootDir };
}

function getRegistry() {
  if (cache && Date.now() - cacheAt < CACHE_TTL_MS) return cache;
  const rootDir = process.env.AGENTS_DIR || DEFAULT_AGENTS_DIR;
  cache = buildRegistry(rootDir);
  cacheAt = Date.now();
  console.log(
    `[AgentRegistry] loaded ${cache.agents.length} agents from ${rootDir}`
  );
  return cache;
}

/**
 * Resolve an agent reference (id / path stem / file stem / capability)
 * to a full agent definition. Returns null when nothing matches.
 */
export function resolveAgentRef(ref) {
  if (!ref || typeof ref !== 'string') return null;
  const r = getRegistry();
  return (
    r.byId.get(ref) ||
    r.byPathStem.get(ref) ||
    r.byStem.get(ref) ||
    r.byCapability.get(ref)?.[0] ||
    null
  );
}

/**
 * Resolve a workflow STEP to an agent: step.agent first, step.capability
 * as fallback. Returns null when neither resolves.
 */
export function resolveAgentForStep(step) {
  if (!step) return null;
  return resolveAgentRef(step.agent) || resolveAgentRef(step.capability);
}

/** All registered agents (sorted by path). */
export function listAgents() {
  return getRegistry().agents;
}

/** Drop the cache (tests / after agent files change). */
export function clearAgentCache() {
  cache = null;
  cacheAt = 0;
  warnOnce = new Set();
}
