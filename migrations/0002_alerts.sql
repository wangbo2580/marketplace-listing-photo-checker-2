-- Rule-change alerts: the entitlement the pricing contract sells
-- (Pro D17: "Rule-change alerts for your selected platforms";
--  Studio D18 / PRD sp4: "Priority rule-change alerts").
-- Applied with: npx wrangler d1 migrations apply DB --env preview --remote
-- (and --env production for production).

-- The marketplaces a subscriber follows; delivery serves only these.
CREATE TABLE IF NOT EXISTS alert_platforms (
  account_email TEXT NOT NULL,
  market TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_email, market)
);

-- Fingerprint of every rule in the shipped library at the last
-- re-verification. A change against a later library is what creates alerts.
CREATE TABLE IF NOT EXISTS rule_fingerprints (
  rule_key TEXT PRIMARY KEY,
  market TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_kind TEXT NOT NULL,
  label TEXT NOT NULL,
  requirement TEXT NOT NULL,
  checked_on TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- One record per rule change a re-verification found.
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  market TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_key TEXT NOT NULL,
  rule_kind TEXT NOT NULL,
  rule_label TEXT NOT NULL,
  change_kind TEXT NOT NULL,
  old_requirement TEXT,
  new_requirement TEXT,
  old_checked_on TEXT,
  new_checked_on TEXT,
  detected_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_alerts_market ON alerts(market, detected_at);

-- Delivery audit: one row per alert served to a subscriber.
CREATE TABLE IF NOT EXISTS alert_deliveries (
  alert_id TEXT NOT NULL,
  account_email TEXT NOT NULL,
  delivered_at TEXT NOT NULL,
  PRIMARY KEY (alert_id, account_email)
);
CREATE INDEX IF NOT EXISTS idx_alert_deliveries_email ON alert_deliveries(account_email);
