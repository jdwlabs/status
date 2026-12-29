import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseChecks } from "../scripts/checks.mjs";
import { generate } from "../scripts/generate-upptimerc.mjs";

const good = {
  name: "Example site",
  group: "Apps",
  url: "https://www.example.com/",
  expectedStatus: 200,
  expectedBody: "<title>Example</title>",
};
const list = (...checks) => JSON.stringify({ checks });
const github = JSON.stringify({ owner: "o", repo: "r", cname: "status.example.com", assignees: ["a"] });
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("a valid list becomes Upptime config", () => {
  const output = generate(list(good), github);
  const config = JSON.parse(output.slice(output.indexOf("\n") + 1));
  assert.deepEqual(config.sites, [
    {
      name: "Example site",
      slug: "example-site",
      url: "https://www.example.com/",
      expectedStatusCodes: [200],
      __dangerous__body_down_if_text_missing: "<title>Example</title>",
      maxRedirects: 0,
    },
  ]);
  assert.equal(config["status-website"].cname, "status.example.com");
  assert.deepEqual(config.secrets, []);
  assert.equal(config.commitMessages.commitAuthorName, "github-actions[bot]");
  assert.match(config.commitMessages.commitAuthorEmail, /github-actions\[bot\]@users\.noreply\.github\.com$/);
});

test("a duplicate name is refused", () => {
  assert.throws(() => parseChecks(list(good, { ...good, name: "example  SITE" })), /duplicate name/);
});

test("each missing field is refused", () => {
  for (const field of Object.keys(good)) {
    const { [field]: _omitted, ...rest } = good;
    assert.throws(() => parseChecks(list(rest)), new RegExp(`missing field ${field}`));
  }
});

test("wrong types and unknown fields are refused", () => {
  assert.throws(() => parseChecks(list({ ...good, expectedStatus: "200" })), /status code/);
  assert.throws(() => parseChecks(list({ ...good, headers: [] })), /unknown field/);
  assert.throws(() => parseChecks(list()), /non-empty/);
});

test("private, non-https and token-leaking addresses are refused", () => {
  const refused = [
    "http://www.example.com/",
    "tcp://www.example.com",
    "https://localhost/",
    "https://intranet/",
    "https://10.0.0.1/",
    "https://192.168.1.10/",
    "https://8.8.8.8/",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://[::1]/",
    "https://printer.local/",
    "https://db.prod.svc.cluster.local/",
    "https://box.lan./",
    "https://host.tailnet.ts.net/",
    "https://user:pass@www.example.com/",
    "https://www.example.com:8443/",
    "https://www.example.com/?key=1",
    "https://www.example.com/$GH_PAT",
    "not a url",
  ];
  for (const url of refused) {
    assert.throws(() => parseChecks(list({ ...good, url })), /url/, url);
  }
  assert.throws(() => parseChecks(list({ ...good, expectedBody: "$GH_PAT" })), /expectedBody/);
});

test("the committed config matches the committed list", () => {
  assert.equal(read(".upptimerc.yml"), generate(read("checks.json"), read("github.json")));
});
