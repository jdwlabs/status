import { test } from "node:test";
import assert from "node:assert/strict";
import { isStale, summarize } from "../site/app.js";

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
