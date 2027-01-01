# jdwlabs status

Public status of jdwlabs services, run on GitHub: [Upptime](https://upptime.js.org)
does the checks, GitHub issues hold incidents, and GitHub Pages serves the page.

The same list and page can also run on Cloudflare Workers or Netlify, to compare
the hosts: [docs/other-hosts.md](docs/other-hosts.md).

## How checks work

- `checks.json` is the only list of what is checked: name, group, public address,
  expected status code and text that must appear. It is provider-neutral, so
  another host can use the same list and the same page.
- `npm run generate` turns it and `github.json` into `.upptimerc.yml`. Only
  public `https` addresses on the standard port are accepted.
- `Uptime CI` checks every address, records changes in `history/`, opens an
  issue when one fails and closes it on recovery, then publishes the page.
- `Daily history` records response times and uptime figures.
- A check is an anonymous `GET`. It does not sign in, follow redirects or change
  anything.

To add or change a check, edit `checks.json`, run `npm run generate`,
`npm test` and `npm run verify-live`, then open a pull request. A check's id
comes from its name, so renaming it starts a new history. After an address
change the check shows as unknown until the next run records the new address.

## Limits

- **GitHub alone cannot promise quick detection.** Checks are scheduled every 5
  minutes, but on public Upptime repositories most established ones run about
  every 6.5 hours. An outside timer can start them:
  [docs/external-timer.md](docs/external-timer.md). Measure the real interval for
  48 hours before pointing a domain here.
- If results are more than 30 minutes old, the page shows everything as unknown.
- A GitHub outage stops both the checks and the page.
- Only what a public web address can show is checked. It does not show that
  anyone can join the Minecraft server or that data is backed up.
- GitHub turns schedules off in a public repository after 60 days without
  activity. The daily commit is expected to prevent that.

## Labels

A new repository has neither label. Create them once, before the first notice:

```bash
gh label create incident --force --repo jdwlabs/status --color B3261E --description "Shown on the status page"
gh label create maintenance --force --repo jdwlabs/status --color 1C5D99 --description "Planned work window"
```

## Post an incident

Only the owner posts. Keep internal names, addresses and error text out.

1. Open an issue with the **Incident** template.
2. Add the `incident` label. Without it the issue is not shown.
3. Add updates as comments, and close the issue when recovery is verified.

The page updates a few minutes after each step. Incidents that the monitor opens
by itself show only their title and times; add a comment to explain one.

## Post planned maintenance

1. Open an issue with the **Planned maintenance** template.
2. Set `start` and `end` (UTC) and list the affected check ids in
   `expectedDown`, comma separated. Keep these lines inside the comment block.
3. Add the `maintenance` label.

Keep notes out of that block. A line in it with a colon and nothing after it,
such as an empty `expectedDown:` or `Note:`, cannot be read by Upptime and would
stop every check. Before each run, a malformed issue (that, or a missing or
backwards `start`/`end`) has its `maintenance` label removed and gets a comment
saying why, and the run shows an error. The window is then **not active** and not
on the page. Fix the issue and add the label again.

While the window is open, a listed check that fails shows as planned work and no
incident is opened. The issue closes itself after `end`. Nothing repeats: each
window needs its own issue.

Upptime opens an incident only when a status changes, so **it opens none for a
service that is still down when its window ends**. The page shows it as down from
`end`. A step after each check opens and assigns the missing incident, which
Upptime closes on recovery. It runs only when the checks run, so it can be late.

Check ids: `minecraft-world-map`, `apps-home`, `sign-in-page`, `users-page`,
`roles-page`, `account-api`, `app-directory-api`.

## Tokens

The workflows use only the `GITHUB_TOKEN` that GitHub creates for each run, and
need no repository secret. Only the optional outside timer needs a personal
access token, kept at Cloudflare and never here. Upptime's usual
`GH_PAT` exists to rewrite workflow files, which this repository does by hand.

## Differences from a stock Upptime repository

- Workflows are written by hand and pinned to commit SHAs. Do not add Upptime's
  setup or update-template workflows: they overwrite these.
- The page is `site/`, not Upptime's site. Upptime's site build installs the
  newest npm packages at run time with the token in reach. The format it reads
  is in [docs/status-format.md](docs/status-format.md).
- No response-time graphs: that command also runs unpinned packages.
- Short incidents are kept, because deleting issues needs an admin token.
