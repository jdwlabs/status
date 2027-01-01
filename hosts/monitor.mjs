// Checking, history and page data for hosts that have no Upptime. The list of
// checks, the posts and the status.json format are the same as on GitHub.
import checkList from "../checks.json" with { type: "json" };
import github from "../github.json" with { type: "json" };
import { parseChecks } from "../scripts/checks.mjs";
import { createApi } from "../scripts/github.mjs";
import { buildStatus, readPosts } from "../scripts/status.mjs";

export const CHECKS = parseChecks(JSON.stringify(checkList));

// Twice this must stay under the shortest time limit a host puts on one run.
const CHECK_TIMEOUT_MS = 10000;
const POSTS_TIMEOUT_MS = 10000;
// Reading posts takes several requests, and GitHub allows 60 an hour without a
// token.
const RUN_EVERY_MS = 5 * 60000;
const POSTS_EVERY_MS = 15 * 60000;
const HOUR_MS = 3600000;
const KEPT_HOURS = 7 * 24;
const KEPT_EVENTS = 200;

async function attempt(check, fetchImpl) {
  try {
    const response = await fetchImpl(check.url, {
      redirect: "manual",
      headers: { "user-agent": "status-page" },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    const body = await response.text();
    return response.status === check.expectedStatus && body.includes(check.expectedBody);
  } catch {
    return false;
  }
}

// One failed request is often the network, so a failure is tried again.
export const runChecks = (checks, fetchImpl = fetch) =>
  Promise.all(
    checks.map(async (check) => ({
      slug: check.slug,
      url: check.url,
      status: (await attempt(check, fetchImpl)) || (await attempt(check, fetchImpl)) ? "up" : "down",
    })),
  );

export function record(previous, results, now) {
  const at = new Date(now).toISOString();
  const hour = Math.floor(now / HOUR_MS);
  const checks = {};
  const events = [...(previous?.events ?? [])];
  for (const { slug, url, status } of results) {
    // History of another address says nothing about this one.
    const old = previous?.checks?.[slug]?.url === url ? previous.checks[slug] : undefined;
    const hours = Object.fromEntries(
      Object.entries(old?.hours ?? {}).filter(([key]) => Number(key) > hour - KEPT_HOURS),
    );
    const [up, total] = hours[hour] ?? [0, 0];
    hours[hour] = [up + (status === "up" ? 1 : 0), total + 1];
    checks[slug] = { url, status, hours };
    if (old?.status !== status) events.push({ at, id: slug, status });
  }
  return { ...previous, checkedAt: at, checks, events: events.slice(-KEPT_EVENTS) };
}

// Rounded down, so that a recorded failure never reads as 100%.
function share(hours, from) {
  let up = 0;
  let total = 0;
  for (const [key, counts] of Object.entries(hours)) {
    if (Number(key) <= from) continue;
    up += counts[0];
    total += counts[1];
  }
  return total ? `${(Math.floor((up / total) * 10000) / 100).toFixed(2)}%` : undefined;
}

export function toStatus(state, now, checks = CHECKS) {
  const hour = Math.floor(now / HOUR_MS);
  const histories = state.checks;
  const summary = Object.entries(histories).map(([slug, { hours }]) => ({
    slug,
    uptimeDay: share(hours, hour - 24),
    uptimeWeek: share(hours, hour - KEPT_HOURS),
  }));
  return buildStatus({
    checks,
    histories,
    summary: summary.filter((entry) => entry.uptimeDay),
    posts: state.posts ?? [],
    checkedAt: state.checkedAt,
    now,
  });
}

// `store` is whatever the host keeps between runs: read() and write(state).
export async function run({ store, token, fetchImpl = fetch, now = Date.now(), checks = CHECKS }) {
  const previous = await store.read();
  // Half a run of slack: a run that starts a moment early must not wait a whole round.
  const due = !(now - previous?.postsTriedAt < POSTS_EVERY_MS - RUN_EVERY_MS / 2);
  const limit = AbortSignal.timeout(POSTS_TIMEOUT_MS);
  const api = createApi(token, `${github.owner}/${github.repo}`, (url, init) =>
    fetchImpl(url, { ...init, signal: limit }),
  );
  const [results, posts] = await Promise.all([
    runChecks(checks, fetchImpl),
    // Notices come from GitHub, whose outage must not stop the checks. The last
    // ones read stay on the page.
    due
      ? readPosts(api.list, github.posters, now).catch((error) => {
          console.error(`posts not refreshed: ${error.message}`);
        })
      : undefined,
  ]);
  const state = record(previous, results, now);
  if (due) state.postsTriedAt = now;
  if (posts) state.posts = posts;
  await store.write(state);
  console.log(`checked ${results.length}, ${results.filter((r) => r.status !== "up").length} down`);
  return state;
}

export async function statusResponse(store, headers = {}, now = Date.now()) {
  let state;
  try {
    state = await store.read();
  } catch (error) {
    // Answered here, because a host's own crash page may show the error to visitors.
    console.error(`state not read: ${error.message}`);
  }
  // The page reads any error as "could not load", never as "up".
  if (!state) return new Response("no results yet", { status: 503 });
  return Response.json(toStatus(state, now), {
    headers: { "cache-control": "no-store", ...headers },
  });
}
