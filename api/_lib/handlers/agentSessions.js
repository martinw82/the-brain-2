// Handler for agent sessions, messages, events
import crypto from 'crypto';

function genId() {
  return crypto.randomUUID();
}

export default async function handleAgentSessions(
  req,
  res,
  { db, userId, ok, err, captureToREL }
) {
  const { resource, id, action, session_id } = req.query;

  if (resource === 'agent-sessions') {
    if (req.method === 'GET') {
      if (id) {
        const [rows] = await db.execute(
          'SELECT * FROM agent_sessions WHERE id = ? AND user_id = ?',
          [id, userId]
        );
        if (rows.length === 0) return err(res, 'Not found', 404);
        const session = rows[0];
        const [messages] = await db.execute(
          'SELECT * FROM agent_messages WHERE session_id = ? ORDER BY seq ASC',
          [id]
        );
        session.messages = messages;
        const [events] = await db.execute(
          'SELECT * FROM agent_events WHERE session_id = ? ORDER BY created_at ASC',
          [id]
        );
        session.events = events;
        return ok(res, { session });
      }
      const { status, project_id, agent_id, parent_session_id } = req.query;
      let query = 'SELECT * FROM agent_sessions WHERE user_id = ?';
      const params = [userId];
      if (status) {
        query += ' AND status = ?';
        params.push(status);
      }
      if (project_id) {
        query += ' AND project_id = ?';
        params.push(project_id);
      }
      if (agent_id) {
        query += ' AND agent_id = ?';
        params.push(agent_id);
      }
      if (parent_session_id) {
        query += ' AND parent_session_id = ?';
        params.push(parent_session_id);
      }
      query += ' ORDER BY created_at DESC';
      const [rows] = await db.execute(query, params);
      return ok(res, { sessions: rows });
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const sessionId = body.id || genId();
      const {
        agent_id,
        agent_version,
        project_id,
        parent_session_id,
        runtime,
        model,
        metadata,
        status,
      } = body;
      if (!agent_id) return err(res, 'agent_id required', 400);
      await db.execute(
        'INSERT INTO agent_sessions (id, user_id, agent_id, agent_version, project_id, parent_session_id, runtime, model, status, metadata) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [
          sessionId,
          userId,
          agent_id,
          agent_version || null,
          project_id || null,
          parent_session_id || null,
          runtime || 'native',
          model || null,
          status || 'created',
          metadata ? JSON.stringify(metadata) : null,
        ]
      );
      await ensureAgentSessionREL(
        db,
        {
          id: sessionId,
          agent_id,
          agent_version: agent_version || null,
          project_id: project_id || null,
          parent_session_id: parent_session_id || null,
          runtime: runtime || 'native',
          model: model || null,
          status: status || 'created',
          metadata: metadata || null,
        },
        userId,
        captureToREL
      );
      return ok(res, { success: true, id: sessionId }, 201);
    }
    if (req.method === 'PATCH') {
      if (!id) return err(res, 'id required', 400);
      const body = req.body || {};
      const updates = [];
      const params = [];
      for (const k of [
        'status',
        'synthesis_status',
        'synthesis_cursor',
        'ended_at',
        'token_usage',
        'cost_usd',
        'metadata',
        'model',
      ]) {
        if (body[k] !== undefined) {
          updates.push(k + ' = ?');
          if (k === 'token_usage' || k === 'metadata') {
            params.push(
              typeof body[k] === 'string' ? body[k] : JSON.stringify(body[k])
            );
          } else {
            params.push(body[k]);
          }
        }
      }
      if (body.status !== undefined) {
        const allowed = [
          'created',
          'active',
          'completed',
          'failed',
          'interrupted',
          'cancelled',
        ];
        if (!allowed.includes(body.status)) {
          return err(
            res,
            'Invalid status; allowed: ' + allowed.join(', '),
            400
          );
        }
      }
      if (
        ['completed', 'failed', 'interrupted', 'cancelled'].includes(
          body.status
        ) &&
        body.ended_at === undefined
      ) {
        updates.push('ended_at = ?');
        params.push(new Date());
      }
      if (updates.length === 0) return ok(res, { success: true });
      params.push(id, userId);
      await db.execute(
        'UPDATE agent_sessions SET ' +
          updates.join(', ') +
          ' WHERE id = ? AND user_id = ?',
        params
      );
      if (body.status !== undefined) {
        await db.execute(
          "UPDATE rel_entities SET status = ?, updated_at = NOW() WHERE uri = ? AND type = 'AgentSession'",
          [body.status, 'brain://agent-session/' + id]
        );
      }
      return ok(res, { success: true });
    }
  }

  if (resource === 'agent-messages') {
    if (req.method === 'GET') {
      if (!session_id) return err(res, 'session_id required', 400);
      const [rows] = await db.execute(
        'SELECT * FROM agent_messages WHERE session_id = ? ORDER BY seq ASC',
        [session_id]
      );
      return ok(res, { messages: rows });
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const {
        session_id: sid,
        seq,
        role,
        content,
        tool_calls,
        tool_results,
        tokens,
        metadata,
      } = body;
      if (!sid || seq === undefined || !role)
        return err(res, 'session_id, seq, role required', 400);
      await db.execute(
        'INSERT INTO agent_messages (id, session_id, seq, role, content, tool_calls, tool_results, tokens, metadata) VALUES (?,?,?,?,?,?,?,?,?)',
        [
          body.id || genId(),
          sid,
          seq,
          role,
          content || null,
          tool_calls ? JSON.stringify(tool_calls) : null,
          tool_results ? JSON.stringify(tool_results) : null,
          tokens ? JSON.stringify(tokens) : null,
          metadata ? JSON.stringify(metadata) : null,
        ]
      );
      return ok(res, { success: true }, 201);
    }
  }

  if (resource === 'agent-events') {
    if (req.method === 'GET') {
      if (!session_id) return err(res, 'session_id required', 400);
      const [rows] = await db.execute(
        'SELECT * FROM agent_events WHERE session_id = ? ORDER BY created_at ASC',
        [session_id]
      );
      return ok(res, { events: rows });
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const {
        session_id: sid,
        kind,
        severity,
        summary,
        payload,
        rel_uri,
      } = body;
      if (!sid || !kind) return err(res, 'session_id, kind required', 400);
      await db.execute(
        'INSERT INTO agent_events (id, session_id, kind, severity, summary, payload, rel_uri) VALUES (?,?,?,?,?,?,?)',
        [
          body.id || genId(),
          sid,
          kind,
          severity || 'info',
          summary || null,
          payload ? JSON.stringify(payload) : null,
          rel_uri || null,
        ]
      );
      return ok(res, { success: true }, 201);
    }
  }

  return err(res, 'Unknown resource', 400);
}

