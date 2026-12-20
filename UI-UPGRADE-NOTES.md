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
