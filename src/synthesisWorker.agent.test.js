/**
 * Agent-session checkpoint synthesis tests: v5 routing, cursor monotonicity,
 * atomic claim / duplicate prevention, failure auto-retry and retry exhaustion.
 */

import fs from 'fs';
import { runSynthesisWorker } from './synthesisWorker.js';
import { getSettings } from './lib/settings.js';
import {
  parseEntityMetadata,
  updateAgentSessionSynthesis,
  checkpointFailureStatus,
} from './lib/agentSessionSynthesis.js';

jest.mock('./utils/stepLogger.js', () => ({
  logStep: jest.fn(),
}));

jest.mock('./utils/synthesisLogger.js', () => ({
  logSynthesisAttempt: jest.fn(),
}));

jest.mock('./utils/tasksMdSync.js', () => ({
  queueSync: jest.fn().mockResolvedValue({ success: true }),
}));

jest.mock('./lib/settings.js', () => ({
  getSettings: jest.fn(),
}));

jest.mock('./deduplicationEngine.js', () => {
  return jest.fn().mockImplementation(() => ({
    dedupAgainstExisting: jest.fn(async (db, entities) => entities),
  }));
});

jest.mock('./contradictionResolver.js', () => {
  return jest.fn().mockImplementation(() => ({
    detectContradictions: jest.fn().mockResolvedValue([]),
  }));
});

const okAi = async () =>
  JSON.stringify({
    l1_summary: 'Agent checkpoint summary',
    l2_insight: 'Insight',
    rel_entities: [
      {
        title: 'Rotate staging API key',
        content: 'Rotate the staging API key before Friday',
        base_type: 'Task',
        confidence: 0.95,
      },
    ],
    relationships: [],
    contradictions: [],
  });

