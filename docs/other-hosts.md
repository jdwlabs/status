# The page on Cloudflare and Netlify

The same status page can run on three free hosts, to compare them. This guide
covers Cloudflare Workers and Netlify; GitHub is described in the
[README](../README.md).

All three read `checks.json` and serve the files in `site/`. Cloudflare and
Netlify share `hosts/monitor.mjs`, which does on those hosts what Upptime does on
GitHub.

| | GitHub | Cloudflare | Netlify |
|---|---|---|---|
| Runs the checks | Actions, Upptime | Cron Trigger on a Worker | Scheduled function |
| Every 5 minutes | asked for, **not delivered** | scheduled | scheduled |
| Keeps history in | git | Workers KV | Netlify Blobs |
| Opens incidents by itself | yes | **no** | **no** |
| Notices and maintenance | GitHub issues | the same issues, up to 15 minutes later | the same issues, up to 15 minutes later |

## What the two other versions do

- Each run makes one anonymous `GET` per check, without following redirects. A
  failure is tried once more before the check shows as down. There is no "slow"
  state.
- History holds the last result, 7 days of hourly counts and the last 200 status
  changes. Uptime is the share of successful runs, not of time, so missed runs
  do not count against it.
- Incidents and maintenance are written as GitHub issues, as the README
  describes. A failing check alone shows the service as down but creates no
  incident and tells nobody.
- If GitHub cannot be read, checks continue and the page keeps the notices it
  read last. An incident closed during that time stays open on the page. Before
  the first successful read there are no notices.
- The page shows names, public addresses, states, uptime and your notices. Error
  messages from checks are not stored.

## Free-plan limits

Read from the providers' documentation on 1 January 2027. Check them again before
relying on them.

### Cloudflare

| Limit | Free plan | This page uses |
|---|---|---|
| Worker requests | 100,000 a day | 288 scheduled runs, plus 1 a minute for each open page |
| CPU time per scheduled run | 10 ms | **not measured**; waiting for answers does not count |
| Outgoing requests per run | 50 | 7 to 14 for checks; every 15 minutes 8 more, plus 1 for each notice with comments |
| Cron Triggers | 5 per account | 1 |
| KV writes | 1,000 a day | 288 |
| KV reads | 100,000 a day | 1 for each run and each `status.json` request |
| Static files | free, not counted | the page itself |

About 69 pages left open all day would use up the daily requests. The page then
cannot load its results until 00:00 UTC.

