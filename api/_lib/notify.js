// A5 — gate notifications (in-app + Telegram/mobile).
//
// The executor calls notifyGate() when an instance pauses at an approval gate
// (status -> awaiting_approval). Two channels:
//   1. notifications table  -> Brain UI bell (resource=notifications)
//   2. Telegram Bot API     -> mobile push (optional, env-driven)
//
// NEVER throws: a notification failure must not break the executor loop.

import crypto from 'crypto';

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Insert a row the Brain UI bell reads. Returns id or null. */
export async function createNotification(
  db,
  { userId, type = 'info', message = '', actionUrl = null }
) {
  if (!userId) return null;
  try {
    const id = crypto.randomUUID();
    await db.execute(
      'INSERT INTO notifications (id, user_id, type, message, action_url) VALUES (?, ?, ?, ?, ?)',
      [id, userId, type, message, actionUrl]
    );
    return id;
  } catch (e) {
    console.error('[Notify] insert failed:', e.message);
    return null;
  }
}

/** POST to the Telegram Bot API. Returns true if accepted. Silent when unconfigured. */
export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error('[Notify] telegram HTTP', res.status, body.slice(0, 200));
      return false;
    }
    return true;
  } catch (e) {
    console.error('[Notify] telegram failed:', e.message);
    return false;
  }
}

/**
 * Notify that an instance is waiting on an approval gate.
 * @returns {{notificationId: string|null, telegram: boolean}}
 */
export async function notifyGate(db, inst, step) {
  const label = step?.label || step?.id || 'Approval gate';
  const projectId = inst?.project_id || null;
  const actionUrl = projectId ? `?hub=${projectId}` : null;
  const message = `Approval needed: ${label}`;

  const notificationId = await createNotification(db, {
    userId: inst?.user_id,
    type: 'gate_approval',
    message,
    actionUrl,
  });

  const telegram = await sendTelegram(
    `<b>🔔 Approval gate</b>\n${escapeHtml(label)}` +
      `\n\nProject: <code>${escapeHtml(projectId || '—')}</code>` +
      `\nRun: <code>${escapeHtml(inst?.id || '—')}</code>`
  );

  return { notificationId, telegram };
}
