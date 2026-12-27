// Which page a path renders. Shared by the client and the prerenderer so hydration always matches.
export function routeFor(path = "/") {
  const p = path.replace(/\/index\.html$/, "/");
  if (p === "/" || p === "") return "story";
  if (/^\/recruiter\/?$/.test(p)) return "recruiter";
  return "notfound";
}
