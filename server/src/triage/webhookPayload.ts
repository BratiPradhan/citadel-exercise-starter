import type { InboundSignal } from './types.js';

export interface WebhookPayload {
  messageId: string;
  phone: string;
  signal: InboundSignal;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Parses the webhook's wire format into what the triage pipeline needs. Isolated here so the one
 * unverified assumption about payload shape lives in a single, easily-swapped place. */
export function parseWebhookPayload(body: unknown): WebhookPayload | null {
  const root = asRecord(body);
  if (root === null || root.event !== 'message.received') return null;

  const message = asRecord(root.message);
  if (message === null) return null;

  const messageId = asString(message.id);
  const phone = asString(message.from);
  if (messageId === null || phone === null) return null;

  if (message.type === 'text') {
    const text = asString(asRecord(message.text)?.body);
    if (text === null) return null;
    return { messageId, phone, signal: { kind: 'text', text, buttonId: null } };
  }

  if (message.type === 'button_reply') {
    const buttonReply = asRecord(message.button_reply);
    const buttonId = asString(buttonReply?.id);
    const title = asString(buttonReply?.title);
    if (buttonId === null || title === null) return null;
    return { messageId, phone, signal: { kind: 'button_reply', text: title, buttonId } };
  }

  return null;
}
