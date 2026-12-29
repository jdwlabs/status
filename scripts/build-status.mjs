// Turns what Upptime keeps in git and in issues into the page's status.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseChecks } from "./checks.mjs";
import { createApi } from "./github.mjs";

const STALE_AFTER_MINUTES = 30;
const CLOSED_POST_DAYS = 14;
export const BOT = "github-actions[bot]";

export function parseHistory(text) {
  const fields = {};
  for (const line of text.split("\n")) {
    const match = line.match(/^(\w+): (.*)$/);
    if (match) fields[match[1]] = match[2].trim();
  }
  return fields;
}

export function parseWindow(body = "") {
  const block = body.match(/<!--([\s\S]*?)-->/)?.[1] ?? "";
  const meta = {};
  for (const line of block.split("\n")) {
    const match = line.match(/^\s*(\w+):\s*(.+?)\s*$/);
    if (match) meta[match[1]] = match[2];
  }
  const start = Date.parse(meta.start);
  const end = Date.parse(meta.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const split = (value = "") => value.split(",").map((v) => v.trim()).filter(Boolean);
  return { start, end, affected: [...split(meta.expectedDown), ...split(meta.expectedDegraded)] };
}

const visibleText = (body) => (body ?? "").replace(/<!--[\s\S]*?(-->|$)/g, "").trim();

// The repository is public, so anyone can open an issue or comment on one.
// Only listed people, and the monitor's own incidents, reach the page.
export function toPost(issue, comments, posters, now) {
  if (issue.pull_request) return null;
  const labels = issue.labels.map((label) => label.name ?? label);
  const author = issue.user?.login;
  const automatic = author === BOT && labels.includes("status");
  const kind = labels.includes("maintenance")
    ? "maintenance"
    : labels.includes("incident") || labels.includes("status")
      ? "incident"
      : null;
  if (!kind || !(automatic || posters.includes(author))) return null;
  if (issue.state === "closed" && now - Date.parse(issue.closed_at) > CLOSED_POST_DAYS * 86400000) {
    return null;
  }
  const window = kind === "maintenance" ? parseWindow(issue.body) : null;
  const updates = [];
  // The monitor's own text holds response codes, which the page does not show.
  if (!automatic && visibleText(issue.body)) {
    updates.push({ at: issue.created_at, text: visibleText(issue.body) });
  }
  for (const comment of comments) {
    if (posters.includes(comment.user?.login) && visibleText(comment.body)) {
      updates.push({ at: comment.created_at, text: visibleText(comment.body) });
    }
  }
  return {
    kind,
    title: issue.title,
    state: issue.state,
    createdAt: issue.created_at,
    ...(issue.closed_at && { closedAt: issue.closed_at }),
    ...(window && {
      startsAt: new Date(window.start).toISOString(),
      endsAt: new Date(window.end).toISOString(),
      affected: window.affected,
    }),
    updates,
  };
}

// Asking by label and author keeps other people's issues from pushing notices
// out of the answer.
export async function listIssues(list, labelsByAuthor, since) {
  const found = new Map();
  for (const [creator, labels] of Object.entries(labelsByAuthor)) {
    for (const label of labels) {
      for (const query of [{ state: "open" }, { state: "closed", since }]) {
        for (const issue of await list("/issues", { ...query, creator, labels: label })) {
          found.set(issue.number, issue);
        }
      }
    }
  }
  return [...found.values()];
}

export async function readPosts(list, posters, now) {
  const since = new Date(now - CLOSED_POST_DAYS * 86400000).toISOString();
  const wanted = Object.fromEntries(posters.map((p) => [p, ["incident", "maintenance", "status"]]));
  wanted[BOT] = ["status"];
  const posts = [];
  for (const issue of await listIssues(list, wanted, since)) {
    if (!toPost(issue, [], posters, now)) continue;
    const comments = issue.comments ? await list(`/issues/${issue.number}/comments`) : [];
    posts.push(toPost(issue, comments, posters, now));
  }
  return posts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildStatus({ checks, histories, summary, posts, checkedAt, now }) {
  const active = posts
    .filter((p) => p.kind === "maintenance" && p.state === "open" && p.startsAt)
    .filter((p) => Date.parse(p.startsAt) <= now && now < Date.parse(p.endsAt));
  return {
    version: 1,
    checkedAt,
    staleAfterMinutes: STALE_AFTER_MINUTES,
    checks: checks.map(({ slug, name, group, url }) => {
      const recorded = histories[slug]?.url === url ? histories[slug].status : undefined;
      let status = ["up", "degraded", "down"].includes(recorded) ? recorded : "unknown";
      const ends = active.filter((p) => p.affected.includes(slug)).map((p) => Date.parse(p.endsAt));
      let maintenance;
      if (status !== "up" && ends.length) {
        // The page may be read after the window ends and before the next publish.
        maintenance = { until: new Date(Math.max(...ends)).toISOString(), then: status };
        status = "maintenance";
      }
      const stats = summary.find((entry) => entry.slug === slug);
      return {
        id: slug,
        name,
        group,
        url,
        status,
        ...(maintenance && { maintenance }),
        ...(stats && { uptime: { day: stats.uptimeDay, week: stats.uptimeWeek } }),
      };
    }),
    posts,
  };
}

export const readOptional = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

async function main() {
  const root = new URL("../", import.meta.url);
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository, CHECKED_AT: checkedAt } = process.env;
  if (!token || !repository || !checkedAt) {
    throw new Error("GITHUB_TOKEN, GITHUB_REPOSITORY and CHECKED_AT are required");
  }
  const checks = parseChecks(readFileSync(new URL("checks.json", root), "utf8"));
  const { posters } = JSON.parse(readFileSync(new URL("github.json", root), "utf8"));
  const histories = {};
  for (const { slug } of checks) {
    const text = readOptional(new URL(`history/${slug}.yml`, root));
    if (text) histories[slug] = parseHistory(text);
  }
  const summary = JSON.parse(readOptional(new URL("history/summary.json", root)) ?? "[]");
  const now = Date.now();
  const posts = await readPosts(createApi(token, repository).list, posters, now);
  mkdirSync(new URL("public/", root), { recursive: true });
  const status = buildStatus({ checks, histories, summary, posts, checkedAt, now });
  writeFileSync(new URL("public/status.json", root), `${JSON.stringify(status, null, 2)}\n`);
  console.log(`wrote public/status.json: ${status.checks.length} checks, ${posts.length} posts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
