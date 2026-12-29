// Upptime stops every check when it cannot read a maintenance block, so a bad
// one loses its label before Upptime sees it.
import { pathToFileURL } from "node:url";
import { createApi } from "./github.mjs";

export function maintenanceProblems(body) {
  if (!body?.includes("<!--")) return ["there is no comment block with start and end"];
  // Split the way Upptime does, including a block that is never closed.
  const lines = body.split("<!--")[1].split("-->")[0].split("\n").filter((l) => l.trim() && l.includes(":"));
  const meta = {};
  const problems = [];
  for (const line of lines) {
    const [key, value] = line.split(/:(.+)/);
    if (value === undefined) problems.push(`the line "${line.trim()}" has nothing after its colon`);
    else meta[key.trim()] = value.trim();
  }
  if (!body.slice(body.indexOf("<!--")).includes("-->")) problems.push("the comment block is not closed");
  const start = Date.parse(meta.start);
  const end = Date.parse(meta.end);
  if (Number.isNaN(start)) problems.push("start is missing or is not a date and time");
  if (Number.isNaN(end)) problems.push("end is missing or is not a date and time");
  if (end <= start) problems.push("end is not after start");
  return problems;
}

export async function quarantine(api, log = console.log) {
  const issues = await api.list("/issues", { state: "open", labels: "maintenance" });
  let bad = 0;
  for (const issue of issues) {
    const problems = maintenanceProblems(issue.body);
    if (!problems.length) continue;
    bad += 1;
    await api.request(`/issues/${issue.number}/labels/maintenance`, { method: "DELETE" });
    const why = problems.map((p) => p.replace(/[`\r\n]+/g, " ")).join("; ");
    log(`::error title=Maintenance issue ${issue.number} ignored::${why.replace(/%/g, "%25")}`);
    await api.request(`/issues/${issue.number}/comments`, {
      method: "POST",
      body: {
        body: `This maintenance window is **not active**, and the \`maintenance\` label was removed so that checks keep running. Problem: \`${why}\`. Edit the issue, then add the label again.`,
      },
    });
  }
  log(`${issues.length} open maintenance issues, ${bad} malformed`);
  return bad;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository } = process.env;
  if (!token || !repository) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  await quarantine(createApi(token, repository));
}
