import type { ConversationStatus } from '../types.js';

const LABELS: Record<ConversationStatus, string> = {
  in_progress: 'In progress',
  routed: 'Routed',
  escalated: 'Escalated',
};

export function StatusBadge({ status }: { status: ConversationStatus }) {
  return <span className={`status-badge status-${status}`}>{LABELS[status]}</span>;
}
