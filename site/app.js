// Words and symbols carry the state, so colour is never the only signal.
const LABELS = {
  up: "✓ Working",
  degraded: "! Slow",
  down: "✕ Down",
  maintenance: "⚒ Planned work",
  unknown: "? Unknown",
};

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const time = (value) =>
  `${new Date(value).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export function summarize(checks, stale, posts = []) {
  const incidents = posts.filter((p) => p.kind === "incident" && p.state === "open");
  const notice = incidents.length
    ? `Open incident: ${incidents[0].title}${incidents.length > 1 ? ` (and ${incidents.length - 1} more)` : ""}.`
    : "";
  if (stale) {
    const message = "Status is out of date. We can't say what is working right now.";
    return ["unknown", notice ? `${message} ${notice}` : message];
  }
  const [state, message] = summarizeChecks(checks);
  if (!notice) return [state, message];
  if (state === "down") return [state, `${message} ${notice}`];
  return ["degraded", notice];
}

function summarizeChecks(checks) {
  const states = checks.map((c) => c.status);
  if (states.includes("down")) return ["down", "Some services are down."];
  if (states.includes("degraded")) return ["degraded", "Some services are slow."];
  if (states.includes("unknown")) return ["unknown", "Some services have no current result."];
  if (states.includes("maintenance")) return ["maintenance", "Planned work is in progress."];
  return ["up", "All checked services are working."];
}

export const isStale = (data, now) =>
  !(now - Date.parse(data.checkedAt) <= data.staleAfterMinutes * 60000);

export const currentChecks = (checks, now) =>
  checks.map((c) =>
    c.status === "maintenance" && now >= Date.parse(c.maintenance?.until)
      ? { ...c, status: c.maintenance.then }
      : c,
  );

function postItem(post) {
  const item = element("li", undefined, "post");
  item.append(element("h3", post.title));
  const when = post.startsAt
    ? `${time(post.startsAt)} to ${time(post.endsAt)}`
    : `Started ${time(post.createdAt)}`;
  const state = post.state === "closed" ? (post.kind === "maintenance" ? "Finished" : "Resolved") : "Open";
  item.append(element("div", `${state} · ${when}`, "muted"));
  for (const update of post.updates) item.append(element("p", `${time(update.at)}: ${update.text}`));
  return item;
}

function section(title, items) {
  const list = element("ul");
  list.append(...items);
  const node = element("section");
  node.append(element("h2", title), list);
  return node;
}

function checkItem(check, stale) {
  const state = stale ? "unknown" : check.status;
  const row = element("div", undefined, "row");
  row.append(element("span", check.name), element("span", LABELS[state] ?? LABELS.unknown, `state ${state}`));
  const item = element("li");
  item.append(row);
  if (check.uptime) {
    item.append(element("div", `Uptime: ${check.uptime.day} last 24 hours, ${check.uptime.week} last 7 days`, "muted"));
  }
  return item;
}

function show(data) {
  const now = Date.now();
  const stale = isStale(data, now);
  const checks = currentChecks(data.checks, now);
  const [state, message] = summarize(checks, stale, data.posts);
  const banner = document.getElementById("overall");
  banner.textContent = message;
  banner.className = `banner ${state}`;
  document.getElementById("checked").textContent = `Last checked ${time(data.checkedAt)}.`;

  const open = data.posts.filter((p) => p.state === "open");
  const past = data.posts.filter((p) => p.state !== "open");
  document.getElementById("posts").replaceChildren(
    ...(open.length ? [section("Current notices", open.map(postItem))] : []),
  );
  const groups = new Map();
  for (const check of checks) groups.set(check.group, [...(groups.get(check.group) ?? []), check]);
  document.getElementById("checks").replaceChildren(
    ...[...groups].map(([group, checks]) => section(group, checks.map((c) => checkItem(c, stale)))),
    ...(past.length ? [section("Past 14 days", past.map(postItem))] : []),
  );
}

async function refresh() {
  try {
    const response = await fetch("status.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    show(await response.json());
  } catch {
    const banner = document.getElementById("overall");
    banner.textContent = "Could not load the status. This does not mean services are up or down.";
    banner.className = "banner unknown";
    document.getElementById("checks").replaceChildren();
    document.getElementById("posts").replaceChildren();
    document.getElementById("checked").textContent = "";
  }
}

if (globalThis.document) {
  refresh();
  setInterval(refresh, 60000);
}
