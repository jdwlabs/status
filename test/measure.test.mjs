import { test } from "node:test";
import assert from "node:assert/strict";
import { measure } from "../scripts/measure-interval.mjs";

const now = Date.parse("2027-01-10T12:00:00Z");
const run = (minutesAgo, over) => ({
  event: "schedule",
  conclusion: "success",
  run_started_at: new Date(now - minutesAgo * 60000).toISOString(),
  ...over,
});

test("median and longest gap include the gap up to now", () => {
  const runs = [run(100), run(95), run(90, { event: "workflow_dispatch" }), run(60)];
  assert.deepEqual(measure(runs, now, 1), { runs: 1, coveredHours: 1, medianMinutes: 30, longestMinutes: 60 });
  assert.equal(measure(runs, now, 48).longestMinutes, 60);
  assert.equal(measure(runs, now, 48).medianMinutes, 5);
});

test("failed runs and runs no timer started do not count", () => {
  const result = measure([run(30), run(20, { conclusion: "failure" }), run(10, { event: "issues" })], now, 48);
  assert.equal(result.runs, 1);
  assert.equal(result.longestMinutes, 30);
  assert.equal(result.coveredHours, 0.5);
  assert.deepEqual(measure([], now, 48), { runs: 0, coveredHours: 0, medianMinutes: null, longestMinutes: null });
});
