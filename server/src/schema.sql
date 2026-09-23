CREATE TABLE IF NOT EXISTS conversations (
  id                    TEXT PRIMARY KEY,
  phone                 TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'in_progress'
                          CHECK (status IN ('in_progress','routed','escalated')),
  step                  TEXT NOT NULL DEFAULT 'symptom'
                          CHECK (step IN ('symptom','age','severity','done')),
  symptom_tags          TEXT NOT NULL DEFAULT '[]',
  age_group             TEXT CHECK (age_group IS NULL OR age_group IN ('child','adult','senior')),
  severity              TEXT CHECK (severity IS NULL OR severity IN ('mild','moderate','severe')),
  department            TEXT,
  decision_reason       TEXT,
  red_flag_rule_id      TEXT,
  red_flag_name         TEXT,
  red_flag_matched_tags TEXT,
  acknowledged_at       TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  direction       TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
  kind            TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text','button_reply')),
  body            TEXT,
  meta            TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_conversations_phone ON conversations(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at);
