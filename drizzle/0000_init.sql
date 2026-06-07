-- shelter-agent — initial D1 schema
-- Apply locally:  pnpm db:apply:local
-- Apply remote:   pnpm db:apply:remote
-- (or: wrangler d1 execute shelter-agent --remote --file=./drizzle/0000_init.sql)

CREATE TABLE IF NOT EXISTS conversations (
  id              TEXT PRIMARY KEY NOT NULL,
  title           TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  archived        INTEGER NOT NULL DEFAULT 0,
  model           TEXT,
  system_prompt   TEXT,
  summary_cursor  TEXT,
  l2_cursor       TEXT,
  message_count   INTEGER NOT NULL DEFAULT 0,
  token_estimate  INTEGER NOT NULL DEFAULT 0,
  summary_lock_at INTEGER
);

CREATE TABLE IF NOT EXISTS messages (
  id              TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL,
  role            TEXT NOT NULL,
  content         TEXT NOT NULL DEFAULT '',
  attachments     TEXT,
  token_count     INTEGER NOT NULL DEFAULT 0,
  model           TEXT,
  status          TEXT NOT NULL DEFAULT 'saved',
  error           TEXT,
  created_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS messages_conv_created_idx
  ON messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS attachments (
  id              TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL,
  message_id      TEXT,
  r2_key          TEXT NOT NULL,
  mime_type       TEXT NOT NULL,
  size_bytes      INTEGER NOT NULL,
  width           INTEGER,
  height          INTEGER,
  created_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS summaries (
  id              TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL,
  level           INTEGER NOT NULL,
  from_message_id TEXT NOT NULL,
  to_message_id   TEXT NOT NULL,
  text            TEXT NOT NULL,
  token_count     INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS summaries_conv_level_to_uq
  ON summaries (conversation_id, level, to_message_id);

CREATE INDEX IF NOT EXISTS summaries_conv_level_created_idx
  ON summaries (conversation_id, level, created_at);

CREATE TABLE IF NOT EXISTS embeddings_log (
  message_id      TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL,
  vector_id       TEXT NOT NULL,
  content_hash    TEXT NOT NULL,
  model           TEXT NOT NULL,
  dims            INTEGER NOT NULL,
  created_at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key             TEXT PRIMARY KEY NOT NULL,
  value           TEXT NOT NULL
);
