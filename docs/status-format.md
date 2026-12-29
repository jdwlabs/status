# `status.json`

The page in `site/` reads one file, `status.json`, from its own folder. Any host
can serve that page as long as it writes this format.

| Field | Type | Meaning |
|---|---|---|
| `version` | `1` | Format version. |
| `checkedAt` | ISO 8601 UTC | When the checks last ran successfully. Never the publish time. |
| `staleAfterMinutes` | number | Older than this, the page shows everything as unknown. |
| `checks[]` | list | One entry per check, in list order. |
| `checks[].id`, `name`, `group`, `url` | text | From `checks.json`; `id` is derived from the name. |
| `checks[].status` | `up`, `degraded`, `down`, `maintenance`, `unknown` | No result is `unknown`, never `up`. |
| `checks[].maintenance` | optional `{ "until", "then" }` | With status `maintenance`: from `until`, the page shows `then`. |
| `checks[].uptime` | optional `{ "day", "week" }` | Percent text such as `"99.90%"`. |
| `posts[]` | list, newest first | Incidents and maintenance. Empty when none. |
| `posts[].kind` | `incident`, `maintenance` | |
| `posts[].title` | text | Shown as plain text. |
| `posts[].state` | `open`, `closed` | |
| `posts[].createdAt`, `closedAt` | ISO 8601 | `closedAt` only when closed. |
| `posts[].startsAt`, `endsAt`, `affected` | optional | Maintenance window and check ids. |
| `posts[].updates[]` | `{ "at", "text" }`, oldest first | Plain text; markup is not rendered. |

Only put public text in this file.

```json
{
  "version": 1,
  "checkedAt": "2027-01-10T12:00:00Z",
  "staleAfterMinutes": 30,
  "checks": [
    { "id": "apps-home", "name": "Apps home", "group": "Apps",
      "url": "https://container.prd.jdwlabs.com/", "status": "up",
      "uptime": { "day": "100.00%", "week": "99.90%" } }
  ],
  "posts": []
}
```
