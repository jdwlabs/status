import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { dispatch } from "../timer/worker.js";

test("the timer starts the check workflow of this repository on main", async () => {
  const { owner, repo } = JSON.parse(readFileSync(new URL("../github.json", import.meta.url), "utf8"));
  let sent;
  await dispatch({ GITHUB_TOKEN: "example" }, async (url, options) => {
    sent = { url, options };
    return { ok: true, status: 204 };
  });
  assert.equal(sent.url, `https://api.github.com/repos/${owner}/${repo}/actions/workflows/uptime.yml/dispatches`);
  assert.equal(sent.options.method, "POST");
  assert.equal(sent.options.headers.authorization, "Bearer example");
  assert.ok(sent.options.headers["user-agent"]);
  assert.deepEqual(JSON.parse(sent.options.body), { ref: "main" });
  assert.equal(typeof worker.scheduled, "function");
  assert.equal(worker.fetch, undefined);
});

test("a missing token or a refusal is an error", async () => {
  await assert.rejects(dispatch({}), /not set/);
  await assert.rejects(dispatch({ GITHUB_TOKEN: "x" }, async () => ({ ok: false, status: 401 })), /401/);
  const workflow = readFileSync(new URL("../.github/workflows/uptime.yml", import.meta.url), "utf8");
  assert.match(workflow, /^ {2}workflow_dispatch:$/m);
});
