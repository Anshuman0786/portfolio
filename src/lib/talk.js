// "Talk to me" matching: pure, no DOM. A typed question is matched to one of the notebook's
// written topics by counting keyword hits; no match means the notebook says so and offers email.
const words = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

export function matchTopic(topics, text) {
  const w = words(text);
  if (!w.length) return null;
  let best = null;
  let score = 0;
  for (const t of topics) {
    let n = 0;
    for (const k of t.keys) if (w.some((x) => x === k || (k.length > 3 && x.startsWith(k)))) n++;
    if (n > score) {
      score = n;
      best = t;
    }
  }
  return best;
}

/** mailto: link that carries the visitor's own question (nothing is sent by the site itself). */
export function questionMail(email, text) {
  const q = String(text ?? "").trim().slice(0, 500);
  return `mailto:${email}?subject=${encodeURIComponent("A question from your portfolio")}&body=${encodeURIComponent(q)}`;
}
