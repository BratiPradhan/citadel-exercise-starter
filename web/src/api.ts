import type { ConversationDetail, ConversationSummary } from './types.js';

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}

export async function listConversations(): Promise<ConversationSummary[]> {
  return json(await fetch('/api/conversations'));
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  return json(await fetch(`/api/conversations/${id}`));
}

export async function getConversationByPhone(phone: string): Promise<ConversationDetail | null> {
  const summaryResponse = await fetch(`/api/conversations/by-phone/${encodeURIComponent(phone)}`);
  if (summaryResponse.status === 404) return null;
  const summary = await json<ConversationSummary>(summaryResponse);
  return getConversation(summary.id);
}

export async function acknowledge(id: string): Promise<void> {
  await json(await fetch(`/api/conversations/${id}/acknowledge`, { method: 'POST' }));
}

async function postWebhook(message: unknown): Promise<void> {
  await json(
    await fetch('/api/webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event: 'message.received', message }),
    }),
  );
}

export function sendText(phone: string, body: string): Promise<void> {
  return postWebhook({ id: crypto.randomUUID(), from: phone, timestamp: new Date().toISOString(), type: 'text', text: { body } });
}

export function sendButtonReply(phone: string, id: string, title: string): Promise<void> {
  return postWebhook({
    id: crypto.randomUUID(),
    from: phone,
    timestamp: new Date().toISOString(),
    type: 'button_reply',
    button_reply: { id, title },
  });
}
