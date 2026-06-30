// Session + message persistence helpers.

import { query } from '../db/pool.js';

export async function createSession({ language = 'en', latitude = null, longitude = null } = {}) {
  const { rows } = await query(
    `INSERT INTO sessions (language, latitude, longitude)
     VALUES ($1, $2, $3) RETURNING *`,
    [language, latitude, longitude]
  );
  return rows[0];
}

export async function getSession(sessionId) {
  const { rows } = await query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
  return rows[0] || null;
}

export async function getSessionWithMessages(sessionId) {
  const session = await getSession(sessionId);
  if (!session) return null;
  const { rows: messages } = await query(
    'SELECT * FROM messages WHERE session_id = $1 ORDER BY created_at ASC',
    [sessionId]
  );
  return { ...session, messages };
}

export async function updateSessionState(sessionId, { emergencyType, severity, triageState }) {
  const { rows } = await query(
    `UPDATE sessions
     SET current_emergency = COALESCE($2, current_emergency),
         current_severity  = COALESCE($3, current_severity),
         triage_state      = COALESCE($4, triage_state)
     WHERE id = $1 RETURNING *`,
    [
      sessionId,
      emergencyType || null,
      severity || null,
      triageState ? JSON.stringify(triageState) : null,
    ]
  );
  return rows[0] || null;
}

export async function addMessage(sessionId, { role, content, severity = null, emergencyType = null, metadata = {} }) {
  const { rows } = await query(
    `INSERT INTO messages (session_id, role, content, severity, emergency_type, metadata)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [sessionId, role, content, severity, emergencyType, JSON.stringify(metadata)]
  );
  return rows[0];
}

export async function recordTriageStep(sessionId, { stepNumber, question, userAnswer, branch, severity }) {
  const { rows } = await query(
    `INSERT INTO triage_steps (session_id, step_number, question, user_answer, branch, severity)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [sessionId, stepNumber, question, userAnswer || null, branch || null, severity || null]
  );
  return rows[0];
}
