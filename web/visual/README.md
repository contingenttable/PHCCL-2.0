# Visual + end-to-end checks

`npm run e2e` builds the app, opens the real thing in a headless browser (local mode, demo league, frozen clock) and visits every
studio screen on a phone (dark) and a desktop (light) plus the public viewer routes.

It fails on: uncaught errors, console errors, content sticking out past the screen edge, icon-only buttons with no accessible
name, images with no alt, and any visual change against `baseline/` (default tolerance 0.02% of pixels; override with `E2E_TOLERANCE`).

- First time on a machine: `npx playwright-core install chromium` (or set `CHROME_PATH`), then `npm run e2e:update` to record
  *your* baseline. Different OS / browser versions render fonts slightly differently, so baselines are only comparable on the same setup
  (a CI container is ideal).
- After an intended design change: `npm run e2e`, look at `diff/`, then `npm run e2e:update`.
- `node scripts/e2e.mjs --only=team` runs just the matching screens.
- `current/` and `diff/` are scratch output (git-ignored).
