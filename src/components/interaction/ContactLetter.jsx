import { useEffect, useRef, useState } from "react";
import { contact, person } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";

// A plain semantic form styled as typewriter paper. Without a configured backend it opens the
// visitor's email app (and says so): it never reports a send that didn't happen.
export default function ContactLetter({ open, onClose }) {
  const dialog = useRef(null);
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error | mailto
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const d = dialog.current;
    if (open && !d.open) {
      setStatus("idle");
      setErrors({});
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  const validate = (data) => {
    const e = {};
    if (!String(data.get("name") || "").trim()) e.name = "Please add your name.";
    const email = String(data.get("email") || "").trim();
    if (!email) e.email = "Please add your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "That email address doesn't look complete.";
    if (!String(data.get("message") || "").trim()) e.message = "Please write a short message.";
    return e;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const data = new FormData(form);
    if (data.get("_gotcha")) return;
    const e = validate(data);
    setErrors(e);
    if (Object.keys(e).length) {
      form.querySelector(`[name="${Object.keys(e)[0]}"]`)?.focus();
      return;
    }
    sfx("key");
    if (!contact.formspreeId) {
      const subject = `Portfolio enquiry from ${data.get("name")}`;
      const body = `${data.get("message")}\n\n${data.get("name")} · ${data.get("email")}`;
      location.href = `mailto:${person.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setStatus("mailto");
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
    } catch {
      setStatus("error");
    }
  };

  const message = {
    sending: "Sending…",
    sent: "Message sent. Thank you, I'll reply soon.",
    error: `That didn't go through. Please email ${person.email} directly.`,
    mailto: "Your email app should now open with the letter ready to send. If it didn't, email the address above.",
  }[status];

  const field = (name, label, props, Tag = "input") => (
    <div className={`letter-field${errors[name] ? " has-error" : ""}`}>
      <label htmlFor={`letter-${name}`}>{label}</label>
      <Tag
        id={`letter-${name}`}
        name={name}
        aria-invalid={errors[name] ? "true" : undefined}
        aria-describedby={errors[name] ? `letter-${name}-err` : undefined}
        {...props}
      />
      {errors[name] && (
        <p id={`letter-${name}-err`} className="letter-error">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <dialog ref={dialog} className="letter-dialog" aria-labelledby="letter-title" onClose={onClose}>
      <form className="letter on-paper" onSubmit={onSubmit} noValidate>
        <h2 id="letter-title">A letter to {person.firstName}</h2>
        <p className="letter-to">
          To: <a href={`mailto:${person.email}`}>{person.email}</a>
        </p>
        {field("name", "Your name", { type: "text", autoComplete: "name", maxLength: 100 })}
        {field("email", "Your email", { type: "email", autoComplete: "email", inputMode: "email", maxLength: 200 })}
        {field("message", "Message", { rows: 5, maxLength: 4000 }, "textarea")}
        <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
        <p className={`letter-status ${status}`} role="status" aria-live="polite">
          {message}
        </p>
        <div className="letter-actions">
          <button type="submit" className="btn btn-solid" disabled={status === "sending"}>
            {contact.formspreeId ? "Send letter" : "Send via email app"}
          </button>
          <button type="button" className="btn" onClick={() => dialog.current.close()}>
            Close
          </button>
        </div>
      </form>
    </dialog>
  );
}
