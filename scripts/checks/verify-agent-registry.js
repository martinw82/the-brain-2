// scripts/checks/verify-agent-registry.js — A3 agent registry resolution checks (live DB)
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import {
  listAgents,
  resolveAgentRef,
  resolveAgentForStep,
  clearAgentCache,
} from '../../api/_lib/agentRegistry.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
let pass = 0;
let fail = 0;
const ok = (cond, msg) => {
  if (cond) {
    pass++;
    console.log(`  PASS ${msg}`);
  } else {
    fail++;
    console.log(`  FAIL ${msg}`);
  }
};

// ── 1. registry loads ────────────────────────────────────────────
clearAgentCache();
const agents = listAgents();
console.log(`[1] registry: ${agents.length} agents`);
ok(agents.length >= 20, `loaded >= 20 agents (got ${agents.length})`);
const ids = new Set(agents.map((a) => a.id));
ok(ids.size === agents.length, 'all frontmatter ids unique');
ok(
  agents.every((a) => typeof a.body === 'string' && a.body.length > 50),
  'all agents have a prompt body'
);

// ── 2. resolve every workflow STEP like the executor does ────────
console.log('[2] workflow step resolution (agent first, capability fallback):');
const wfDir = join(root, 'public/agents/workflows');
const steps = [];
const collect = (node) => {
  if (Array.isArray(node)) return node.forEach(collect);
  if (node && typeof node === 'object') {
    const looksLikeStep =
      typeof node.id === 'string' &&
      (typeof node.agent === 'string' || typeof node.capability === 'string') &&
      (node.sop || node.label || node.execution_location);
    if (looksLikeStep) steps.push(node);
    Object.values(node).forEach(collect);
  }
};
for (const f of readdirSync(wfDir).filter((f) => f.endsWith('.json'))) {
  collect(JSON.parse(readFileSync(join(wfDir, f), 'utf8')));
}
let misses = 0;
let brainSteps = 0;
let workerSkips = 0;
for (const s of steps) {
  // mirror stepExecutor isAgentStep: only these reach executeAgentStep
  const isAgentStep =
    s.execution_location === 'brain' && !!(s.agent || s.capability);
  if (!isAgentStep) {
    workerSkips++;
    continue;
  }
  brainSteps++;
  const a = resolveAgentForStep(s);
  if (!a) {
    misses++;
    console.log(`  MISS ${s.id} (agent=${s.agent} cap=${s.capability})`);
  } else {
    console.log(
      `  ${s.id}: ${s.agent || '-'} / ${s.capability || '-'} -> ${a.id}`
    );
  }
}
ok(steps.length > 0, `collected ${steps.length} agent-ish steps`);
ok(
  brainSteps > 0,
  `${brainSteps} brain agent steps, ${workerSkips} worker/human skipped`
);
ok(
  misses === 0,
  `all brain agent steps resolve (${brainSteps - misses}/${brainSteps})`
);

// ── 3. the refs that PREVIOUSLY fell through to the generic prompt ─
console.log('[3] previously-broken refs:');
for (const ref of [
  'youtube-script',
  'youtube-retention',
  'youtube-storyboard',
  'outreach-trade',
]) {
  const a = resolveAgentRef(ref);
  ok(!!a && a.body !== undefined, `${ref} -> ${a ? a.id : 'NULL'}`);
}

// ── 4. step resolution: agent preferred, capability fallback ──────
console.log('[4] step resolution:');
ok(
  resolveAgentForStep({
    agent: 'youtube-research',
    capability: 'content.research',
  })?.id === 'system-youtube-research-v1',
  'step.agent wins'
);
ok(
  resolveAgentForStep({ capability: 'content.research' })?.id ===
    'system-youtube-research-v1',
  'capability fallback resolves'
);
ok(
  resolveAgentForStep({ agent: 'zz-nope-xyz' }) === null,
  'unknown step -> null'
);

// ── 5. full id + path-stem forms ─────────────────────────────────
ok(
  resolveAgentRef('system-research-v1')?.stem === 'research',
  'frontmatter id form'
);
ok(
  resolveAgentRef('youtube/youtube-research')?.id ===
    'system-youtube-research-v1',
  'path-stem form'
);
ok(
  resolveAgentRef('content.research')?.stem === 'youtube-research',
  'capability form'
);
ok(
  resolveAgentRef('content.write')?.path_stem === 'system/content',
  'capability collision prefers system/ agent'
);

// ── 6. buildAgentPrompt uses registry body (DB-backed) ───────────
console.log('[6] buildAgentPrompt:');
const { buildAgentPrompt } = await import('../../api/agent-execute.js');
const mysql = (await import('mysql2/promise')).default;
const env = readFileSync(join(root, '.env'), 'utf8');
const g = (k, d) =>
  (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim() || d;
const db = await mysql.createConnection({
  host: g('DB_HOST', '127.0.0.1'),
  port: parseInt(g('DB_PORT', '3306')),
  user: g('DB_USER'),
  password: g('DB_PASSWORD'),
  database: g('DB_NAME', 'the_brain'),
  ssl: false,
});
const [rows] = await db.execute('SELECT id FROM users ORDER BY id LIMIT 1');
const userId = rows[0]?.id;
ok(!!userId, `found test user ${userId}`);

const r1 = await buildAgentPrompt(db, userId, 'youtube-script', {});
ok(
  /script/i.test(r1.prompt) && r1.prompt.length > 800,
  `youtube-script uses registry body (${r1.prompt.length} chars)`
);
const r2 = await buildAgentPrompt(db, userId, 'system-research-v1', {});
ok(/cite sources/i.test(r2.prompt), 'frontmatter id uses research body');
const r3 = await buildAgentPrompt(db, userId, 'zz-unknown-agent-99', {});
ok(
  /AI agent\. Complete the assigned task/.test(r3.prompt),
  'unknown ref -> generic fallback'
);
await db.end();

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
