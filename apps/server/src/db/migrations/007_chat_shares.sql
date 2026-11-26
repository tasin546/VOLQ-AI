-- Additive migration 007: revocable chat shares & voice usage tracking (SQLite + PostgreSQL parity)
CREATE TABLE IF NOT EXISTS chat_shares (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  messages_snapshot_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_chat_shares_chat_id ON chat_shares(chat_id);

CREATE TABLE IF NOT EXISTS voice_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('stt', 'tts')),
  duration_seconds REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voice_usage_user_created ON voice_usage(user_id, created_at);
