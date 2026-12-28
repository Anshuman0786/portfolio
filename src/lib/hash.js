// The URL fragment as an element id. A hand-typed or truncated link can carry an invalid escape
// ("#%E0%A4"): decodeURIComponent throws on those, and a thrown error inside a scroll handler
// would stop the film. An undecodable fragment is simply "no target".
export function hashId(href) {
  const raw = href === undefined ? (typeof location === "undefined" ? "" : location.hash) : String(href || "");
  const i = raw.indexOf("#");
  if (i < 0) return "";
  try {
    return decodeURIComponent(raw.slice(i + 1));
  } catch {
    return "";
  }
}
