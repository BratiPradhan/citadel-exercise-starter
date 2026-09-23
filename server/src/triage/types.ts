export type AgeGroup = 'child' | 'adult' | 'senior';
export type Severity = 'mild' | 'moderate' | 'severe';
export type ConversationStatus = 'in_progress' | 'routed' | 'escalated';
export type Step = 'symptom' | 'age' | 'severity' | 'done';

/** The triage-relevant fields of a conversation, independent of how they're stored. */
export interface ConversationSnapshot {
  status: ConversationStatus;
  step: Step;
  symptomTags: string[];
  ageGroup: AgeGroup | null;
  severity: Severity | null;
}

/** One inbound message, reduced to what the state machine needs. */
export interface InboundSignal {
  kind: 'text' | 'button_reply';
  /** Free text for a text message, or the button's own label for a button reply (for display). */
  text: string | null;
  /** Set only for a button_reply. */
  buttonId: string | null;
}

export interface OutboundButton {
  id: string;
  label: string;
}

export interface OutboundMessage {
  body: string;
  buttons?: OutboundButton[];
}

export interface RedFlagMatch {
  ruleId: string;
  name: string;
  matchedTags: string[];
}

export interface RoutingDecision {
  department: string;
  reason: string;
}

/** The result of processing one inbound signal against a conversation snapshot. */
export interface Decision {
  /** The full accumulated tag set after this message (snapshot tags ∪ newly extracted tags). */
  tags: string[];
  /** Tags this specific message newly contributed, for per-message audit. */
  addedTags: string[];
  ageGroup: AgeGroup | null;
  severity: Severity | null;
  nextStatus: ConversationStatus;
  nextStep: Step;
  routing?: RoutingDecision;
  redFlag?: RedFlagMatch;
  outbound: OutboundMessage[];
}
