import { test } from "node:test";
import assert from "node:assert/strict";
import { missedIncidents } from "../scripts/open-missed-incidents.mjs";

const now = Date.parse("2027-01-10T14:00:00Z");
const check = { slug: "a", name: "A", url: "https://a.example.com/" };
const window = (over) => ({
  state: "closed",
  closed_at: "2027-01-10T13:05:00Z",
  body: "<!--\nstart: 2027-01-10T11:00:00Z\nend: 2027-01-10T13:00:00Z\nexpectedDown: a\n-->",
  ...over,
});
const incident = (over) => ({ state: "open", created_at: "2027-01-10T09:00:00Z", labels: [{ name: "status" }, { name: "a" }], ...over });
const run = (over) =>
  missedIncidents({
    checks: [check],
    histories: { a: { url: check.url, status: "down" } },
    maintenance: [window()],
    incidents: [],
    now,
    ...over,
  }).map((c) => c.slug);

test("still down after the window, with no incident, is reported", () => {
  assert.deepEqual(run({}), ["a"]);
  assert.deepEqual(run({ maintenance: [window({ state: "open", closed_at: null })] }), ["a"]);
});

test("nothing is opened when it is not needed", () => {
  assert.deepEqual(run({ histories: { a: { url: check.url, status: "up" } } }), []);
  assert.deepEqual(run({ maintenance: [] }), []);
  assert.deepEqual(run({ now: Date.parse("2027-01-10T12:00:00Z"), maintenance: [window({ closed_at: null })] }), []);
  assert.deepEqual(run({ incidents: [incident()] }), []);
  // Once closed by hand it is not opened again.
  assert.deepEqual(run({ incidents: [incident({ state: "closed", created_at: "2027-01-10T13:10:00Z" })] }), []);
});
