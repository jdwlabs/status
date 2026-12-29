import { test } from "node:test";
import assert from "node:assert/strict";
import { currentChecks, isStale, summarize } from "../site/app.js";

const data = { checkedAt: "2027-01-10T12:00:00Z", staleAfterMinutes: 30 };

test("old or unreadable results are never shown as working", () => {
  assert.equal(isStale(data, Date.parse("2027-01-10T12:29:00Z")), false);
  assert.equal(isStale(data, Date.parse("2027-01-10T12:31:00Z")), true);
  assert.equal(isStale({ ...data, checkedAt: "" }, Date.now()), true);
  assert.equal(summarize([{ status: "up" }], true)[0], "unknown");
});

test("the worst state wins", () => {
  assert.equal(summarize([{ status: "up" }, { status: "down" }], false)[0], "down");
  assert.equal(summarize([{ status: "up" }, { status: "unknown" }], false)[0], "unknown");
  assert.equal(summarize([{ status: "up" }], false)[0], "up");
});

test("an open incident is never hidden behind 'all working'", () => {
  const posts = [{ kind: "incident", state: "open", title: "Sign-in is failing" }];
  const up = [{ status: "up" }];
  assert.deepEqual(summarize(up, false, posts), ["degraded", "Open incident: Sign-in is failing."]);
  assert.match(summarize([{ status: "down" }], false, posts)[1], /down\. Open incident/);
  assert.match(summarize(up, true, posts)[1], /out of date.*Sign-in is failing/);
  assert.equal(summarize(up, false, [{ ...posts[0], state: "closed" }])[0], "up");
  assert.equal(summarize(up, false, [{ ...posts[0], kind: "maintenance" }])[0], "up");
});

test("planned work stops covering a failure when the window ends", () => {
  const check = { status: "maintenance", maintenance: { until: "2027-01-10T13:00:00Z", then: "down" } };
  assert.equal(currentChecks([check], Date.parse("2027-01-10T12:59:00Z"))[0].status, "maintenance");
  assert.equal(currentChecks([check], Date.parse("2027-01-10T13:00:00Z"))[0].status, "down");
});
