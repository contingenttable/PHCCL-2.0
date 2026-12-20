# PHCCL UI/UX upgrade — what changed
Presentation only. No scoring logic, database, API, auth or calculation code was touched.

- web/design-system.css (new, loaded last): palette, semantic colours, flat surfaces, buttons, header, bottom nav, match cards, tables (sticky header + team column), leaderboards, tabs, scoring keys, sheets, motion, mobile targets.
- web/index.html: links design-system.css after consistency.css.
- web/views.js: home sections reordered (Live → Next match → Standings → Results → Leaders → League pulse). Markup order only.
- web/app.js: "More" sheet gains Public viewer + Theme rows (theme/eye buttons are hidden from the phone header).
- web/luxe-max.js: effects tier defaults to calm ("lite"); localStorage phccl-fx=full restores rich effects.
- 19 CSS files: text below 12px raised to 12px.
- tests/consistency.test.js, tests/prestige.test.js: layer-order assertions now expect design-system.css last.
- visual/baseline/*: re-recorded for the new look (Chromium 159 / Linux). Re-record on your own setup with `npm run e2e:update`.

Not done: mobile filter bottom sheet, "More" overflow inside Match-centre tabs (tabs scroll instead), merging the 22 legacy CSS files.

## Viewer declutter + Teams / Players / Cups (view-only)
- Live, Upcoming and Completed cards share one compact layout (.vfx in design-system.css, markup in viewer.js): status + tournament, teams, one info block (date · time, venue).
- Removed from list cards: Add to calendar, WhatsApp, chase meter, crease line. Upcoming keeps a small bell reminder. Match-page Share/Export are smaller.
- New public pages: #/v/teams (Teams | Players), #/v/team/<name>, #/v/tournaments, #/v/tournament/<name> (Points table | Matches). Built only from published snapshots + schedule; no edit controls.
- Nav: Live · Teams · Cups · Stats (index.html). Tests: tests/viewer-browse.test.js, xss.test.js extended.
