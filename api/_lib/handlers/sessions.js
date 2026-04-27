// Handler for session-related resources: sessions, comments, daily-checkins, training-logs, weekly-reviews
// Extracted from api/data.js

import crypto from 'crypto';

export default async function handleSessions(
  req,
  res,
  { db, userId, ok, err, limit, captureToREL }
) {
  const {
    resource,
    id: resourceId,
    project_id,
    file_path,
    date,
    days,
    weeks,
  } = req.query;

  // ── SESSIONS ──────────────────────────────────────────────
  if (resource === 'sessions') {
     if (req.method === 'GET') {
       const lim = parseInt(limit || '20');
       const safeLimit = Math.min(100, Math.max(1, lim));
       const [rows] = await db.execute(
         `SELECT * FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
         [userId]
       );
       return ok(res, { sessions: rows });
     }
    if (req.method === 'POST') {
      const {
        project_id: pid,
        duration_s,
        log,
        started_at,
        ended_at,
      } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO sessions (id, user_id, project_id, duration_s, log, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          userId,
          pid || null,
          duration_s || 0,
          log || '',
          started_at || null,
          ended_at || null,
        ]
      );
      return ok(res, { success: true, id }, 201);
    }
  }

  // ── COMMENTS ─────────────────────────────────────────────
  if (resource === 'comments') {
    if (req.method === 'GET') {
      if (!project_id || !file_path)
        return err(res, 'project_id and file_path required');
      const [rows] = await db.execute(
        'SELECT * FROM comments WHERE user_id = ? AND project_id = ? AND file_path = ? ORDER BY created_at ASC',
        [userId, project_id, file_path]
      );
      return ok(res, { comments: rows });
    }
    if (req.method === 'POST') {
      const { project_id: pid, file_path: fp, text } = req.body || {};
      if (!pid || !fp || !text)
        return err(res, 'project_id, file_path and text required');
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO comments (id, user_id, project_id, file_path, text) VALUES (?, ?, ?, ?, ?)',
        [id, userId, pid, fp, text]
      );
      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { resolved } = req.body || {};
      await db.execute(
        'UPDATE comments SET resolved = ? WHERE id = ? AND user_id = ?',
        [resolved ? 1 : 0, resourceId, userId]
      );
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute('DELETE FROM comments WHERE id = ? AND user_id = ?', [
        resourceId,
        userId,
      ]);
      return ok(res, { success: true });
    }
  }

  // ── DAILY CHECKINS (Phase 2.5) ────────────────────────────────
  if (resource === 'daily-checkins') {
    if (req.method === 'GET') {
      const checkDate = date || new Date().toISOString().split('T')[0];
      const [rows] = await db.execute(
        'SELECT * FROM daily_checkins WHERE user_id = ? AND date = ?',
        [userId, checkDate]
      );
      return ok(res, { checkin: rows[0] || null });
    }
    if (req.method === 'POST') {
      const {
        date: checkDate,
        sleep_hours,
        energy_level,
        gut_symptoms,
        training_done,
        notes,
      } = req.body || {};
      const checkinDate = checkDate || new Date().toISOString().split('T')[0];
      const id = crypto.randomUUID();
      await db.execute(
        `INSERT INTO daily_checkins (id, user_id, date, sleep_hours, energy_level, gut_symptoms, training_done, notes) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE sleep_hours = VALUES(sleep_hours), energy_level = VALUES(energy_level), 
         gut_symptoms = VALUES(gut_symptoms), training_done = VALUES(training_done), notes = VALUES(notes)`,
        [
          id,
          userId,
          checkinDate,
          sleep_hours,
          energy_level,
          gut_symptoms,
          training_done ? 1 : 0,
          notes,
        ]
      );

      // Also write to REL (shadow copy)
      if (captureToREL) {
        await captureToREL(db, {
          type: 'DailyCheckin',
          name: `Check-in ${checkinDate}`,
          content: `Sleep: ${sleep_hours}h, Energy: ${energy_level}, Gut: ${gut_symptoms}, Trained: ${training_done ? 'Yes' : 'No'}. ${notes || ''}`,
          metadata: {
            sleep_hours,
            energy_level,
            gut_symptoms,
            training_done: !!training_done,
            notes,
          },
          area_uri: 'area:health',
          userId,
        });
      }

      return ok(res, { success: true, id }, 201);
    }
  }

  // ── TRAINING LOGS (Phase 2.6) ────────────────────────────────
  if (resource === 'training-logs') {
    if (req.method === 'GET') {
      const lookbackDays = parseInt(days || '7');
      const [rows] = await db.execute(
        'SELECT * FROM training_logs WHERE user_id = ? AND date >= DATE_SUB(CURDATE(), INTERVAL ? DAY) ORDER BY date DESC',
        [userId, lookbackDays]
      );
      return ok(res, { logs: rows });
    }
    if (req.method === 'POST') {
      const {
        date: logDate,
        duration_minutes,
        type,
        notes,
        energy_after,
      } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute(
        'INSERT INTO training_logs (id, user_id, date, duration_minutes, type, notes, energy_after) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          id,
          userId,
          logDate || new Date().toISOString().split('T')[0],
          duration_minutes,
          type || 'solo',
          notes || '',
          energy_after,
        ]
      );

      // Also write to REL (shadow copy)
      if (captureToREL) {
        await captureToREL(db, {
          type: 'TrainingLog',
          name: `Training ${logDate || new Date().toISOString().split('T')[0]}`,
          content: `${type || 'solo'} — ${duration_minutes}min. ${notes || ''}`,
          metadata: {
            duration_minutes,
            type: type || 'solo',
            energy_after,
            notes,
          },
          area_uri: 'area:health',
          userId,
        });
      }

      return ok(res, { success: true, id }, 201);
    }
    if (req.method === 'PUT' && resourceId) {
      const { duration_minutes, type, notes, energy_after } = req.body || {};
      const fields = [],
        values = [];
      if (duration_minutes !== undefined) {
        fields.push('duration_minutes = ?');
        values.push(duration_minutes);
      }
      if (type) {
        fields.push('type = ?');
        values.push(type);
      }
      if (notes !== undefined) {
        fields.push('notes = ?');
        values.push(notes);
      }
      if (energy_after !== undefined) {
        fields.push('energy_after = ?');
        values.push(energy_after);
      }
      if (fields.length) {
        values.push(resourceId, userId);
        await db.execute(
          `UPDATE training_logs SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          values
        );
      }
      return ok(res, { success: true });
    }
    if (req.method === 'DELETE' && resourceId) {
      await db.execute(
        'DELETE FROM training_logs WHERE id = ? AND user_id = ?',
        [resourceId, userId]
      );
      return ok(res, { success: true });
    }
  }

  // ── WEEKLY REVIEW (Phase 2.9) ─────────────────────────────────
  if (resource === 'weekly-review') {
    if (req.method === 'GET') {
      const weekStart = req.query.week;
      if (weekStart) {
        const [rows] = await db.execute(
          'SELECT * FROM weekly_reviews WHERE user_id = ? AND week_start = ?',
          [userId, weekStart]
        );
        const review = rows[0] || null;

        // Compute week boundaries (inclusive start, exclusive end)
        const start = new Date(weekStart);
        const end = new Date(start);
        end.setDate(start.getDate() + 7);
        const nextMondayStr = end.toISOString().split('T')[0];

        // Aggregation queries (all in parallel)
        const [
          sessionsRows,
          trainingRows,
          outreachRows,
          checkinRows,
          stagingCount,
        ] = await Promise.all([
          // Sessions with project names
          db
            .execute(
              `SELECT s.duration_s, s.log, p.name as project_name
             FROM sessions s
             LEFT JOIN projects p ON s.project_id = p.id
             WHERE s.user_id = ? AND s.created_at >= ? AND s.created_at < ?`,
              [userId, start, end]
            )
            .then((r) => r[0]),
          // Training logs
          db
            .execute(
              `SELECT duration_minutes FROM training_logs WHERE user_id = ? AND date >= ? AND date < ?`,
              [userId, weekStart, nextMondayStr]
            )
            .then((r) => r[0]),
          // Outreach log
          db
            .execute(
              `SELECT * FROM outreach_log WHERE user_id = ? AND date >= ? AND date < ?`,
              [userId, weekStart, nextMondayStr]
            )
            .then((r) => r[0]),
          // Daily checkins
          db
            .execute(
              `SELECT sleep_hours, energy_level FROM daily_checkins WHERE user_id = ? AND date >= ? AND date < ?`,
              [userId, weekStart, nextMondayStr]
            )
            .then((r) => r[0]),
           // Staging done count: items that left 'in-review' (approved/rejected/deferred) in this week
           // Use filed_at column (set when item is filed or status changes). Backfilled for existing rows.
           db
             .execute(
               `SELECT COUNT(*) as cnt FROM staging WHERE user_id = ? AND status != 'in-review' AND filed_at >= ? AND filed_at < ?`,
               [userId, start, end]
             )
             .then((r) => r[0][0]?.cnt || 0),
        ]);

        // Compute stats
        const sessionCount = sessionsRows.length;
        const sessionMinutes = sessionsRows.reduce(
          (sum, s) => sum + (Math.round(s.duration_s / 60) || 0),
          0
        );

        const trainingCount = trainingRows.length;
        const trainingMinutes = trainingRows.reduce(
          (sum, t) => sum + (t.duration_minutes || 0),
          0
        );

        const outreachCount = outreachRows.length;

        const checkinCount = checkinRows.length;
        const avgEnergy = checkinCount
          ? checkinRows.reduce((sum, c) => sum + (c.energy_level || 0), 0) /
            checkinCount
          : 0;
        const avgSleep = checkinCount
          ? checkinRows.reduce((sum, c) => sum + (c.sleep_hours || 0), 0) /
            checkinCount
          : 0;

        const stats = {
          sessions: sessionCount,
          session_minutes: sessionMinutes,
          training_count: trainingCount,
          training_minutes: trainingMinutes,
          outreach_count: outreachCount,
          checkin_days: checkinCount,
          avg_energy: Math.round(avgEnergy * 10) / 10,
          avg_sleep: Math.round(avgSleep * 10) / 10,
          staging_done: stagingCount,
        };

        // Transform sessions for UI
        const sessions = sessionsRows.map((s) => ({
          project_name: s.project_name || 'unknown',
          duration_s: s.duration_s,
          log: s.log || '',
        }));

        return ok(res, { review, stats, sessions });
       } else {
         const listCount = parseInt(req.query.list || '8');
         const safeLimit = Math.min(100, Math.max(1, listCount));
         const [rows] = await db.execute(
           `SELECT * FROM weekly_reviews WHERE user_id = ? ORDER BY week_start DESC LIMIT ${safeLimit}`,
           [userId]
         );
         return ok(res, { reviews: rows });
       }
    }
    if (req.method === 'POST') {
      const {
        week_start,
        data_json,
        what_shipped,
        what_blocked,
        next_priority,
        ai_analysis,
      } = req.body || {};
      const id = crypto.randomUUID();
      await db.execute(
        `INSERT INTO weekly_reviews (id, user_id, week_start, data_json, what_shipped, what_blocked, next_priority, ai_analysis) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE data_json = VALUES(data_json), what_shipped = VALUES(what_shipped),
         what_blocked = VALUES(what_blocked), next_priority = VALUES(next_priority), ai_analysis = VALUES(ai_analysis)`,
        [
          id,
          userId,
          week_start,
          JSON.stringify(data_json || {}),
          what_shipped,
          what_blocked,
          next_priority,
          ai_analysis,
        ]
      );
      return ok(res, { success: true, id }, 201);
    }
  }

  return null; // Not handled
}
