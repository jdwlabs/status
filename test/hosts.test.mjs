import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHECKS, record, run, runChecks, statusResponse, toStatus } from "../hosts/monitor.mjs";
import worker from "../hosts/cloudflare/worker.mjs";

const now = Date.parse("2027-01-10T12:00:00Z");
const minutes = (n) => now + n * 60000;

// Answers every listed address as the list expects, and GitHub with `issues`.
const fakeFetch = ({ broken = [], issues = [], githubDown = false, calls = [] } = {}) =>
  async (url, init) => {
    calls.push({ url, init });
    if (url.startsWith("https://api.github.com/")) {
      if (githubDown) return new Response("", { status: 500 });
      return Response.json(new URL(url).searchParams.get("labels") === "incident" ? issues : []);
    }
    const check = CHECKS.find((c) => c.url === url);
    if (broken.includes(check.slug)) throw new Error("connect ECONNREFUSED 10.0.0.1:443");
    return new Response(check.expectedBody, { status: check.expectedStatus });
  };

const memory = () => {
  let text = null;
  return {
    read: async () => text && JSON.parse(text),
    write: async (state) => void (text = JSON.stringify(state)),
  };
};

const incident = {
  number: 1,
  title: "Sign-in is failing",
  state: "open",
  body: "We are looking.",
  created_at: "2027-01-10T11:00:00Z",
  labels: [{ name: "incident" }],
  user: { login: "jdwillmsen" },
  comments: 0,
};

test("a run records every check and the page data follows", async () => {
  const store = memory();
  await run({ store, now, fetchImpl: fakeFetch({ broken: ["apps-home"], issues: [incident] }) });
  const data = toStatus(await store.read(), now);
  assert.equal(data.checkedAt, "2027-01-10T12:00:00.000Z");
  assert.equal(data.checks.length, CHECKS.length);
  assert.equal(data.checks.find((c) => c.id === "apps-home").status, "down");
  assert.equal(data.checks.find((c) => c.id === "roles-page").status, "up");
  assert.deepEqual(data.posts.map((p) => p.title), ["Sign-in is failing"]);
  assert.doesNotMatch(JSON.stringify([data, await store.read()]), /ECONNREFUSED|10\.0\.0\.1/);
});

test("wrong status, missing text and one-off failures are told apart", async () => {
  const [check] = CHECKS;
  const answering = (...responses) => async () => responses.shift();
  const ok = () => new Response(check.expectedBody, { status: check.expectedStatus });
  const status = async (...responses) => (await runChecks([check], answering(...responses)))[0].status;
  assert.equal(await status(new Response("", { status: 502 }), ok()), "up");
  assert.equal(await status(new Response("other"), new Response("other")), "down");
  const moved = () => new Response(check.expectedBody, { status: 302 });
  assert.equal(await status(moved(), moved()), "down");
});

test("history gives uptime, keeps a week and starts again for a new address", () => {
  const at = (status, url = CHECKS[0].url) => [{ slug: CHECKS[0].slug, url, status }];
  let state = record(null, at("down"), now - 8 * 86400000);
  state = record(state, at("up"), minutes(-120));
  state = record(state, at("down"), minutes(-5));
  state = record(state, at("up"), now);
  assert.deepEqual(toStatus(state, now, [CHECKS[0]]).checks[0].uptime, { day: "66.66%", week: "66.66%" });
  assert.deepEqual(state.events.map((e) => e.status), ["down", "up", "down", "up"]);
  const moved = record(state, at("up", "https://new.example.com/"), minutes(5));
  assert.equal(Object.values(moved.checks[CHECKS[0].slug].hours)[0][1], 1);
});

test("a GitHub outage keeps the last notices and does not stop the checks", async () => {
  const store = memory();
  await run({ store, now, fetchImpl: fakeFetch({ issues: [incident] }) });
  await run({ store, now: minutes(20), fetchImpl: fakeFetch({ githubDown: true }) });
  const state = await store.read();
  assert.equal(state.posts.length, 1);
  assert.equal(state.checkedAt, new Date(minutes(20)).toISOString());
});

test("GitHub is asked at most every 15 minutes, with a token only if given", async () => {
  const store = memory();
  const asked = async (at, token) => {
    const calls = [];
    await run({ store, token, now: at, fetchImpl: fakeFetch({ calls }) });
    return calls.filter((c) => c.url.startsWith("https://api.github.com/"));
  };
  const first = await asked(now);
  assert.ok(first.length > 0);
  assert.equal(first[0].init.headers.authorization, undefined);
  assert.equal((await asked(minutes(10))).length, 0);
  assert.equal((await asked(minutes(15) - 400, "t0ken"))[0].init.headers.authorization, "Bearer t0ken");
});

test("before the first run the page data is an error, never 'up'", async () => {
  assert.equal((await statusResponse(memory())).status, 503);
});

test("a store that cannot be read gives a plain error without the reason", async (t) => {
  t.mock.method(console, "error", () => {});
  const broken = { read: async () => { throw new Error("secret detail"); } };
  const response = await statusResponse(broken);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), "no results yet");
});

test("Netlify's cache ignores made-up query strings", async () => {
  const source = readFileSync("hosts/netlify/functions/status.mjs", "utf8");
  assert.match(source, /"netlify-vary": "query=_"/);
});

test("the Worker stores a scheduled run and serves only status.json", async (t) => {
  t.mock.method(globalThis, "fetch", fakeFetch());
  const values = new Map();
  const env = {
    STATE: {
      get: async (key) => (values.has(key) ? JSON.parse(values.get(key)) : null),
      put: async (key, value) => void values.set(key, value),
    },
  };
  await worker.scheduled({}, env);
  const response = await worker.fetch(new Request("https://x.example/status.json"), env);
  assert.equal((await response.json()).checks.every((c) => c.status === "up"), true);
  assert.equal((await worker.fetch(new Request("https://x.example/state"), env)).status, 404);
});

test("both hosts check as often as the page promises", () => {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  assert.match(read("hosts/cloudflare/wrangler.toml"), /crons = \["\*\/5 \* \* \* \*"\]/);
  assert.match(read("hosts/netlify/functions/check.mjs"), /schedule: "\*\/5 \* \* \* \*"/);
});
