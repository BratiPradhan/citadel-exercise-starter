import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { getConversationByPhone, sendButtonReply, sendText } from '../api.js';
import { ChatThread } from '../components/ChatThread.js';
import type { ConversationDetail } from '../types.js';
import { validatePhone } from '../validation.js';

const STORAGE_KEY = 'citadel.simulator.phone';
const POLL_INTERVAL_MS = 2000;
const PHONE_MAX_LENGTH = 10;

function randomPhone(): string {
  return String(Math.floor(1_000_000_000 + Math.random() * 8_999_999_999));
}

function loadStoredPhone(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    // A stored value from before phone validation existed (or from a stale format) shouldn't
    // leave the simulator stuck on an unusable number — fall back to a fresh, valid one instead.
    return stored !== null && validatePhone(stored) === null ? stored : randomPhone();
  } catch {
    return randomPhone();
  }
}

export function Simulator() {
  const [phone, setPhone] = useState(loadStoredPhone);
  const [conversation, setConversation] = useState<ConversationDetail | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const phoneError = validatePhone(phone);
  const phoneValid = phoneError === null;

  const refresh = useCallback(async (forPhone: string) => {
    try {
      setConversation(await getConversationByPhone(forPhone));
    } catch {
      // A transient polling failure shouldn't clear what's already on screen.
    }
  }, []);

  useEffect(() => {
    setConversation(null);
    if (!phoneValid) return;

    try {
      localStorage.setItem(STORAGE_KEY, phone);
    } catch {
      // Private browsing or a blocked storage API — the simulator still works without persistence.
    }

    void refresh(phone);
    const interval = window.setInterval(() => void refresh(phone), POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [phone, phoneValid, refresh]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (body === '' || !phoneValid) return;

    setSending(true);
    try {
      await sendText(phone, body);
      setDraft('');
      await refresh(phone);
    } finally {
      setSending(false);
    }
  }

  async function handleButtonTap(id: string, title: string) {
    setSending(true);
    try {
      await sendButtonReply(phone, id, title);
      await refresh(phone);
    } finally {
      setSending(false);
    }
  }

  const escalated = conversation?.status === 'escalated';

  return (
    <div className="simulator">
      <div className="simulator-toolbar">
        <label className="phone-field">
          Phone number
          <input
            type="tel"
            inputMode="numeric"
            maxLength={PHONE_MAX_LENGTH}
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, PHONE_MAX_LENGTH))}
            aria-invalid={!phoneValid}
          />
          {phoneError !== null ? <span className="field-error">{phoneError}</span> : null}
        </label>
        <button type="button" disabled={!phoneValid} onClick={() => setPhone('')}>
          New conversation
        </button>
      </div>

      <div className="phone-frame">
        <div className="phone-header">Citadel Health</div>

        <div className="phone-screen">
          {conversation === null || conversation.messages.length === 0 ? (
            <p className="empty-hint">Hello, this is Citadel Health. Please describe your main health problem in your own words.</p>
          ) : (
            <ChatThread messages={conversation.messages} onButtonTap={handleButtonTap} disabled={sending || escalated || !phoneValid} />
          )}
        </div>

        {escalated ? (
          <p className="escalated-note">
            This conversation has been escalated. A staff member will take over — further messages are still received, but there will
            be no more automated replies.
          </p>
        ) : null}

        <form className="composer" onSubmit={handleSend}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={phoneValid ? 'Type a message…' : 'Enter a valid phone number first'}
            disabled={sending || !phoneValid}
          />
          <button type="submit" disabled={sending || !phoneValid || draft.trim() === ''}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
