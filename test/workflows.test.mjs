import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("runs that push wait for each other and are not replaced", () => {
  for (const name of ["uptime.yml", "daily.yml"]) {
    const text = readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
    assert.match(text, /group: upptime-commits\n +cancel-in-progress: false\n(?: +#.*\n)? +queue: max\n/, name);
  }
});