function makeEnv({
  sessionId = 'sess-1',
  messageSeqEnd = 3,
  metadata,
  statusDetail = 'agent_checkpoint',
} = {}) {
  const uri = `brain://chat/${sessionId}/1-${messageSeqEnd}`;
  const rels = {
    [uri]: {
      uri,
      name: `Chat:${sessionId}:1-${messageSeqEnd}`,
      type: 'Chat',
      domain: 'agent',
      status: 'pending_synthesis',
      status_detail: statusDetail,
      l0_raw: `Agent session ${sessionId} checkpoint 1-${messageSeqEnd}\nDigest: abc\n[seq 1] user: Please record decision and rotate the staging API key by Friday so deployment stays secure.`,
      metadata:
        metadata !== undefined
          ? metadata
          : {
              source: 'agent-session',
              session_id: sessionId,
              agent_id: 'over-agent',
              project_uri: 'brain://project/proj-alpha',
              parent_session_id: 'sess-parent',
              objective: 'Test objective',
              message_seq_start: 1,
              message_seq_end: messageSeqEnd,
            },
      user_id: 'user-1',
      created_at: '2026-12-30T00:00:00Z',
    },
  };
  const sessions = {
    [sessionId]: {
      id: sessionId,
      synthesis_status: 'pending',
      synthesis_cursor: 0,
    },
  };
  const derived = new Map();
  const links = [];
  const audits = [];

  const db = {
    execute: jest.fn(async (sql, params = []) => {
      const s = sql.trim();
      if (s.startsWith('SELECT * FROM rel_entities WHERE')) {
        const rows = params.length
          ? Object.values(rels).filter((r) => r.uri === params[0])
          : Object.values(rels).filter(
              (r) => r.status === 'pending_synthesis' && r.type === 'Chat'
            );
        return [rows.map((r) => ({ ...r }))];
      }
      if (s.includes('FROM synthesis_audit WHERE DATE(created_at)')) {
        return [[{ today_cost: 0 }]];
      }
      if (
        s.startsWith("UPDATE rel_entities SET status_detail = 'processing'")
      ) {
        const e = rels[params[0]];
        const staleSec = Number(/INTERVAL (\d+) SECOND/.exec(s)?.[1] || 600);
        const updatedMs = e?.updated_at
          ? Date.parse(
              String(e.updated_at).replace(' ', 'T') +
                (String(e.updated_at).endsWith('Z') ? '' : 'Z')
            )
          : Date.now();
        const isFreshProcessing =
          e?.status_detail === 'processing' &&
          Date.now() - updatedMs < staleSec * 1000;
        const match =
          e && e.status === 'pending_synthesis' && !isFreshProcessing;
        if (match) {
          e.status_detail = 'processing';
          e.updated_at = new Date()
            .toISOString()
            .slice(0, 19)
            .replace('T', ' ');
        }
        return [{ affectedRows: match ? 1 : 0 }];
      }
      if (s.includes("SET status_detail = 'skipped_empty'")) {
        rels[params[0]].status_detail = 'skipped_empty';
        return [{ affectedRows: 1 }];
      }
      if (s.includes("status = 'complete', status_detail = 'llm_synthesis'")) {
        const e = rels[params[2]];
        e.status = 'complete';
        e.status_detail = 'llm_synthesis';
        e.l1_summary = params[0];
        e.l2_insight = params[1];
        return [{ affectedRows: 1 }];
      }
      if (
        s.startsWith(
          'UPDATE rel_entities SET status = ?, status_detail = ? WHERE uri = ?'
        )
      ) {
        const e = rels[params[2]];
        e.status = params[0];
        e.status_detail = params[1];
        return [{ affectedRows: 1 }];
      }
      if (s.startsWith('UPDATE agent_sessions SET synthesis_status')) {
        if (s.includes('synthesis_cursor')) {
          const [status, cursorVal, id] = params;
          sessions[id].synthesis_status = status;
          sessions[id].synthesis_cursor = Math.max(
            Number(sessions[id].synthesis_cursor) || 0,
            Number(cursorVal)
          );
        } else {
          sessions[params[1]].synthesis_status = params[0];
        }
        return [{ affectedRows: 1 }];
      }
      if (s.startsWith('INSERT INTO rel_entities')) {
        derived.set(params[0], {
          uri: params[0],
          name: params[1],
          type: params[2],
        });
        return [{ affectedRows: 1, insertId: 1 }];
      }
      if (s.startsWith('INSERT IGNORE INTO rel_entity_links')) {
        links.push(params);
        return [{ affectedRows: 1, insertId: 1 }];
      }
      if (s.startsWith('INSERT INTO synthesis_audit')) {
        audits.push({ sql: s, params });
        return [{ affectedRows: 1, insertId: 1 }];
      }
      if (s.startsWith('SELECT')) return [[]];
      return [{ affectedRows: 1, insertId: 1 }];
    }),
  };

  return { uri, rels, sessions, derived, links, audits, db };
}

beforeEach(() => {
  jest.clearAllMocks();
  getSettings.mockResolvedValue({
    auto_approve_threshold_task: 0.9,
    auto_approve_threshold_note: 0.8,
    daily_cost_cap_usd: 5.0,
  });
});

describe('agentSessionSynthesis helpers', () => {
  test('cursor advances only on complete and never decreases', async () => {
    const updates = [];
    const db = {
      execute: jest.fn(async (sql, params) => {
        updates.push({ sql, params });
        return [{ affectedRows: 1 }];
      }),
    };
    const entity = {
      metadata: JSON.stringify({
        source: 'agent-session',
        session_id: 's1',
        message_seq_end: 5,
      }),
    };
    await updateAgentSessionSynthesis(db, entity, 'processing');
    expect(updates[0].sql).not.toContain('synthesis_cursor');
    await updateAgentSessionSynthesis(db, entity, 'failed');
    expect(updates[1].sql).not.toContain('synthesis_cursor');
    await updateAgentSessionSynthesis(db, entity, 'complete');
    expect(updates[2].sql).toContain('GREATEST');
    expect(updates[2].params).toEqual(['complete', 5, 's1']);

    updates.length = 0;
    await updateAgentSessionSynthesis(
      db,
      { metadata: { source: 'manual' } },
      'complete'
    );
    expect(updates).toHaveLength(0);
    expect(parseEntityMetadata({ metadata: 'not json' })).toEqual({});
  });

  test('checkpointFailureStatus retries agent checkpoints up to 3 times and leaves legacy failed', () => {
    const base = { metadata: { source: 'agent-session', session_id: 's1' } };
    expect(
      checkpointFailureStatus({ ...base, status_detail: 'agent_checkpoint' })
    ).toEqual({
      status: 'pending_synthesis',
      statusDetail: 'agent_checkpoint_retry_1',
    });
    expect(
      checkpointFailureStatus({
        ...base,
        status_detail: 'agent_checkpoint_retry_3',
      })
    ).toEqual({
      status: 'failed',
      statusDetail: 'parse_error',
    });
    expect(
      checkpointFailureStatus({ metadata: {}, status_detail: 'captured' })
    ).toEqual({
      status: 'failed',
      statusDetail: 'parse_error',
    });
  });
});

