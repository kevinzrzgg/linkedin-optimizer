"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type Props = { ui: UiStrings };

export default function ContactForm({ ui }: Props) {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (!String(data.get("message") || "").trim()) { setStatus(ui.messageTooShort); return; }
    if (!String(data.get("email") || "").trim()) { setStatus(ui.invalidEmail); return; }
    setPending(true);
    setStatus(ui.sending);
    try {
      const res = await fetch("/api/_site/contact", { method: "POST", body: data });
      if (res.ok) { setStatus(ui.sent); form.reset(); }
      else setStatus(ui.failed);
    } catch {
      setStatus(ui.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="ss-contact" data-shipsite-contact onSubmit={submit} noValidate={false}>
      <div className="ss-field">
        <label htmlFor="contact-name">{ui.nameLabel}</label>
        <input id="contact-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="ss-field">
        <label htmlFor="contact-email">{ui.emailLabel}</label>
        <input id="contact-email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="ss-field">
        <label htmlFor="contact-message">{ui.messageLabel}</label>
        <textarea id="contact-message" name="message" rows={6} required />
      </div>
      <button className="ss-primary" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? ui.sending : ui.send}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}
