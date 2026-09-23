import { Router } from 'express';
import { db } from '../db.js';
import type { AgeGroup, ConversationStatus, Severity, Step } from '../triage/types.js';

export const conversationsRouter = Router();

interface ConversationRow {
  id: string;
  phone: string;
  status: ConversationStatus;
  step: Step;
  symptom_tags: string;
  age_group: AgeGroup | null;
  severity: Severity | null;
  department: string | null;
  decision_reason: string | null;
  red_flag_rule_id: string | null;
  red_flag_name: string | null;
  red_flag_matched_tags: string | null;
  acknowledged_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  direction: 'inbound' | 'outbound';
  kind: 'text' | 'button_reply';
  body: string | null;
  meta: string | null;
  created_at: string;
}

function serializeConversation(row: ConversationRow) {
  return {
    id: row.id,
    phone: row.phone,
    status: row.status,
    step: row.step,
    symptomTags: JSON.parse(row.symptom_tags) as string[],
    ageGroup: row.age_group,
    severity: row.severity,
    department: row.department,
    decisionReason: row.decision_reason,
    redFlag:
      row.red_flag_rule_id !== null
        ? { ruleId: row.red_flag_rule_id, name: row.red_flag_name, matchedTags: JSON.parse(row.red_flag_matched_tags ?? '[]') as string[] }
        : null,
    acknowledgedAt: row.acknowledged_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeMessage(row: MessageRow) {
  return {
    id: row.id,
    direction: row.direction,
    kind: row.kind,
    body: row.body,
    meta: row.meta !== null ? JSON.parse(row.meta) : null,
    createdAt: row.created_at,
  };
}

// Escalated conversations sort first, regardless of how recently they were updated — that's what
// makes them impossible to miss in a busy list.
conversationsRouter.get('/', (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM conversations ORDER BY CASE status WHEN 'escalated' THEN 0 ELSE 1 END, updated_at DESC`)
    .all() as ConversationRow[];
  res.json(rows.map(serializeConversation));
});

conversationsRouter.get('/by-phone/:phone', (req, res) => {
  const row = db.prepare(`SELECT * FROM conversations WHERE phone = ? ORDER BY created_at DESC LIMIT 1`).get(req.params.phone) as
    | ConversationRow
    | undefined;
  if (row === undefined) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  res.json(serializeConversation(row));
});

conversationsRouter.get('/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(req.params.id) as ConversationRow | undefined;
  if (row === undefined) {
    res.status(404).json({ error: 'not found' });
    return;
  }

  const messages = db
    .prepare(`SELECT id, direction, kind, body, meta, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC`)
    .all(row.id) as MessageRow[];

  res.json({ ...serializeConversation(row), messages: messages.map(serializeMessage) });
});

conversationsRouter.post('/:id/acknowledge', (req, res) => {
  const row = db.prepare(`SELECT status FROM conversations WHERE id = ?`).get(req.params.id) as { status: ConversationStatus } | undefined;
  if (row === undefined) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  if (row.status !== 'escalated') {
    res.status(400).json({ error: 'only escalated conversations can be acknowledged' });
    return;
  }

  db.prepare(`UPDATE conversations SET acknowledged_at = datetime('now') WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});
