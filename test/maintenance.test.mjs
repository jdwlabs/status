import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maintenanceProblems, quarantine } from "../scripts/validate-maintenance.mjs";

const block = (...lines) => `<!--\n${lines.join("\n")}\n-->\nPlanned work.`;
const start = "start: 2027-01-10T11:00:00Z";
const end = "end: 2027-01-10T13:00:00Z";
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the template and a normal window pass, with either line ending", () => {
  const template = read(".github/ISSUE_TEMPLATE/maintenance.md").split("---\n").slice(2).join("---\n");
  assert.deepEqual(maintenanceProblems(template), []);
  assert.deepEqual(maintenanceProblems(block(start, end, "expectedDown: a").replaceAll("\n", "\r\n")), []);
});

test("lines that stop Upptime are reported", () => {
  for (const line of ["expectedDown:", "Note:", "expectedDown:\r"]) {
    assert.match(maintenanceProblems(block(start, end, line))[0], /nothing after its colon/, line);
  }
});

test("windows that would silently not apply are reported", () => {
  assert.notDeepEqual(maintenanceProblems("no block"), []);
  assert.notDeepEqual(maintenanceProblems(null), []);
  assert.match(maintenanceProblems(block(start))[0], /end is missing/);
  assert.match(maintenanceProblems(block("start: soon", end))[0], /start is missing/);
  assert.match(maintenanceProblems(block(start, "end: 2027-01-10T10:00:00Z"))[0], /not after/);
  assert.match(maintenanceProblems(`<!--\n${start}\n${end}`)[0], /not closed/);
});

test("only the malformed issue loses its label, and is told why", async () => {
  const calls = [];
  const logs = [];
  const api = {
    list: async () => [
      { number: 1, body: block(start, end) },
      { number: 2, body: block(start, end, "Note:") },
    ],
    request: async (path, options) => calls.push([options.method, path, options.body?.body]),
  };
  assert.equal(await quarantine(api, (line) => logs.push(line)), 1);
  assert.deepEqual(calls.map((c) => c.slice(0, 2)), [
    ["DELETE", "/issues/2/labels/maintenance"],
    ["POST", "/issues/2/comments"],
  ]);
  assert.match(calls[1][2], /not active.*Note:/);
  assert.match(logs[0], /^::error /);
});

test("both Upptime jobs validate first, and carry on if that fails", () => {
  for (const file of [".github/workflows/uptime.yml", ".github/workflows/daily.yml"]) {
    const text = read(file);
    const at = text.indexOf("node scripts/validate-maintenance.mjs");
    assert.ok(at > 0 && at < text.indexOf("uses: upptime/uptime-monitor"), file);
    assert.match(text, /continue-on-error: true\n        run: node scripts\/validate-maintenance/, file);
  }
});
