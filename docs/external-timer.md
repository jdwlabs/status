# Outside timer

GitHub's five-minute schedule is not reliable. On public Upptime repositories,
most established ones run about every 6.5 hours. **GitHub alone cannot promise
quick detection.** The stale limit stays at 30 minutes, so without a better clock
the page will mostly say the status is unknown.

`timer/` holds a Cloudflare Worker that asks GitHub to run `uptime.yml` every
five minutes. It only starts the workflow; checks and publishing stay on GitHub.
The schedule stays in place as a second clock.

## Token

A fine-grained personal access token:

| Setting | Value |
|---|---|
| Resource owner | `jdwlabs` (the organization may have to approve it) |
| Repository access | **Only select repositories** → `jdwlabs/status` |
| Repository permissions | **Actions: Read and write** |
| Other permissions | none (GitHub adds read-only Metadata itself) |
| Expiration | a date, noted in your calendar |

GitHub has no narrower permission for starting a workflow. Whoever holds this
token can also cancel, re-run, disable and enable this repository's workflows,
approve waiting runs from forks, and delete run logs, caches and artifacts. It
cannot change code or issues directly.

## Set up (owner, free plan)

1. Create the token at GitHub **Settings → Developer settings → Personal access
   tokens → Fine-grained tokens**.
2. In the Cloudflare dashboard create a Worker named `status-timer` and paste
   `timer/worker.js` as its code. Deploy.
3. In its settings add a **Secret** named `GITHUB_TOKEN` and paste the token
   there. Put it nowhere else: not in chat, not in a file.
4. Add a **Cron Trigger** `*/5 * * * *` and turn off the `workers.dev` address.
5. Confirm that new `workflow_dispatch` runs appear under **Actions**.

`timer/wrangler.toml` holds the same settings for anyone who prefers
`wrangler deploy` and `wrangler secret put GITHUB_TOKEN`.

A refused or failed call shows as an error in the Worker's cron events. Nobody is
told when the token expires: the page turns unknown.

## Revoke

- GitHub **Settings → Developer settings → Fine-grained tokens** → the token →
  **Delete**. It stops working at once.
- An organization owner can also revoke it under the organization's
  **Settings → Personal access tokens → Active tokens**.
- Then delete the Worker, or its Cron Trigger and secret.

## Measure for 48 hours before any DNS step

With the repository public, Pages on and the timer running, wait 48 hours, then:

```bash
node scripts/measure-interval.mjs
```

It reads the public run history without a token and prints the number of runs,
the median gap and the longest gap, counting successful scheduled and dispatched
runs. It fails if there are not yet 48 hours of history.

Proposed pass line: median 6 minutes or less and longest gap 30 minutes or less.
If it fails, do not point `status.jdwlabs.com` at the page.
