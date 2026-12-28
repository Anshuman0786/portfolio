import { useState } from "react";
import { contact, credits, film, person, pocket, site, socials } from "../../content.js";
import { sfx } from "../../audio/audioEngine.js";
import { PocketShot, PocketLink } from "./PocketArt.jsx";

// 07 · Epilogue. The lake from the bow of the boat, then the letter that was lying on the deck,
// as paper: a real form in the page (no dialog, so the phone keyboard never fights a fixed box).
// Without a configured form backend it opens the visitor's own mail app with the draft filled
// in, and says so; it never claims something was sent. Then the direct ways to reach Anshuman.
// The compact credits (PocketCredits) close the page as its footer.
export default function PocketEpilogue() {
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error | mailto
  const [errors, setErrors] = useState({});
  const [draft, setDraft] = useState(null);
  const direct = !!contact.formspreeId;

  const validate = (data) => {
    const e = {};
    if (!String(data.get("name") || "").trim()) e.name = "Please add your name.";
    if (direct) {
      const email = String(data.get("email") || "").trim();
      if (!email) e.email = "Please add your email address.";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "That email address doesn't look complete.";
    }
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
    if (!direct) {
      const name = String(data.get("name")).trim();
      const subject = `Portfolio enquiry from ${name}`;
      const body = `${String(data.get("message")).trim()}\n\n${name}`;
      const href = `mailto:${person.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setDraft(href);
      setStatus("mailto");
      location.href = href;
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
    mailto: "Your email app should now open with the letter ready. Nothing has been sent: you send it from there.",
  }[status];

  const field = (name, label, props, Tag = "input") => (
    <div className={`pocket-field${errors[name] ? " has-error" : ""}`}>
      <label htmlFor={`pocket-letter-${name}`}>{label}</label>
      <Tag
        id={`pocket-letter-${name}`}
        name={name}
        aria-invalid={errors[name] ? "true" : undefined}
        aria-describedby={errors[name] ? `pocket-letter-${name}-err` : undefined}
        {...props}
      />
      {errors[name] && (
        <p id={`pocket-letter-${name}-err`} className="pocket-field-error">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <section id="epilogue" className="pocket-scene pocket-epilogue" aria-labelledby="epilogue-title">
      <PocketShot
        id="epilogue"
        name="epilogue"
        width={992}
        height={1586}
        alt="The bow of a small wooden boat on a still lake at sunset, a sealed letter lying on its deck"
        tagline={film.epilogue.heading}
        lead={`${person.name} · ${person.availability}`}
      />

      <div className="pocket-paper pocket-inner pocket-letter">
        <h3>{pocket.letter}</h3>
        <p>{film.epilogue.lead}</p>
        <form onSubmit={onSubmit} noValidate className="js-only">
          {field("name", "Your name", { type: "text", autoComplete: "name", maxLength: 100, enterKeyHint: "next" })}
          {direct && field("email", "Your email", { type: "email", autoComplete: "email", inputMode: "email", maxLength: 200 })}
          {field("message", "Message", { rows: 5, maxLength: 4000 }, "textarea")}
          <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" className="pocket-hp" aria-hidden="true" />
          <button type="submit" className="pocket-send" disabled={status === "sending"}>
            {direct ? "Send letter" : "Open email app"} <span aria-hidden="true">↗</span>
          </button>
          <p className="pocket-fine">
            {direct ? "Your message goes to my inbox, nowhere else." : "This opens your own email app with the letter filled in. Nothing is sent until you send it yourself."}
          </p>
          <p className={`pocket-letter-status is-${status}`} role="status" aria-live="polite">
            {message}
            {status === "mailto" && draft && (
              <>
                {" "}
                <a href={draft}>Open the draft again</a>
              </>
            )}
          </p>
        </form>

        <ul className="pocket-reach" aria-label="Ways to reach Anshuman">
          <li>
            <a href={`mailto:${person.email}`}>Email {person.email}</a>
          </li>
          <li>
            <a href={site.resume} download>
              Download résumé (PDF)
            </a>
          </li>
          {socials.map((s) => (
            <li key={s.label}>
              <PocketLink href={s.href}>{s.label}</PocketLink>
            </li>
          ))}
        </ul>
      </div>

    </section>
  );
}

export function PocketCredits() {
  return (
    <footer className="pocket-credits">
        <dl>
          {credits.map((c) => (
            <div key={c.role}>
              <dt>{c.role}</dt>
              <dd>{c.name}</dd>
            </div>
          ))}
        </dl>
        <p>
          © 2026 {person.name} <span aria-hidden="true">·</span> {film.title}, Pocket Cut
        </p>
        <p className="pocket-credits-links">
          <a href="#wanderer">
            Back to the beginning <span aria-hidden="true">↑</span>
          </a>
          <a href="/recruiter/">Recruiter view</a>
        </p>
    </footer>
  );
}
