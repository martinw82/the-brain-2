export function parseEntityMetadata(entity) {
  const raw = entity?.metadata;
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

export async function updateAgentSessionSynthesis(db, entity, status, cursor) {
  const meta = parseEntityMetadata(entity);
  if (meta.source !== 'agent-session' || !meta.session_id) return;
  const advance = status === 'complete';
  const cursorValue =
    cursor !== undefined ? cursor : advance ? meta.message_seq_end : null;
  if (advance && cursorValue !== undefined && cursorValue !== null) {
    await db.execute(
      `UPDATE agent_sessions SET synthesis_status = ?, synthesis_cursor = GREATEST(COALESCE(synthesis_cursor, 0), ?) WHERE id = ?`,
      [status, cursorValue, meta.session_id]
    );
  } else {
    await db.execute(
      `UPDATE agent_sessions SET synthesis_status = ? WHERE id = ?`,
      [status, meta.session_id]
    );
  }
}

export function checkpointFailureStatus(entity) {
  const meta = parseEntityMetadata(entity);
  if (meta.source !== 'agent-session') {
    return { status: 'failed', statusDetail: 'parse_error' };
  }
  const match = /^agent_checkpoint_retry_(\d+)$/.exec(
    entity.status_detail || ''
  );
  const priorRetries = match ? Number(match[1]) : 0;
  const nextRetry = priorRetries + 1;
  if (nextRetry > 3) {
    return { status: 'failed', statusDetail: 'parse_error' };
  }
  return {
    status: 'pending_synthesis',
    statusDetail: `agent_checkpoint_retry_${nextRetry}`,
  };
}
