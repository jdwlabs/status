// Upptime rewrites a history file only when the status changes, so after an
// address change the old file would leave the check unknown. Without the file
// Upptime records the new address on this run.
import { readFileSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseHistory, readOptional } from "./build-status.mjs";
import { parseChecks } from "./checks.mjs";

export function resetMoved(root) {
  const checks = parseChecks(readFileSync(new URL("checks.json", root), "utf8"));
  const moved = [];
  for (const { slug, url } of checks) {
    const file = new URL(`history/${slug}.yml`, root);
    const text = readOptional(file);
    if (text && parseHistory(text).url !== url) {
      rmSync(file);
      moved.push(slug);
    }
  }
  return moved;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const moved = resetMoved(new URL("../", import.meta.url));
  console.log(`${moved.length} checks moved${moved.length ? `: ${moved.join(", ")}` : ""}`);
}
