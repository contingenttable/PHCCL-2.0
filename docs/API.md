# Public score API (version 1)

Read-only JSON for websites, apps and score displays. No key is needed.
Admins find the address, a copy button and working links in the app under Home, **Score API**.

- Base address: `https://<your site>/api/v1`
- Machine-readable description: `/api/v1/openapi.json`
- Only published matches are visible. The API cannot write, and it never returns scorer accounts, nicknames, photos or audit data.

## Endpoints

| Address | What it returns |
|---|---|
| `/matches` | Matches, newest change first. Filters: `status` (`live`, `completed`, `upcoming`), `tournament`, `team` |
| `/matches/{id}` | Full scorecard |
| `/matches/{id}/commentary` | Last 40 balls of each innings |
| `/schedule` | Fixtures that have not started |
| `/tournaments` | Tournaments with teams and match counts |
| `/tournaments/{name}/standings` | Points table, one per group |
| `/players` | Season batting and bowling totals. Filters: `q`, `team` |
| `/reports`, `/reports/{id}` | Approved match reports |
| `/archives`, `/archives/{id}` | Finished seasons |

`/reports` and `/archives` need database update 018. Until it is run they answer `503 not_ready`.

## Pages

Lists return `{"data": [...], "next_cursor": "..."}`. Send `?cursor=<next_cursor>` for the next page and stop when it is `null`. `limit` is 1 to 100 (default 20). A match that gets a new ball while you are paging moves to the front of the list, so read the first page again for the latest scores.

## Caching

| Data | Kept by the CDN for |
|---|---|
| One match, commentary | 5 seconds |
| Match list | 10 seconds |
| Schedule, tournaments, standings, players, reports | 60 seconds |
| Archives | 5 minutes (list), 1 hour (one season) |

Send the `ETag` back as `If-None-Match` to get an empty `304` when nothing has changed. For a live score, one request every 10 seconds is enough.

## Limits

60 requests a minute per address, with short bursts of 30. Over the limit the answer is `429` with `Retry-After`. The count is kept in each server instance, so it is a guard against runaway scripts and not an exact quota. A strict global quota would need a shared store such as Redis.

## Errors

`{"error": {"code": "not_found", "message": "..."}}` with status 400, 404, 405, 429 or 503.

## Versions

Fields may be added to version 1. A field is never renamed or removed; that would be `/api/v2`.

## Example

```js
const r = await fetch('https://<your site>/api/v1/matches?status=live');
const { data } = await r.json();
for (const m of data) console.log(m.teams.join(' v '), m.innings.map(i => `${i.runs}/${i.wickets}`).join(', '));
```
