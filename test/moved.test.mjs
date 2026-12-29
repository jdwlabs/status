import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { resetMoved } from "../scripts/reset-moved-history.mjs";

test("only history for an old address is removed", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "status-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const check = (name, url) => ({ name, group: "g", url, expectedStatus: 200, expectedBody: "x" });
  writeFileSync(
    join(dir, "checks.json"),
    JSON.stringify({ checks: [check("a", "https://new.example.com/"), check("b", "https://b.example.com/"), check("c", "https://c.example.com/")] }),
  );
  mkdirSync(join(dir, "history"));
  writeFileSync(join(dir, "history/a.yml"), "url: https://old.example.com/\nstatus: up\n");
  writeFileSync(join(dir, "history/b.yml"), "url: https://b.example.com/\nstatus: up\n");
  assert.deepEqual(resetMoved(pathToFileURL(dir + sep)), ["a"]);
  assert.equal(existsSync(join(dir, "history/a.yml")), false);
  assert.equal(existsSync(join(dir, "history/b.yml")), true);
});
