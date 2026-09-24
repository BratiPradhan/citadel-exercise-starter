export type ConversationStatus = 'in_progress' | 'routed' | 'escalated';
export type Step = 'symptom' | 'age' | 'severity' | 'done';

export interface RedFlagInfo {
  ruleId: string;
  name: string;
  matchedTags: string[];
}

export interface MessageButton {
  id: string;
  label: string;
}

export interface MessageMeta {
  buttons?: MessageButton[];
  buttonId?: string;
  extractedTags?: string[];
}

export interface MessageDto {
  id: string;
  direction: 'inbound' | 'outbound';
  kind: 'text' | 'button_reply';
  body: string | null;
  meta: MessageMeta | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  phone: string;
  status: ConversationStatus;
  step: Step;
  symptomTags: string[];
  ageGroup: string | null;
  severity: string | null;
  department: string | null;
  decisionReason: string | null;
  redFlag: RedFlagInfo | null;
  acknowledgedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: MessageDto[];
}
