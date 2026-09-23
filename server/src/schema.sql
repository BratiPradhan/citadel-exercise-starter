CREATE TABLE IF NOT EXISTS conversations (
  id           TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id),
  direction       TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
  body            TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
