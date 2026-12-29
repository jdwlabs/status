// Provider-neutral: every host of the status page reads the same list through here.

const REQUIRED = ["name", "group", "url", "expectedStatus", "expectedBody"];

const PRIVATE_SUFFIXES = [
  ".local",
  ".localhost",
  ".localdomain",
  ".internal",
  ".lan",
  ".home",
  ".home.arpa",
  ".corp",
  ".intranet",
  ".svc",
  ".cluster",
  ".test",
  ".invalid",
  ".ts.net",
];

export function slugify(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function urlProblem(value) {
  // Upptime expands $NAME from the environment, which holds the workflow token.
  if (value.includes("$")) return "url must not contain $";
  let url;
  try {
    url = new URL(value);
  } catch {
    return "url is not a valid address";
  }
  if (url.protocol !== "https:") return "url must use https";
  if (url.username || url.password) return "url must not carry credentials";
  if (url.port) return "url must use the standard port";
  if (url.search || url.hash) return "url must not have a query or fragment";
  const host = url.hostname.replace(/\.$/, "");
  // The URL parser turns every numeric IPv4 spelling into dotted form.
  if (host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host)) {
    return "url must use a public DNS name, not an IP address";
  }
  if (!host.includes(".") || PRIVATE_SUFFIXES.some((s) => host.endsWith(s))) {
    return "url points at a private or local name";
  }
  return null;
}

export function parseChecks(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data?.checks) || data.checks.length === 0) {
    throw new Error("checks must be a non-empty array");
  }
  const names = new Set();
  return data.checks.map((check, index) => {
    const label = `check ${index + 1}${check?.name ? ` (${check.name})` : ""}`;
    const fail = (why) => {
      throw new Error(`${label}: ${why}`);
    };
    for (const field of REQUIRED) {
      if (check?.[field] === undefined || check[field] === "") fail(`missing field ${field}`);
    }
    const unknown = Object.keys(check).filter((key) => !REQUIRED.includes(key));
    if (unknown.length) fail(`unknown field ${unknown.join(", ")}`);
    for (const field of ["name", "group", "url", "expectedBody"]) {
      if (typeof check[field] !== "string") fail(`${field} must be text`);
    }
    const status = check.expectedStatus;
    if (!Number.isInteger(status) || status < 100 || status > 599) {
      fail("expectedStatus must be an HTTP status code");
    }
    if (check.expectedBody.includes("$")) fail("expectedBody must not contain $");
    const problem = urlProblem(check.url);
    if (problem) fail(problem);
    const slug = slugify(check.name);
    if (!slug) fail("name needs at least one letter or digit");
    if (names.has(slug)) fail("duplicate name");
    names.add(slug);
    return { ...check, slug };
  });
}
