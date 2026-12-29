import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseChecks } from "./checks.mjs";

export function buildConfig(checks, github) {
  return {
    owner: github.owner,
    repo: github.repo,
    sites: checks.map((check) => ({
      name: check.name,
      slug: check.slug,
      url: check.url,
      expectedStatusCodes: [check.expectedStatus],
      __dangerous__body_down_if_text_missing: check.expectedBody,
      // A redirect is a different answer from the one the list expects.
      maxRedirects: 0,
    })),
    assignees: github.assignees,
    // Upptime otherwise commits as its own bot account.
    commitMessages: {
      commitAuthorName: "github-actions[bot]",
      commitAuthorEmail: "41898282+github-actions[bot]@users.noreply.github.com",
    },
    "status-website": { cname: github.cname },
    // The workflow token cannot delete issues or edit repository settings.
    skipDeleteIssues: true,
    skipDescriptionUpdate: true,
    skipTopicsUpdate: true,
    skipHomepageUpdate: true,
    skipGeneratingWebsite: true,
    // Empty allowlist: no repository secret is ever offered to a check.
    secrets: [],
  };
}

// JSON is valid YAML, so no YAML library is needed.
export function render(config) {
  return `# Generated from checks.json and github.json. Do not edit: run npm run generate.\n${JSON.stringify(config, null, 2)}\n`;
}

export function generate(checksText, githubText) {
  return render(buildConfig(parseChecks(checksText), JSON.parse(githubText)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const output = generate(read("checks.json"), read("github.json"));
  const target = new URL("../.upptimerc.yml", import.meta.url);
  if (process.argv.includes("--check")) {
    if (read(".upptimerc.yml") !== output) {
      console.error("error: .upptimerc.yml is out of date; run npm run generate");
      process.exit(1);
    }
    console.log(".upptimerc.yml is up to date");
  } else {
    writeFileSync(target, output);
    console.log("wrote .upptimerc.yml");
  }
}
