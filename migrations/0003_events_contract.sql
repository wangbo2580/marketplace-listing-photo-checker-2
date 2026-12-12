-- 0003: shipsite_events to the owner-inbox contract shape
-- (id TEXT "evt_"/"evs_" + 16 hex, name, path, visitor_key, props, sid,
-- occurred_at NOT NULL, index on occurred_at, 90-day retention).
-- Backfills the rows written under the old shape: occurred_at takes the old
-- created_at, path comes back out of the props JSON, sid was never kept.
CREATE TABLE shipsite_events_v3 (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  visitor_key TEXT,
  props TEXT,
  sid TEXT,
  occurred_at TEXT NOT NULL
);
INSERT INTO shipsite_events_v3 (id, name, path, visitor_key, props, sid, occurred_at)
SELECT 'evt_' || lower(hex(randomblob(8))),
       name,
       json_extract(props, '$.path'),
       visitor_key,
       props,
       NULL,
       created_at
FROM shipsite_events;
DROP TABLE shipsite_events;
ALTER TABLE shipsite_events_v3 RENAME TO shipsite_events;
CREATE INDEX idx_shipsite_events_occurred ON shipsite_events(occurred_at);
