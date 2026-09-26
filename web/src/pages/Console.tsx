import { useCallback, useEffect, useState } from 'react';
import { acknowledge, getConversation, listConversations } from '../api.js';
import { ChatThread } from '../components/ChatThread.js';
import { StatusBadge } from '../components/StatusBadge.js';
import type { ConversationDetail, ConversationSummary } from '../types.js';

const POLL_INTERVAL_MS = 3000;

export function Console() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);

  const refreshList = useCallback(async () => {
    try {
      setConversations(await listConversations());
    } catch {
      // Keep showing the last good list on a transient polling failure.
    }
  }, []);

  useEffect(() => {
    void refreshList();
    const interval = window.setInterval(() => void refreshList(), POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [refreshList]);

  const refreshDetail = useCallback(async (id: string) => {
    try {
      setDetail(await getConversation(id));
    } catch {
      // ignore transient failure
    }
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      return;
    }
    void refreshDetail(selectedId);
    const interval = window.setInterval(() => void refreshDetail(selectedId), POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [selectedId, refreshDetail]);

  async function handleAcknowledge() {
    if (selectedId === null) return;
    await acknowledge(selectedId);
    await refreshDetail(selectedId);
    await refreshList();
  }

  return (
    <div className="console">
      <div className="table-scroll">
        <table className="conversation-list">
          <thead>
            <tr>
              <th>Phone</th>
              <th>Status</th>
              <th>Department</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {conversations.map((conversation) => (
              <tr
                key={conversation.id}
                className={conversation.status === 'escalated' ? 'row-escalated' : ''}
                onClick={() => setSelectedId(conversation.id)}
                aria-selected={conversation.id === selectedId}
              >
                <td>{conversation.phone}</td>
                <td>
                  <StatusBadge status={conversation.status} />
                  {conversation.status === 'escalated' && conversation.acknowledgedAt === null ? (
                    <span className="alert-icon" title="Needs acknowledgement">
                      ⚠
                    </span>
                  ) : null}
                </td>
                <td>{conversation.department ?? '—'}</td>
                <td>{new Date(conversation.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
            {conversations.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-hint">
                  No conversations yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="conversation-detail">
        {detail === null ? (
          <p className="empty-hint">Select a conversation to see its history and how the assistant reached its answer.</p>
        ) : (
          <>
            <h3>
              {detail.phone} <StatusBadge status={detail.status} />
            </h3>

            <dl className="detail-summary">
              <dt>Age group</dt>
              <dd>{detail.ageGroup ?? '—'}</dd>
              <dt>Severity</dt>
              <dd>{detail.severity ?? '—'}</dd>
              <dt>Symptom tags</dt>
              <dd>
                {detail.symptomTags.length > 0 ? (
                  <span className="tag-list">
                    {detail.symptomTags.map((tag) => (
                      <span key={tag} className="tag-chip">
                        {tag}
                      </span>
                    ))}
                  </span>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Department</dt>
              <dd>{detail.department ?? '—'}</dd>
              <dt>Reasoning</dt>
              <dd>{detail.decisionReason ?? '—'}</dd>
              {detail.redFlag !== null ? (
                <>
                  <dt>Red flag</dt>
                  <dd>
                    {detail.redFlag.name} ({detail.redFlag.ruleId})
                  </dd>
                </>
              ) : null}
            </dl>

            {detail.status === 'escalated' ? (
              <div className="acknowledge-panel">
                {detail.acknowledgedAt === null ? (
                  <button type="button" onClick={() => void handleAcknowledge()}>
                    Acknowledge
                  </button>
                ) : (
                  <p className="acknowledged-note">Acknowledged at {new Date(detail.acknowledgedAt).toLocaleString()}</p>
                )}
              </div>
            ) : null}

            <h4>Transcript</h4>
            <ChatThread messages={detail.messages} />
          </>
        )}
      </div>
    </div>
  );
}
