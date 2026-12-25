# Live score feed on Cloudflare (free)

Vercel's free plan counts every request, also the ones its cache answers: 1,000,000 a month. Watching live is almost all of them. With this feed the pages of spectators ask a small Cloudflare Worker for the score and send the "who is watching" heartbeat there. Cloudflare's free plan allows 100,000 requests a day.

If the Worker stops or its day is used up, the pages go back to `/api/live` on the main site for five minutes at a time, at the slow pace (30 seconds). Scoring never uses the Worker.

The live Worker is `https://phccl-feed.phccl.workers.dev`. Builds on Vercel use it. To switch it off, set the Vercel variable `PHCCL_FEED_URL` to `off` and redeploy.

## Set up another one

1. `cd web && npm install && npm run worker` writes `dist-worker/phccl-feed.js`, one file.
2. In Cloudflare: **Workers & Pages**, **Create application**, **Start with Hello World!**, name it `phccl-feed`, **Deploy**. Then **Edit code**, replace everything with that file, **Deploy**.
3. In the Worker's settings add the variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` with the same values as on Vercel. Use the public (anon or publishable) key, never the secret one.
4. Open `https://<worker address>/live`. It must show `{"mode":...`.
5. Build the site with `PHCCL_FEED_URL=https://<worker address>`. The build adds the address to the page's security policy. Local and test builds have no feed unless this variable is set.

The Worker can read published scores and send the heartbeat. It has no other path and no write access.
