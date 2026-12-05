-- Marketplace Listing Photo Checker: initial schema.
-- Applied with: npx wrangler d1 migrations apply DB --env preview --remote
-- (and --env production for production).

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL,
  name TEXT,
  tier TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);

-- Contract-named session store (id / account_id / expires_at / created_at).
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id);

-- QA-compatible session store: cookie token is stored hashed; QA can inject
-- a session here and the Worker accepts it for the same buyer.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_sub ON shipsite_sessions(user_sub);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  account_email TEXT,
  tier TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'waffo',
  provider_session_id TEXT,
  provider_order_id TEXT,
  provider_subscription_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  amount_usd REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(account_email);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(provider_session_id);
CREATE INDEX IF NOT EXISTS idx_orders_provider_order ON orders(provider_order_id);

-- The plan rows the Worker enforces and /api/pay/plan answers from. Product
-- ids are filled in by scripts/setup-payments.mjs per environment.
CREATE TABLE IF NOT EXISTS plans (
  tier TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  monthly_usd REAL,
  annual_usd REAL,
  visual_checks_per_month INTEGER NOT NULL,
  provider_product_id TEXT,
  provider_coupon_id TEXT,
  active INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO plans (tier, name, monthly_usd, annual_usd, visual_checks_per_month) VALUES
  ('free', 'Free', NULL, NULL, 30),
  ('pro', 'Pro', 9, 90, 150),
  ('pro-annual', 'Pro yearly', 9, 90, 150),
  ('studio', 'Studio', 19, 190, 500),
  ('studio-annual', 'Studio yearly', 19, 190, 500);

-- Metering buckets: scope like 'visual:day:<visitor>' or 'contact:hour:<visitor>',
-- period like '2026-11-30' or '2026-11-30T14:25'.
CREATE TABLE IF NOT EXISTS usage_counts (
  visitor_key TEXT NOT NULL,
  scope TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_key, scope, period)
);

-- Owner-inbox contract shape: id TEXT "msg_"+16 lowercase hex, path (page the
-- message was sent from), payload JSON {name,email,message,...}, created_at ISO.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  visitor_key TEXT,
  props TEXT,
  created_at TEXT NOT NULL
);
