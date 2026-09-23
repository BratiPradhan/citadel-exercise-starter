import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { redFlags, routing, symptoms } from '../seed.js';
import { decide } from './stateMachine.js';
import type { AgeGroup, ConversationStatus, Decision, InboundSignal, Severity, Step } from './types.js';
import type { WebhookPayload } from './webhookPayload.js';

interface ConversationRow {
  id: string;
  status: ConversationStatus;
  step: Step;
  symptom_tags: string;
  age_group: AgeGroup | null;
  severity: Severity | null;
}

export interface ProcessResult {
  conversationId: string;
  duplicate: boolean;
}

export function processInboundMessage(db: Database.Database, payload: WebhookPayload): ProcessResult {
  const conversation = findOrCreateConversation(db, payload.phone);

  const inserted = insertInboundMessage(db, payload.messageId, conversation.id, payload.signal);
  if (!inserted) {
    return { conversationId: conversation.id, duplicate: true };
  }

  if (conversation.status === 'escalated') {
    // Terminal: stored above, but the assistant never replies again for this conversation.
    return { conversationId: conversation.id, duplicate: false };
  }

  const decision = decide(
    {
      status: conversation.status,
      step: conversation.step,
      symptomTags: JSON.parse(conversation.symptom_tags) as string[],
      ageGroup: conversation.age_group,
      severity: conversation.severity,
    },
    payload.signal,
    { symptoms, redFlags, routing },
  );

  finalizeInboundMeta(db, payload.messageId, payload.signal, decision.addedTags);
  applyDecision(db, conversation.id, decision);

  return { conversationId: conversation.id, duplicate: false };
}

function findOrCreateConversation(db: Database.Database, phone: string): ConversationRow {
  const existing = db
    .prepare(
      `SELECT id, status, step, symptom_tags, age_group, severity
       FROM conversations WHERE phone = ? ORDER BY created_at DESC LIMIT 1`,
    )
    .get(phone) as ConversationRow | undefined;
  if (existing !== undefined) return existing;

  const id = randomUUID();
  db.prepare(`INSERT INTO conversations (id, phone) VALUES (?, ?)`).run(id, phone);
  return { id, status: 'in_progress', step: 'symptom', symptom_tags: '[]', age_group: null, severity: null };
}

/** Inserts the inbound message, keyed by the platform's own message id — a replayed id is a
 * no-op (`.changes === 0`), which is what makes duplicate delivery safe. */
function insertInboundMessage(db: Database.Database, messageId: string, conversationId: string, signal: InboundSignal): boolean {
  const result = db
    .prepare(
      `INSERT INTO messages (id, conversation_id, direction, kind, body)
       VALUES (?, ?, 'inbound', ?, ?)
       ON CONFLICT(id) DO NOTHING`,
    )
    .run(messageId, conversationId, signal.kind, signal.text);
  return result.changes > 0;
}

function finalizeInboundMeta(db: Database.Database, messageId: string, signal: InboundSignal, addedTags: string[]): void {
  const meta: Record<string, unknown> = {};
  if (signal.kind === 'button_reply') meta.buttonId = signal.buttonId;
  if (addedTags.length > 0) meta.extractedTags = addedTags;
  if (Object.keys(meta).length === 0) return;

  db.prepare(`UPDATE messages SET meta = ? WHERE id = ?`).run(JSON.stringify(meta), messageId);
}

function applyDecision(db: Database.Database, conversationId: string, decision: Decision): void {
  const decisionReason =
    decision.routing?.reason ?? (decision.redFlag !== undefined ? `Emergency: ${decision.redFlag.name} (${decision.redFlag.ruleId}).` : null);

  db.prepare(
    `UPDATE conversations
     SET status = ?, step = ?, symptom_tags = ?, age_group = ?, severity = ?,
         department = ?, decision_reason = ?, red_flag_rule_id = ?, red_flag_name = ?, red_flag_matched_tags = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
  ).run(
    decision.nextStatus,
    decision.nextStep,
    JSON.stringify(decision.tags),
    decision.ageGroup,
    decision.severity,
    decision.routing?.department ?? null,
    decisionReason,
    decision.redFlag?.ruleId ?? null,
    decision.redFlag?.name ?? null,
    decision.redFlag !== undefined ? JSON.stringify(decision.redFlag.matchedTags) : null,
    conversationId,
  );

  for (const outbound of decision.outbound) {
    db.prepare(`INSERT INTO messages (id, conversation_id, direction, kind, body, meta) VALUES (?, ?, 'outbound', 'text', ?, ?)`).run(
      randomUUID(),
      conversationId,
      outbound.body,
      outbound.buttons !== undefined ? JSON.stringify({ buttons: outbound.buttons }) : null,
    );
  }
}
