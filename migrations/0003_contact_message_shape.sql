-- 0003_contact_message_shape.sql
-- The owner's Studio inbox reads shipsite_contact_messages in exactly one
-- shape (owner-accounts.md): (id TEXT PRIMARY KEY, path TEXT, payload TEXT,
-- created_at TEXT) — id "msg_" + 16 lowercase hex characters, path the page
-- the message was sent from, payload a JSON object with name, email,
-- message and any other field the form has, created_at an ISO time. Rows
-- stored in the 0001 shape (id INTEGER, name/email/message columns) never
-- reach the inbox, so this rebuilds the table in the contract shape and
-- carries every stored message over (all were sent from the contact page,
-- the only page with the form; their original page is not recorded).
-- Keep in sync with CONTACT_REBUILD_STATEMENTS in worker.mjs.
CREATE TABLE shipsite_contact_messages_contract (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);
INSERT INTO shipsite_contact_messages_contract (id, path, payload, created_at)
SELECT 'msg_' || lower(hex(randomblob(8))),
       '/contact/',
       json_object('name', COALESCE(name, ''), 'email', COALESCE(email, ''), 'message', COALESCE(message, '')),
       COALESCE(created_at, '1970-01-01T00:00:00.000Z')
FROM shipsite_contact_messages;
DROP TABLE shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_contract RENAME TO shipsite_contact_messages;
