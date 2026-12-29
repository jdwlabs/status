// One anonymous GET per listed address, to compare the list with reality.
import { readFileSync } from "node:fs";
import { parseChecks } from "./checks.mjs";

const checks = parseChecks(readFileSync(new URL("../checks.json", import.meta.url), "utf8"));
let mismatches = 0;
for (const check of checks) {
  let problem = null;
  try {
    const response = await fetch(check.url, { redirect: "manual", signal: AbortSignal.timeout(20000) });
    const body = await response.text();
    if (response.status !== check.expectedStatus) problem = `status ${response.status}`;
    else if (!body.includes(check.expectedBody)) problem = "expected text missing";
  } catch (error) {
    problem = error.cause?.code ?? error.name;
  }
  if (problem) mismatches += 1;
  console.log(`${problem ? "MISMATCH" : "ok"}  ${check.url}${problem ? `  (${problem})` : ""}`);
}
console.log(`${checks.length} checked, ${mismatches} mismatched`);
process.exit(mismatches ? 1 : 0);