describe('runSynthesisWorker agent checkpoints', () => {
  test('uses synthesis_v5 for agent checkpoints, advances cursor only on complete, and skips duplicate runs', async () => {
    const { uri, rels, sessions, derived, links, db } = makeEnv({
      messageSeqEnd: 3,
    });
    const prompts = [];
    let sessionStateDuringLlm = null;
    const aiCall = jest.fn(async (prompt) => {
      prompts.push(prompt);
      sessionStateDuringLlm = {
        status: sessions['sess-1'].synthesis_status,
        cursor: sessions['sess-1'].synthesis_cursor,
      };
      return okAi();
    });

    const run1 = await runSynthesisWorker(db, { aiCall, uri });
    expect(run1.errors).toEqual([]);
    expect(run1.processed).toHaveLength(1);
    expect(sessionStateDuringLlm).toEqual({ status: 'processing', cursor: 0 });
    expect(sessions['sess-1']).toMatchObject({
      synthesis_status: 'complete',
      synthesis_cursor: 3,
    });
    expect(rels[uri]).toMatchObject({
      status: 'complete',
      status_detail: 'llm_synthesis',
    });
    expect(derived.size).toBe(1);
    expect(links.some((l) => l[0] && l[1] === uri)).toBe(true);

    const v4Text = fs.readFileSync('prompts/synthesis_v4.md', 'utf8');
    const v5Unique = fs
      .readFileSync('prompts/synthesis_v5.md', 'utf8')
      .split('\n')
      .find(
        (l) =>
          l.trim().length > 25 && !l.includes('{') && !v4Text.includes(l.trim())
      );
    expect(v5Unique).toBeTruthy();
    expect(prompts[0]).toContain(v5Unique.trim());
    expect(prompts[0]).toContain('brain://project/proj-alpha');
    expect(prompts[0]).toContain('over-agent');

    const callsBefore = aiCall.mock.calls.length;
    const derivedBefore = derived.size;
    const run2 = await runSynthesisWorker(db, { aiCall, uri });
    expect(run2.processed).toHaveLength(0);
    expect(run2.skipped).toBeGreaterThanOrEqual(1);
    expect(aiCall.mock.calls.length).toBe(callsBefore);
    expect(derived.size).toBe(derivedBefore);
    expect(sessions['sess-1'].synthesis_cursor).toBe(3);
  });

  test('failed checkpoint keeps cursor, returns to pending_synthesis for auto-retry, and succeeds on retry', async () => {
    const { uri, rels, sessions, derived, db } = makeEnv({ messageSeqEnd: 2 });
    const failingAi = jest.fn(async () => {
      throw new Error('transient cascade failure');
    });

    const failedRun = await runSynthesisWorker(db, { aiCall: failingAi, uri });
    expect(failedRun.errors).toHaveLength(1);
    expect(rels[uri]).toMatchObject({
      status: 'pending_synthesis',
      status_detail: 'agent_checkpoint_retry_1',
    });
    expect(sessions['sess-1']).toMatchObject({
      synthesis_status: 'failed',
      synthesis_cursor: 0,
    });
    expect(derived.size).toBe(0);

    const okRun = await runSynthesisWorker(db, { aiCall: okAi, uri });
    expect(okRun.errors).toEqual([]);
    expect(okRun.processed).toHaveLength(1);
    expect(rels[uri].status).toBe('complete');
    expect(sessions['sess-1']).toMatchObject({
      synthesis_status: 'complete',
      synthesis_cursor: 2,
    });
    expect(derived.size).toBe(1);
  });

  test('stops auto-retrying after 3 retries and preserves prior cursor', async () => {
    const { uri, rels, sessions, db } = makeEnv({
      messageSeqEnd: 7,
      statusDetail: 'agent_checkpoint_retry_3',
    });
    sessions['sess-1'].synthesis_cursor = 4;

    const res = await runSynthesisWorker(db, {
      uri,
      aiCall: async () => {
        throw new Error('still failing');
      },
    });
    expect(res.errors).toHaveLength(1);
    expect(rels[uri]).toMatchObject({
      status: 'failed',
      status_detail: 'parse_error',
    });
    expect(sessions['sess-1']).toMatchObject({
      synthesis_status: 'failed',
      synthesis_cursor: 4,
    });
  });

  test('concurrent worker runs do not double-process the same checkpoint', async () => {
    const { uri, sessions, derived, db } = makeEnv({ messageSeqEnd: 5 });
    const aiCall = jest.fn(okAi);

    const [r1, r2] = await Promise.all([
      runSynthesisWorker(db, { aiCall, uri }),
      runSynthesisWorker(db, { aiCall, uri }),
    ]);
    expect(r1.processed.length + r2.processed.length).toBe(1);
    expect(aiCall).toHaveBeenCalledTimes(1);
    expect(derived.size).toBe(1);
    expect(sessions['sess-1'].synthesis_cursor).toBe(5);
  });

  test('legacy Chat checkpoints keep failed/parse_error status and do not touch agent_sessions', async () => {
    const { uri, rels, sessions, db } = makeEnv({
      messageSeqEnd: 4,
      metadata: { legacy: true },
      statusDetail: 'captured',
    });
    await runSynthesisWorker(db, {
      uri,
      aiCall: async () => {
        throw new Error('legacy fail');
      },
    });
    expect(rels[uri]).toMatchObject({
      status: 'failed',
      status_detail: 'parse_error',
    });
    expect(sessions['sess-1']).toMatchObject({
      synthesis_status: 'pending',
      synthesis_cursor: 0,
    });
  });

  test('reclaims stale processing locks but skips fresh processing locks', async () => {
    const staleEnv = makeEnv({ messageSeqEnd: 5 });
    staleEnv.rels[staleEnv.uri].status_detail = 'processing';
    staleEnv.rels[staleEnv.uri].updated_at = new Date(
      Date.now() - 20 * 60 * 1000
    )
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    const staleRun = await runSynthesisWorker(staleEnv.db, {
      uri: staleEnv.uri,
      aiCall: okAi,
    });
    expect(staleRun.processed).toHaveLength(1);
    expect(staleEnv.sessions['sess-1'].synthesis_cursor).toBe(5);

    const freshEnv = makeEnv({ messageSeqEnd: 5 });
    freshEnv.rels[freshEnv.uri].status_detail = 'processing';
    freshEnv.rels[freshEnv.uri].updated_at = new Date()
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
    const freshAi = jest.fn(okAi);
    const freshRun = await runSynthesisWorker(freshEnv.db, {
      uri: freshEnv.uri,
      aiCall: freshAi,
    });
    expect(freshRun.skipped).toBe(1);
    expect(freshAi).not.toHaveBeenCalled();
    expect(freshEnv.sessions['sess-1'].synthesis_cursor).toBe(0);
  });

  test('records run_id, provider, model, duration, cost and counts in synthesis_audit', async () => {
    const { uri, sessions, audits, db } = makeEnv({ messageSeqEnd: 4 });
    const aiCall = jest.fn(async (prompt, chatUri, idx, meta) => {
      if (meta) {
        meta.provider = 'mistral';
        meta.model = 'mistral-small-latest';
      }
      return okAi(prompt, chatUri, idx);
    });
    await runSynthesisWorker(db, { uri, aiCall });
    expect(audits).toHaveLength(1);
    expect(audits[0].sql).toContain('llm_provider, llm_model');
    const p = audits[0].params;
    expect(p[0]).toBe(uri);
    expect(typeof p[1]).toBe('string');
    expect(p[1].length).toBeGreaterThan(20);
    expect(typeof p[8]).toBe('number');
    expect(typeof p[10]).toBe('number');
    expect(p[11]).toBe('mistral');
    expect(p[12]).toBe('mistral-small-latest');
    expect(sessions['sess-1'].synthesis_cursor).toBe(4);
  });
});
