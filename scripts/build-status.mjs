// Turns what Upptime keeps in git and in issues into the page's status.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseChecks } from "./checks.mjs";
import { createApi } from "./github.mjs";
import { buildStatus, parseHistory, readPosts } from "./status.mjs";

export { BOT, buildStatus, listIssues, parseHistory, parseWindow, readPosts, toPost } from "./status.mjs";

export const readOptional = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

async function main() {
  const root = new URL("../", import.meta.url);
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository, CHECKED_AT: checkedAt } = process.env;
  if (!token || !repository || !checkedAt) {
    throw new Error("GITHUB_TOKEN, GITHUB_REPOSITORY and CHECKED_AT are required");
  }
  const checks = parseChecks(readFileSync(new URL("checks.json", root), "utf8"));
  const { posters } = JSON.parse(readFileSync(new URL("github.json", root), "utf8"));
  const histories = {};
  for (const { slug } of checks) {
    const text = readOptional(new URL(`history/${slug}.yml`, root));
    if (text) histories[slug] = parseHistory(text);
  }
  const summary = JSON.parse(readOptional(new URL("history/summary.json", root)) ?? "[]");
  const now = Date.now();
  const posts = await readPosts(createApi(token, repository).list, posters, now);
  mkdirSync(new URL("public/", root), { recursive: true });
  const status = buildStatus({ checks, histories, summary, posts, checkedAt, now });
  writeFileSync(new URL("public/status.json", root), `${JSON.stringify(status, null, 2)}\n`);
  console.log(`wrote public/status.json: ${status.checks.length} checks, ${posts.length} posts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
