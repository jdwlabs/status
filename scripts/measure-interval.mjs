// How far apart the checks really are, from the public run history.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const TIMED = ["schedule", "workflow_dispatch"];

export function measure(runs, now, hours) {
  const since = now - hours * 3600000;
  const times = runs
    .filter((r) => r.conclusion === "success" && TIMED.includes(r.event))
    .map((r) => Date.parse(r.run_started_at))
    .sort((a, b) => a - b);
  // The last run before the window shows how long it began without one.
  const first = Math.max(0, times.findLastIndex((t) => t < since));
  const used = times.slice(first);
  const gaps = used.slice(1).map((t, i) => (t - used[i]) / 60000).sort((a, b) => a - b);
  const middle = Math.floor(gaps.length / 2);
  return {
    runs: used.filter((t) => t >= since).length,
    coveredHours: used.length ? Math.min(hours, (now - used[0]) / 3600000) : 0,
    medianMinutes: gaps.length ? (gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2) : null,
    // Time since the newest run counts too, so a stopped timer shows.
    longestMinutes: used.length ? Math.max(...gaps, (now - used.at(-1)) / 60000) : null,
  };
}

async function main() {
  const { owner, repo } = JSON.parse(readFileSync(new URL("../github.json", import.meta.url), "utf8"));
  const hours = 48;
  const now = Date.now();
  const runs = [];
  for (let page = 1; ; page += 1) {
    const url = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/uptime.yml/runs?per_page=100&page=${page}`;
    const response = await fetch(url, { headers: { accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error(`GitHub API ${response.status}; without a token it allows 60 requests an hour`);
    const batch = (await response.json()).workflow_runs;
    runs.push(...batch);
    const oldEnough = batch.some(
      (r) => r.conclusion === "success" && TIMED.includes(r.event) && Date.parse(r.run_started_at) < now - hours * 3600000,
    );
    if (batch.length < 100 || oldEnough) break;
  }
  const result = measure(runs, now, hours);
  const show = (value) => (value === null ? "none" : value.toFixed(1));
  console.log(`runs: ${result.runs}`);
  console.log(`covered_hours: ${result.coveredHours.toFixed(1)} of ${hours}`);
  console.log(`median_minutes: ${show(result.medianMinutes)}`);
  console.log(`longest_minutes: ${show(result.longestMinutes)}`);
  if (result.coveredHours < hours) {
    console.log(`error: less than ${hours} hours of history; not a measurement yet`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
