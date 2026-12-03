#!/usr/bin/env node
// Layer 1 of the contact-persistence gate (scripts/acceptance-contact-persist.mjs).
//
// Measures the whole request → persist contract of the real Worker code with
// no network and no Cloudflare credentials, so the gate can run (and tell the
// truth) inside the build check, whose shell deliberately carries no
// Cloudflare token:
//
//   1. the Worker's own fetch handler answers POST /api/_site/contact with
//      2xx only after the row is confirmed stored — against a real SQLite
//      database in memory (node:sqlite) wearing the small D1 binding the
//      Worker uses (prepare/bind/run/first/all/batch);
//   2. the stored row has the shape the owner's Studio inbox reads
//      (owner-accounts.md): id "msg_" + 16 lowercase hex characters, path the
//      page it was sent from, payload a JSON object with name, email and
//      message, created_at an ISO time;
//   3. a storage failure answers non-2xx (never a false success): the same
//      handler against the same database whose contact insert throws.
//
// Prints exactly one JSON object on stdout. Exits nonzero on any failure.

import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const MARKER = `local-${Date.now()}`;

const values = {
  handler_submit_status: 0,
  row_stored: 0,
  id_contract: 0,
  path_ok: 0,
  payload_ok: 0,
  created_at_ok: 0,
  storage_failure_status: 0,
};

function fail(note) {
  console.log(JSON.stringify({ ok: false, values, note }));
  process.exit(1);
}

// The slice of the D1 binding the Worker's contact path uses, over real
// SQLite: prepare(sql) → bind(...) → run()/first()/all(), plus batch().
class Stmt {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.params = [];
  }
  bind(...params) {
    this.params = params;
    return this;
  }
  run() {
    this.db.sqlite.prepare(this.sql).run(...this.params);
    return { success: true };
  }
  first() {
    const rows = this.db.sqlite.prepare(this.sql).all(...this.params);
    return rows.length > 0 ? rows[0] : null;
  }
  all() {
    return { results: this.db.sqlite.prepare(this.sql).all(...this.params) };
  }
}

class D1 {
  constructor(sqlite = new DatabaseSync(":memory:")) {
    this.sqlite = sqlite;
    this.failContactWrite = false;
  }
  prepare(sql) {
    const stmt = new Stmt(this, sql);
    if (this.failContactWrite && /INSERT INTO shipsite_contact_messages\b/.test(sql)) {
      stmt.run = () => {
        throw new Error("d1 insert failed");
      };
    }
    return stmt;
  }
  async batch(statements) {
    for (const stmt of statements) await stmt.run();
    return statements.map(() => ({ success: true }));
  }
}

async function submit(worker, env, message, email) {
  const form = new FormData();
  form.set("name", "Dana Whitfield");
  form.set("email", email);
  form.set("message", message);
  form.set("path", "/contact/");
  const res = await worker.fetch(new Request("https://gate.local/api/_site/contact", { method: "POST", body: form }), env, {
    waitUntil: async () => {},
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function main() {
  const worker = (await import(new URL("../worker.mjs", import.meta.url).href)).default;

  // 1 + 2: a realistic submit persists with the contract shape.
  const db = new D1();
  const env = { DB: db };
  const message = `Hi — I sell restored cameras on eBay and Etsy and I would like to know whether my listing photos pass each platform's photo rules before I publish. Marker ${MARKER}.`;
  let sent;
  try {
    sent = await submit(worker, env, message, "dana.whitfield@example.com");
  } catch (error) {
    fail(`submit threw: ${error && error.message ? error.message : error}`);
  }
  values.handler_submit_status = sent.status;
  if (!(sent.status >= 200 && sent.status < 300)) {
    fail(`contact POST answered ${sent.status} ${JSON.stringify(sent.body)}`);
  }
  if (!sent.body || sent.body.ok !== true || sent.body.stored !== true) {
    fail(`2xx body did not confirm storage: ${JSON.stringify(sent.body)}`);
  }
  const rows = db.sqlite.prepare("SELECT id, path, payload, created_at FROM shipsite_contact_messages").all();
  if (rows.length !== 1) fail(`expected 1 stored row, found ${rows.length}`);
  values.row_stored = 1;
  const row = rows[0];
  if (/^msg_[0-9a-f]{16}$/.test(String(row.id))) values.id_contract = 1;
  if (row.path === "/contact/") values.path_ok = 1;
  try {
    const payload = JSON.parse(row.payload);
    if (
      payload.name === "Dana Whitfield" &&
      payload.email === "dana.whitfield@example.com" &&
      typeof payload.message === "string" &&
      payload.message.includes(MARKER) &&
      payload.path === "/contact/"
    ) {
      values.payload_ok = 1;
    }
  } catch {}
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(String(row.created_at))) {
    fail(`created_at is not an ISO time: ${row.created_at}`);
  }
  values.created_at_ok = 1;
  if (!(values.id_contract === 1 && values.path_ok === 1 && values.payload_ok === 1)) {
    fail(`stored row breaks the inbox contract: ${JSON.stringify(row).slice(0, 400)}`);
  }

  // 3: a storage failure answers non-2xx, never a false success. The broken
  // database shares the migrated SQLite file and fails only the contact
  // insert: ensureSchema is cached at module level, so a fresh empty database
  // would trip the rate limiter's first read instead — the path designed for
  // a failing write is the insert itself, answered 503 storage_failed.
  const broken = new D1(db.sqlite);
  broken.failContactWrite = true;
  let failureStatus = 0;
  try {
    const failureRes = await submit(
      worker,
      { DB: broken },
      "storage-failure probe",
      "dana.whitfield@example.com",
    );
    failureStatus = failureRes.status;
  } catch {
    failureStatus = 0;
  }
  values.storage_failure_status = failureStatus;
  if (!(failureStatus >= 400 && failureStatus < 600)) {
    fail(`storage failure answered ${failureStatus}, expected non-2xx`);
  }

  console.log(JSON.stringify({ ok: true, values }));
}

main().catch((error) => fail(error && error.message ? error.message.slice(0, 300) : String(error)));
