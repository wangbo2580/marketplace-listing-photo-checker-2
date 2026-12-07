"use client";

// The contact form, per the platform contract: a name field, an email
// field for the reply, a submit button and a polite status line that says
// whether the message was stored. The form posts to the site's own Worker,
// which keeps the message in its D1 table.

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type Status = { kind: "idle" | "busy" | "ok" | "err"; msg: string };

export default function ContactForm({ t }: { t: UiStrings }) {
  const [status, setStatus] = useState<Status>({ kind: "idle", msg: "" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setStatus({ kind: "busy", msg: t.contactSending });
    try {
      const res = await fetch("/api/_site/contact", { method: "POST", body: fd });
      if (res.ok) {
        setStatus({ kind: "ok", msg: t.contactOk });
        form.reset();
      } else {
        setStatus({ kind: "err", msg: t.contactErr });
      }
    } catch {
      setStatus({ kind: "err", msg: t.contactNet });
    }
  }

  return (
    <form className="formcard" data-shipsite-contact onSubmit={onSubmit}>
      <div className="field">
        <label className="form-label" htmlFor="contact-name">
          {t.contactNameLabel}
        </label>
        <input
          className="field"
          id="contact-name"
          name="name"
          type="text"
          required
          autoComplete="name"
        />
      </div>
      <div className="field">
        <label className="form-label" htmlFor="contact-email">
          {t.contactEmailLabel}
        </label>
        <input
          className="field"
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
        />
      </div>
      <div className="field">
        <label className="form-label" htmlFor="contact-message">
          {t.contactMessageLabel}
        </label>
        <textarea
          className="field"
          id="contact-message"
          name="message"
          required
          rows={7}
          placeholder="Which marketplace, and what happened?"
        />
      </div>
      <button className="btn-primary" type="submit" disabled={status.kind === "busy"}>
        {status.kind === "busy" ? t.contactSending : t.contactSend}
      </button>
      <p
        className={`status ${status.kind === "ok" ? "ok" : ""} ${
          status.kind === "err" ? "err" : ""
        }`}
        data-shipsite-status
        role="status"
        aria-live="polite"
      >
        {status.msg}
      </p>
    </form>
  );
}
