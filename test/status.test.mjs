import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStatus, parseHistory, toPost } from "../scripts/build-status.mjs";

const now = Date.parse("2027-01-10T12:00:00Z");
const posters = ["owner"];
const issue = (over) => ({
  title: "t",
  state: "open",
  body: "body",
  created_at: "2027-01-10T11:00:00Z",
  labels: [{ name: "incident" }],
  user: { login: "owner" },
  ...over,
});
const check = { slug: "a", name: "A", group: "g", url: "https://a.example.com/" };
const build = (over) =>
  buildStatus({ checks: [check], histories: {}, summary: [], posts: [], checkedAt: "x", now, ...over });

test("history gives the status, and no history is unknown", () => {
  const history = parseHistory("url: https://a.example.com/\nstatus: down\ncode: 500\n");
  assert.equal(build({ histories: { a: history } }).checks[0].status, "down");
  assert.equal(build({}).checks[0].status, "unknown");
});

test("history recorded for another address is not trusted", () => {
  const history = { url: "https://old.example.com/", status: "up" };
  assert.equal(build({ histories: { a: history } }).checks[0].status, "unknown");
});

test("strangers and unlabelled issues stay off the page", () => {
  assert.equal(toPost(issue({ user: { login: "stranger" } }), [], posters, now), null);
  assert.equal(toPost(issue({ labels: [] }), [], posters, now), null);
});

test("only listed people's comments are shown", () => {
  const comments = [
    { user: { login: "stranger" }, body: "spam", created_at: "1" },
    { user: { login: "owner" }, body: "fixed", created_at: "2" },
  ];
  const post = toPost(issue({}), comments, posters, now);
  assert.deepEqual(post.updates.map((u) => u.text), ["body", "fixed"]);
});

test("the monitor's own incident text is not shown", () => {
  const post = toPost(
    issue({ user: { login: "github-actions[bot]" }, labels: [{ name: "status" }], body: "HTTP code: 500" }),
    [],
    posters,
    now,
  );
  assert.deepEqual(post.updates, []);
});

test("an active maintenance window marks a failing check", () => {
  const post = toPost(
    issue({
      labels: [{ name: "maintenance" }],
      body: "<!--\nstart: 2027-01-10T11:00:00Z\nend: 2027-01-10T13:00:00Z\nexpectedDown: a\n-->\nPlanned work.",
    }),
    [],
    posters,
    now,
  );
  const status = build({ posts: [post], histories: { a: { url: check.url, status: "down" } } });
  assert.equal(status.checks[0].status, "maintenance");
  assert.equal(post.updates[0].text, "Planned work.");
});

test("a window records what to show once it ends", () => {
  const post = { kind: "maintenance", state: "open", startsAt: "2027-01-10T11:00:00Z", endsAt: "2027-01-10T13:00:00Z", affected: ["a"] };
  const histories = { a: { url: check.url, status: "down" } };
  assert.deepEqual(build({ posts: [post], histories }).checks[0].maintenance, { until: "2027-01-10T13:00:00.000Z", then: "down" });
  const after = build({ posts: [post], histories, now: Date.parse("2027-01-10T13:00:00Z") });
  assert.equal(after.checks[0].status, "down");
});
