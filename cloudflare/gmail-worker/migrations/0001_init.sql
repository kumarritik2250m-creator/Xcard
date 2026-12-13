CREATE TABLE IF NOT EXISTS gmail_connections (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  history_id TEXT,
  initial_history_id TEXT,
  initial_after TEXT,
  initial_complete INTEGER NOT NULL DEFAULT 0,
  page_token TEXT,
  history_page_token TEXT,
  pending_ids TEXT,
  scanned_total INTEGER NOT NULL DEFAULT 0,
  last_batch_at INTEGER,
  last_batch_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  connected INTEGER NOT NULL DEFAULT 1,
  connected_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gmail_transactions (
  uid TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  message_id TEXT NOT NULL,
  PRIMARY KEY (uid,id)
);
CREATE INDEX IF NOT EXISTS gmail_transactions_page ON gmail_transactions(uid,created_at,id);
