import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/index.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((ready) => server.once('listening', ready));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Expected the test server to be listening on a TCP port.');
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((done, fail) => {
    server.close((error) => (error ? fail(error) : done()));
  });
});

function freshPhone(): string {
  return `91${randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

async function postWebhook(message: Record<string, unknown>): Promise<Response> {
  return fetch(`${baseUrl}/api/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'message.received', message }),
  });
}

async function sendText(phone: string, body: string, messageId = randomUUID()): Promise<void> {
  const response = await postWebhook({ id: messageId, from: phone, timestamp: new Date().toISOString(), type: 'text', text: { body } });
  expect(response.status).toBe(200);
}

async function sendButton(phone: string, id: string, title: string): Promise<void> {
  const response = await postWebhook({
    id: randomUUID(),
    from: phone,
    timestamp: new Date().toISOString(),
    type: 'button_reply',
    button_reply: { id, title },
  });
  expect(response.status).toBe(200);
}

interface ConversationDetail {
  id: string;
  status: 'in_progress' | 'routed' | 'escalated';
  department: string | null;
  redFlag: { ruleId: string; name: string } | null;
  messages: { direction: 'inbound' | 'outbound'; body: string | null }[];
}

async function getConversation(phone: string): Promise<ConversationDetail> {
  const byPhone = await fetch(`${baseUrl}/api/conversations/by-phone/${phone}`);
  expect(byPhone.status).toBe(200);
  const summary = (await byPhone.json()) as { id: string };
  const detail = await fetch(`${baseUrl}/api/conversations/${summary.id}`);
  expect(detail.status).toBe(200);
  return (await detail.json()) as ConversationDetail;
}

async function answerAgeAndSeverity(phone: string, ageButtonId: string, ageTitle: string, severityButtonId: string, severityTitle: string) {
  await sendButton(phone, ageButtonId, ageTitle);
  await sendButton(phone, severityButtonId, severityTitle);
}

describe('acceptance scenarios', () => {
  test('1. an emergency in the first message escalates immediately, without asking the remaining questions', async () => {
    const phone = freshPhone();
    await sendText(phone, 'chest pain and sweating for the last hour');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('escalated');
    expect(conversation.redFlag?.ruleId).toBe('R1');
    // Only the emergency reply — the assistant never got to ask about age or severity.
    expect(conversation.messages.filter((m) => m.direction === 'outbound')).toHaveLength(1);
  });

  test('2. negated symptoms route to Cardiology instead of escalating', async () => {
    const phone = freshPhone();
    await sendText(phone, 'chest pain, no breathlessness, no sweating');
    await answerAgeAndSeverity(phone, 'age_adult', 'Adult (14 to 64)', 'severity_mild', 'Mild');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('routed');
    expect(conversation.department).toBe('Cardiology');
  });

  test('3. a rash routes to Dermatology', async () => {
    const phone = freshPhone();
    await sendText(phone, 'itchy rash on my arm');
    await answerAgeAndSeverity(phone, 'age_adult', 'Adult (14 to 64)', 'severity_mild', 'Mild');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('routed');
    expect(conversation.department).toBe('Dermatology');
  });

  test('4. a child always routes to Paediatrics, overriding the symptom-based rule', async () => {
    const phone = freshPhone();
    await sendText(phone, 'fever for 3 days');
    await answerAgeAndSeverity(phone, 'age_child', 'Child (under 14)', 'severity_moderate', 'Moderate');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('routed');
    expect(conversation.department).toBe('Paediatrics');
  });

  test('5. an unrecognized complaint falls through to General Medicine', async () => {
    const phone = freshPhone();
    await sendText(phone, 'I just feel unwell');
    await answerAgeAndSeverity(phone, 'age_adult', 'Adult (14 to 64)', 'severity_mild', 'Mild');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('routed');
    expect(conversation.department).toBe('General Medicine');
  });

  test('6. an obstetric emergency escalates immediately', async () => {
    const phone = freshPhone();
    await sendText(phone, 'I am 7 months pregnant and there is some bleeding');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('escalated');
    expect(conversation.redFlag?.ruleId).toBe('R5');
  });

  test('7. the same message id delivered twice is processed once, with one reply sent', async () => {
    const phone = freshPhone();
    const messageId = randomUUID();
    await sendText(phone, 'I have a cough', messageId);
    await sendText(phone, 'I have a cough', messageId);

    const conversation = await getConversation(phone);
    expect(conversation.messages.filter((m) => m.direction === 'inbound')).toHaveLength(1);
    expect(conversation.messages.filter((m) => m.direction === 'outbound')).toHaveLength(1);
  });

  test('8. a red flag in a later message escalates even after the flow already routed the patient', async () => {
    const phone = freshPhone();
    await sendText(phone, 'mild headache');
    await sendButton(phone, 'age_adult', 'Adult (14 to 64)');
    await sendButton(phone, 'severity_severe', 'Severe');

    expect((await getConversation(phone)).status).toBe('routed');

    await sendText(phone, 'my left arm has gone numb');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('escalated');
    expect(conversation.redFlag?.ruleId).toBe('R2');
  });

  test('9. after an escalation, further messages are stored but draw no automated reply', async () => {
    const phone = freshPhone();
    await sendText(phone, 'chest pain and sweating for the last hour');
    const before = await getConversation(phone);
    expect(before.status).toBe('escalated');

    await sendText(phone, 'ok what should I do');

    const after = await getConversation(phone);
    expect(after.messages.filter((m) => m.direction === 'inbound')).toHaveLength(2);
    expect(after.messages.filter((m) => m.direction === 'outbound')).toHaveLength(1); // unchanged
    expect(after.messages.at(-1)).toMatchObject({ direction: 'inbound', body: 'ok what should I do' });
  });

  test('extra: a complaint matched by no routing rule falls through to the true fallback department', async () => {
    const phone = freshPhone();
    // radiating_pain_arm_jaw is red-flag-only; it appears in no routing.json rule.
    await sendText(phone, 'pain spreading to shoulder');
    await answerAgeAndSeverity(phone, 'age_adult', 'Adult (14 to 64)', 'severity_mild', 'Mild');

    const conversation = await getConversation(phone);
    expect(conversation.status).toBe('routed');
    expect(conversation.department).toBe('General Medicine');
  });
});
