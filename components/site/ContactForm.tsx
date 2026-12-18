"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type Props = { ui: UiStrings };

// Posts to the site's own Worker, which stores the message in D1.
export function ContactForm({ ui }: Props) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setError("");
    if (!String(data.get("email") || "").includes("@")) {
      setStatus(ui.invalidEmail);
      return;
    }
    if (String(data.get("message") || "").trim().length < 10) {
      setStatus(ui.messageTooShort);
      return;
    }
    setBusy(true);
    setStatus(ui.sending);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          message: data.get("message"),
        }),
      });
      if (res.status === 429) setStatus(ui.rateLimited);
      else if (!res.ok) throw new Error(String(res.status));
      else {
        setStatus(ui.sent);
        form.reset();
      }
    } catch {
      setStatus(ui.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={submit}>
      <label className="contact-field">
        <span className="field-label">{ui.nameLabel}</span>
        <input name="name" type="text" autoComplete="name" />
      </label>
      <label className="contact-field">
        <span className="field-label">{ui.emailLabel}</span>
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label className="contact-field">
        <span className="field-label">{ui.messageLabel}</span>
        <textarea name="message" rows={6} required />
      </label>
      <button className="ss-btn ss-btn-primary" type="submit" aria-busy={busy} disabled={busy}>
        {busy ? ui.sending : ui.send}
      </button>
      {error ? <p className="field-error">{error}</p> : null}
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