async function ensureAgentSessionREL(db, session, userId, captureToREL) {
  const uri = 'brain://agent-session/' + session.id;
  const meta = session.metadata || {};
  const metadata = {
    session_id: session.id,
    agent_id: session.agent_id,
    agent_version: session.agent_version,
    project_id: session.project_id,
    parent_session_id: session.parent_session_id,
    runtime: session.runtime,
    model: session.model,
    source: 'agent-session',
  };
  try {
    await db.execute(
      `INSERT INTO rel_entities (uri, name, type, domain, status, status_detail, l0_raw, l1_summary, metadata, user_id)
       VALUES (?, ?, 'AgentSession', 'agent', ?, 'agent_session', ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), status = VALUES(status),
         l0_raw = VALUES(l0_raw), l1_summary = VALUES(l1_summary),
         metadata = VALUES(metadata), updated_at = NOW()`,
      [
        uri,
        'AgentSession:' + session.agent_id + ':' + session.id.slice(0, 8),
        session.status || 'created',
        meta.objective || '',
        meta.summary || null,
        JSON.stringify(metadata),
        userId,
      ]
    );
    if (session.agent_id) {
      const agentUri = 'brain://agent/' + session.agent_id;
      await db.execute(
        `INSERT IGNORE INTO rel_entities (uri, name, type, domain, status, status_detail, metadata, user_id)
         VALUES (?, ?, 'Agent', 'agent', 'complete', 'agent_registry', ?, ?)`,
        [
          agentUri,
          session.agent_id,
          JSON.stringify({ agent_id: session.agent_id }),
          userId,
        ]
      );
      await db.execute(
        `INSERT IGNORE INTO rel_entity_links (id, source_uri, target_uri, relation_type) VALUES (?, ?, ?, 'run_by')`,
        [genId(), uri, agentUri]
      );
    }
    if (session.project_id) {
      const projectUri = 'brain://project/' + session.project_id;
      await db.execute(
        `INSERT IGNORE INTO rel_entities (uri, name, type, domain, status, status_detail, metadata, user_id)
         VALUES (?, ?, 'Project', 'project', 'complete', 'agent_session_context', ?, ?)`,
        [
          projectUri,
          session.project_id,
          JSON.stringify({ project_id: session.project_id }),
          userId,
        ]
      );
      await db.execute(
        `INSERT IGNORE INTO rel_entity_links (id, source_uri, target_uri, relation_type) VALUES (?, ?, ?, 'part_of')`,
        [genId(), uri, projectUri]
      );
    }
    if (session.parent_session_id) {
      const parentUri = 'brain://agent-session/' + session.parent_session_id;
      await db.execute(
        `INSERT IGNORE INTO rel_entities (uri, name, type, domain, status, status_detail, metadata, user_id)
         VALUES (?, ?, 'AgentSession', 'agent', 'created', 'agent_session_parent', ?, ?)`,
        [
          parentUri,
          'AgentSession:' + session.parent_session_id.slice(0, 8),
          JSON.stringify({
            session_id: session.parent_session_id,
            source: 'agent-session',
          }),
          userId,
        ]
      );
      await db.execute(
        `INSERT IGNORE INTO rel_entity_links (id, source_uri, target_uri, relation_type) VALUES (?, ?, ?, 'child_of')`,
        [genId(), uri, parentUri]
      );
    }
  } catch (e) {
    console.error('[AgentSessionREL]', e.message);
  }
}
