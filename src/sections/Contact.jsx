import { useState } from "react";
import { contact, person, socials } from "../content.js";
import SplitReveal from "../components/SplitReveal.jsx";
import Magnetic from "../components/Magnetic.jsx";
import { ArrowUpRight, Copy, Check, Send } from "../components/Icons.jsx";
import "./Contact.css";

const ext = { target: "_blank", rel: "noopener noreferrer" };

export default function Contact() {
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error | mailto
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(person.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      location.href = `mailto:${person.email}`;
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (data.get("_gotcha")) return; // bot

    // no Formspree ID configured → open the visitor's email app with the message filled in
    if (!contact.formspreeId) {
      const subject = `Portfolio enquiry from ${data.get("name")}`;
      const body = `${data.get("message")}\n\n${data.get("name")} · ${data.get("email")}`;
      location.href = `mailto:${person.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setStatus("mailto");
      dispatchEvent(new Event("runner:celebrate"));
      return;
    }

    setStatus("sending");
    try {
      const res = await fetch(`https://formspree.io/f/${contact.formspreeId}`, {
        method: "POST",
        body: data,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(String(res.status));
      setStatus("sent");
      form.reset();
      dispatchEvent(new Event("runner:celebrate"));
    } catch {
      setStatus("error");
    }
  };

  const message = {
    sending: "Sending…",
    sent: "Message sent. Thanks! I'll get back to you soon.",
    error: `Something went wrong. Please email me directly at ${person.email}.`,
    mailto: "Your email app should open with the message ready to send.",
  }[status];

  return (
    <section id="contact" className="section contact" aria-labelledby="contact-title">
      <div className="wrap">
        <header className="sec-head">
          <p className="eyebrow" data-reveal>
            <b>06</b> Contact
          </p>
          <SplitReveal id="contact-title" className="display contact-title">
            {contact.heading}
          </SplitReveal>
        </header>

        <div className="contact-grid">
          <div className="contact-side">
            <p className="lead" data-reveal>
              {contact.text}
            </p>

            <div className="contact-email" data-reveal>
              <a href={`mailto:${person.email}`} className="contact-email-link">
                {person.email}
              </a>
              <button type="button" className="contact-copy" onClick={copyEmail} aria-label={copied ? "Email copied" : "Copy email address"}>
                {copied ? <Check /> : <Copy />}
              </button>
            </div>

            <ul className="contact-socials" data-reveal>
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} {...ext}>
                    <span className="contact-social-label">{s.label}</span>
                    <span className="contact-social-handle">{s.handle}</span>
                    <ArrowUpRight />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <form className="contact-form" onSubmit={onSubmit} data-reveal>
            <div className="field">
              <label htmlFor="cf-name">Your name</label>
              <input id="cf-name" name="name" type="text" autoComplete="name" required maxLength={100} />
            </div>
            <div className="field">
              <label htmlFor="cf-email">Email</label>
              <input id="cf-email" name="email" type="email" autoComplete="email" required maxLength={200} />
            </div>
            <div className="field">
              <label htmlFor="cf-message">Message</label>
              <textarea id="cf-message" name="message" rows={5} required maxLength={4000} />
            </div>
            <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <div className="contact-submit">
              <Magnetic>
                <button className="btn btn-primary" type="submit" disabled={status === "sending"}>
                  Send message <Send />
                </button>
              </Magnetic>
              <p className="contact-hint">The runner will press the button for you.</p>
            </div>
            <p className={`contact-status ${status}`} role="status" aria-live="polite">
              {message}
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
