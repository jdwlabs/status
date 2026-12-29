// Upptime opens an incident only when a status changes, so a service that is
// still failing when its maintenance window ends would otherwise get none.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { BOT, listIssues, parseHistory, parseWindow, readOptional } from "./build-status.mjs";
import { parseChecks } from "./checks.mjs";
import { createApi } from "./github.mjs";

const LOOKBACK_DAYS = 14;

const labelsOf = (issue) => issue.labels.map((label) => label.name ?? label);

export function missedIncidents({ checks, histories, maintenance, incidents, now }) {
  const windows = maintenance.flatMap((issue) => {
    const window = parseWindow(issue.body);
    if (!window) return [];
    // Closing the issue early ends the window early.
    const end = Math.min(window.end, issue.closed_at ? Date.parse(issue.closed_at) : window.end);
    return end > window.start ? [{ ...window, end }] : [];
  });
  return checks.flatMap((check) => {
    const history = histories[check.slug];
    if (history?.url !== check.url || !["down", "degraded"].includes(history.status)) return [];
    const mine = windows.filter((w) => w.affected.includes(check.slug));
    if (mine.some((w) => w.start <= now && now < w.end)) return [];
    const ended = mine
      .map((w) => w.end)
      .filter((end) => end <= now && now - end < LOOKBACK_DAYS * 86400000);
    if (!ended.length) return [];
    const last = Math.max(...ended);
    const covered = incidents.some(
      (i) => labelsOf(i).includes(check.slug) && (i.state === "open" || Date.parse(i.created_at) >= last),
    );
    return covered ? [] : [{ ...check, status: history.status }];
  });
}

async function main() {
  const root = new URL("../", import.meta.url);
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository } = process.env;
  if (!token || !repository) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  const checks = parseChecks(readFileSync(new URL("checks.json", root), "utf8"));
  const { posters, assignees } = JSON.parse(readFileSync(new URL("github.json", root), "utf8"));
  const histories = {};
  for (const { slug } of checks) {
    const text = readOptional(new URL(`history/${slug}.yml`, root));
    if (text) histories[slug] = parseHistory(text);
  }
  const api = createApi(token, repository);
  const now = Date.now();
  const since = new Date(now - LOOKBACK_DAYS * 86400000).toISOString();
  const byPosters = Object.fromEntries(posters.map((p) => [p, ["maintenance"]]));
  const missed = missedIncidents({
    checks,
    histories,
    maintenance: await listIssues(api.list, byPosters, since),
    incidents: await listIssues(api.list, { [BOT]: ["status"] }, since),
    now,
  });
  for (const check of missed) {
    const down = check.status === "down";
    // The same title and labels as Upptime's own, so that it closes this on recovery.
    const issue = await api.request("/issues", {
      method: "POST",
      body: {
        title: down ? `🛑 ${check.name} is down` : `⚠️ ${check.name} has degraded performance`,
        body: `${check.name} was still ${down ? "down" : "slow"} when planned maintenance ended.`,
        labels: ["status", check.slug],
        assignees,
      },
    });
    await api.request(`/issues/${issue.number}/lock`, { method: "PUT" });
    console.log(`::warning::${check.name} still ${check.status} after maintenance; opened issue ${issue.number}`);
  }
  console.log(`${missed.length} incidents missing after maintenance`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
