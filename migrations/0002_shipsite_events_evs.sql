-- The Worker's own payment events (checkout_started, checkout_completed,
-- purchase, refund) are stored with an "evs_" id the data view counts, beside
-- the page events' autoincrement id.
ALTER TABLE shipsite_events ADD COLUMN event_id TEXT;