Sources: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[KV limits](https://developers.cloudflare.com/kv/platform/limits/),
[static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/),
[Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

### Netlify

| Limit | Free plan |
|---|---|
| Credits | 300 a month, hard limit |
| Production deploy | 15 credits each |
| Function compute (1 GB by default) | 10 credits per GB-hour |
| Bandwidth | 20 credits per GB |
| Web requests | 2 credits per 10,000 |
| Scheduled function run time | 30 seconds at most |

**When the credits run out, every project on the account is paused and visitors
get "Site not available".** Do not share the account with anything else.

Estimates for a 30-day month, **not measured**:

| Use | Credits |
|---|---|
| 8,640 check runs of 1 to 2 seconds | 24 to 48 |
| `status.json` rebuilt at most once a minute, 0.2 seconds each, while someone is looking | up to 24 |
| 5 deploys | 75 |

A run in which every address times out takes about 20 seconds, which costs about
16 credits for each day it lasts. The documentation states no minimum interval
for scheduled functions and no separate price for Blobs storage.

Sources: [credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/),
[scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/),
[function limits](https://docs.netlify.com/build/functions/configuration/),
[Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/).

### GitHub

Runs fail at the last step, **Publish page**, with
`Failed to create deployment (status: 404)`: GitHub Pages is not switched on for
this repository. Checking and building succeed. The owner turns it on under
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

Separately, the schedule asks for a run every 5 minutes and got about 5 a day
between 29 and 31 December 2026. See [external-timer.md](external-timer.md).

## Notices without a token

Cloudflare and Netlify read the issues from GitHub's public API. Without a token
GitHub allows 60 requests an hour per sending address, and these hosts share
their addresses with other customers, so reads may be refused. If the host's log
shows `posts not refreshed`, give it a token:

1. GitHub **Settings → Developer settings → Fine-grained tokens → Generate new
   token**.
2. Repository access: **Public repositories**. Add no permissions. Note the
   expiry date.
3. Store it only at the host, as shown below.

## Test on your own machine

Needs Node 22.19 or newer. No account is needed.

```bash
npm ci
npm test          # fake responses, no network
```

To run either host locally (this checks the real public addresses):

```bash
# Cloudflare
npx wrangler@4.177.0 dev --config hosts/cloudflare/wrangler.toml --test-scheduled
curl "http://localhost:8787/cdn-cgi/local/scheduled"   # run the checks once
# then open http://localhost:8787

# Netlify
npx netlify-cli@27.33.0 dev --offline
npx netlify-cli@27.33.0 functions:invoke check --offline   # in a second terminal
# then open http://localhost:8888
```

## Before deploying either

Deploying makes a new public address. Deploy from an up-to-date `main`:

```bash
git clone https://github.com/jdwlabs/status.git && cd status
npm ci
```

Nothing is connected to the repository, so a merged change reaches these hosts
only when you deploy again.

## Cloudflare

### Deploy

1. Create a free account at <https://dash.cloudflare.com/sign-up> and confirm the
   email address.
2. Sign the command line in; it opens a browser:

   ```bash
   npx wrangler@4.177.0 login
   ```

3. Deploy:

   ```bash
   npx wrangler@4.177.0 deploy --config hosts/cloudflare/wrangler.toml
   ```

   The first deploy creates the KV storage and writes its `id` into
   `wrangler.toml`; keep that change. If asked, choose the account's
   `workers.dev` name. The command prints the page's address.
4. Only if notices need a token, paste it when prompted:

   ```bash
   npx wrangler@4.177.0 secret put GITHUB_TOKEN --config hosts/cloudflare/wrangler.toml
   ```

5. Wait: a new schedule can take 15 minutes to start. Until the first run the
   page says it could not load the status. Logs are in the dashboard under the
   `status-page` Worker.

### Remove

```bash
npx wrangler@4.177.0 delete --config hosts/cloudflare/wrangler.toml
npx wrangler@4.177.0 kv namespace delete --binding STATE --config hosts/cloudflare/wrangler.toml
npx wrangler@4.177.0 logout
```

The second command deletes the history for good. Delete the token on GitHub if
you made one, and close the account if nothing else uses it.

## Netlify

### Deploy

1. Create a free account at <https://app.netlify.com/signup>.
2. Sign the command line in; it opens a browser:

   ```bash
   npx netlify-cli@27.33.0 login
   ```

3. Create the project, then deploy. If the name is taken, choose another. Do not
   connect the Git repository.

   ```bash
   npx netlify-cli@27.33.0 sites:create --name jdwlabs-status
   npx netlify-cli@27.33.0 deploy --prod --no-build
   ```

4. Only if notices need a token: in the dashboard, **Project configuration →
   Environment variables → Add a variable** named `GITHUB_TOKEN`, marked as
   secret. Then deploy again.
5. Wait for the next 5-minute mark, or press **Run now** on the `check` function
   under **Functions**. Until the first run the page says it could not load the
   status.
6. After a day, read the credit use under **Billing** and compare it with the
   estimate above.

### Remove

```bash
npx netlify-cli@27.33.0 status      # shows the project ID
npx netlify-cli@27.33.0 sites:delete <project ID>
npx netlify-cli@27.33.0 logout
```

This deletes the site, its functions and its stored history. Delete the token on
GitHub if you made one, and close the account if nothing else uses it.

## Comparing them

Proposed: pick one 14 days after all three are running. Compare the gaps between
runs, failed or refused requests, how much of each free limit was used, and
whether automatic incidents matter enough to stay on GitHub. No DNS entry is
needed for the comparison.
