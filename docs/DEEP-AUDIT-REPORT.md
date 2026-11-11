# PHCCL 2.0 — Deep Bug, UX और Product Upgrade Audit

**Audit date:** 11 November 2026  
**Scope:** `web/`, Supabase migrations/tests, deployment configuration, existing UI/UX documentation और six comparable cricket platforms.  
**Overall verdict:** PHCCL में scoring engine और feature breadth मजबूत है, लेकिन production-readiness का अगला bottleneck नई features नहीं बल्कि **offline reliability, accessibility, Hindi typography, sync trust, correction workflow और design-system cleanup** है.

## 1. सबसे पहले क्या समझना चाहिए

यह project basic scoreboard नहीं है. इसमें offline-first scoring, public viewer, teams, players, tournaments, standings, live broadcasting, win probability, phase statistics, awards, QR links, sponsors, CSV exports और Hindi viewer जैसे कई हिस्से हैं. `npm test` में **379/379 tests pass**, `npm run build` pass और production dependency audit में vulnerabilities नहीं मिलीं.

फिर भी “tests pass” का अर्थ यह नहीं है कि end-to-end product production-safe है. Existing tests मुख्यतः engine, XSS, permissions, persistence और pure logic cover करते हैं. Browser focus management, real Supabase deployment, low-connectivity recovery, screen-reader behavior, Hindi font rendering, service-worker update behavior और deployed HTTP headers अभी पूरी तरह prove नहीं हुए हैं.

एक महत्वपूर्ण documentation inconsistency भी है: `README.md` में Category-A features implemented बताये गये हैं, जबकि `CATEGORY-A-FEATURES.md` के बाद का section बताता है कि कई features के UI integration अभी बाकी हैं. इसलिए product roadmap में **logic complete** और **user-facing feature complete** को अलग status में दिखाना चाहिए.

## 2. Verified engineering status

- `npm test`: 379 passed, 0 failed.
- `npm run build`: successful.
- `npm audit --omit=dev`: 0 vulnerabilities reported.
- All top-level JavaScript files pass `node --check`.
- Build output is comparatively heavy: approximately **452.6 kB JavaScript / 153.8 kB gzip** and **263.2 kB CSS / 54.6 kB gzip**.
- Main project has around twenty linked CSS layers and about 4,000 lines of cascading presentation overrides, as also acknowledged in `docs/UIUX-AUDIT.md`.
- Supabase shell security suites are not runnable as checked in because four `.sh` files have CRLF line endings.

## 3. Bugs and production risks

### P0 — Hindi typography is not actually offline-safe

**Evidence:** `web/fonts.css` and `web/fonts/` contain Latin-only Manrope and DM Sans assets. The UI claims/uses Noto Sans Devanagari fallback, but no Devanagari font is bundled.

**Impact:** Hindi names, matras and mixed Hindi-English labels may render with a device-dependent fallback. Line wrapping, player-card height, score tables, clipping and visual hierarchy can change between Android, iOS, Windows and offline mode. This is especially risky because Hindi support is a stated product differentiator.

**Fix:** Bundle a Devanagari-capable font face, define one central font stack, and regression-test long Hindi names in score console, player/team banners, tables, viewer cards, forms and bottom navigation. Keep Devanagari line-height at least around 1.3 and avoid fixed-height text containers.

### P0 — Bottom sheets/dialogs do not provide a complete accessible modal contract

**Evidence:** `web/sheets.js` creates `role="dialog"` and `aria-modal`, but the audit found no reliable focus trap, no `aria-labelledby` relationship, no background inerting and incomplete focus restoration.

**Impact:** Keyboard and screen-reader users can tab behind an open sheet. In a scorer workflow this can cause accidental interaction with controls underneath an open form, and on mobile it makes nested sheets difficult to understand.

**Fix:** Give each sheet a stable heading ID and `aria-labelledby`; trap Tab/Shift+Tab; mark background content inert while open; support Escape consistently; restore focus to the invoking control; define behavior for nested sheets. Add browser-level keyboard tests.

### P1 — Admin-created Supabase users can fail on live Auth schema

**Evidence:** `supabase/migrations/014_password_nudge.sql` directly inserts into `auth.users` with a hard-coded zero UUID `instance_id`. Similar direct Auth-table insertion exists in earlier migrations.

**Impact:** Standard Supabase installations use a project-specific Auth instance. A foreign-key or schema constraint can reject the insert, leaving the admin UI apparently capable of creating users while the actual account/role creation fails.

**Fix:** Prefer Supabase Admin Auth API through a protected server/Edge Function. If SQL must remain, derive the valid project instance ID from the live Auth schema and test the migration on a staging project. Return an explicit failure to the admin instead of silently proceeding.

### P1 — Database security test suites cannot run in CI/Linux

**Evidence:** `supabase/tests/attack-suite.sh`, `match-assignment-suite.sh`, `owner-player-suite.sh` and `email-privacy-suite.sh` are CRLF files. Heredoc terminators carry `\r`, producing Bash parse errors before database assertions run.

**Impact:** RLS, grants, role assignment and email privacy regressions can ship without any real security assertion executing. The repository may report that a security suite exists while CI has never evaluated it.

**Fix:** Convert all shell tests to LF, add `bash -n supabase/tests/*.sh` to CI, run against an ephemeral/staging Supabase database and fail the pipeline when a suite exits before assertions.

### P1 — Overlay has a CSP gap

**Evidence:** `web/index.html` includes a CSP, but `web/overlay.html` does not. `web/vercel.json` supplies general security headers but no overlay-specific CSP policy.

**Impact:** Overlay is a separate runtime that renders score data. A future unsafe sink or dependency in that entry point would not receive the same browser-level containment as the main app.

**Fix:** Add a purpose-specific CSP to `overlay.html` or its response headers. Allow only self scripts/styles, required Supabase origins and the minimum image/data sources. Add a deployment assertion for `/overlay.html` security headers.

### P1 — Critical boot/config scripts produce Vite warnings

**Evidence:** Build warns that `theme-boot.js` and `public-config.js` in `index.html`, plus `public-config.js` in `overlay.html`, cannot be bundled without `type="module"`.

**Impact:** The build succeeds today, but warnings can hide a future path, caching or deployment mistake in theme/config boot behavior.

**Fix:** Either intentionally keep them as classic scripts with a documented reason and a CI asset-existence check, or import them into the module graph. Verify that `public-config.js`, theme boot and service-worker updates are served with correct no-cache behavior.

### P1 — Tabs have incomplete ARIA keyboard behavior

**Evidence:** Generated tabs expose `role="tablist"`, `role="tab"` and `aria-selected`, but not consistently `aria-controls`, panel IDs, roving tabindex or arrow/Home/End keyboard navigation.

**Impact:** Keyboard users must tab through every tab, and assistive technology cannot reliably understand the relationship between a tab and its panel.

**Fix:** Use one shared tab component across scorer, viewer, team, player, match-centre and settings pages. Add stable tab/panel IDs, `aria-controls`, `aria-labelledby`, roving tabindex and arrow-key navigation.

### P2 — Viewer navigation and documentation are out of sync

**Evidence:** `docs/UIUX-AUDIT.md` describes viewer navigation as Live · Recent · Stats, while `web/index.html` exposes Live and Stats in the primary viewer nav. Routes for recent/upcoming exist in code but are not equally discoverable.

**Impact:** Users may not find completed or upcoming matches, and support/documentation will describe a product different from the current UI.

**Fix:** Make Live, Recent/Results and Stats explicit viewer destinations, or deliberately make Live contain clear Recent and Upcoming tabs with visible links. Re-baseline the route map documentation after deciding one canonical information architecture.

### P2 — Offline sync trust model needs clearer product states

**Evidence:** The product is marketed as offline-first, but the audit and benchmark show that users need visible distinction between locally recorded, queued, syncing, synced, conflict and publicly published data.

**Impact:** A scorer may believe a ball is public when it is only stored locally, or may lose trust after reconnecting. Silent stale publication is more damaging than a visible delay.

**Fix:** Put a persistent sync status in scorer and viewer contexts: last successful sync time, pending events count, current authority/device, retry state and conflict action. Define one authoritative live scorer and an explicit handoff flow.

## 4. Buttons, links और fonts — direct answer

### Buttons: upgrade/refine करना चाहिए — full visual rewrite नहीं

Current buttons look premium, but the combination of gradient, sheen, ripple, glow, hover lift and multiple CSS overrides makes hierarchy noisy and brittle. Keep a restrained three-level system:

1. **Primary:** one strong filled CTA per view, such as “Start scoring”, “Go live” or “Save”.
2. **Secondary:** neutral outlined/soft button for adjacent actions.
3. **Tertiary/text:** quiet action for share, edit, export or navigation.

Danger actions should not visually compete with primary actions. Delete, revoke and reset should be text/outline danger actions with confirmation and clear consequences.

Set a consistent minimum interactive hit area of approximately 44px for scorer controls, icon buttons, tabs, segmented controls and bottom-nav items. The current `.btn.sm` 36px default is too small for repeated outdoor/mobile scoring, even though a coarse-pointer override exists. Preserve visible labels for critical scoring actions; icon-only controls need a tooltip/accessible name and a visible focus state.

### Links: affordance upgrade required

`styles.css` globally removes anchor underlines. That is acceptable for button-like navigation cards, but not for inline links in help text, privacy, sharing explanations or legal content. Restore underline for prose links; keep no-underline only for clearly button-like cards with hover, focus and current states.

Use a consistent external-link treatment, distinguish visited/current state where useful, and never rely on color alone. Make public match, team, player and tournament links easy to copy/share as stable URLs. The most valuable link upgrade is not decoration; it is reliable deep linking and a clear share action.

### Fonts: strongly upgrade, especially for Hindi

Do not ship the current Latin-only font setup as the final Hindi product. Add a bundled Devanagari-capable font and test mixed-script typography. Use tabular numerals for scores, runs, overs, wickets and percentages, but do not use fixed heights that can clip Hindi glyphs.

Recommended system:

- Display/brand: Manrope or a similar distinctive Latin face.
- UI/body: one Devanagari-capable family with Latin coverage, or a deliberately paired Latin + Devanagari family.
- Score numbers: tabular numerals, high contrast, stable width.
- Labels: sentence case by default; reserve uppercase tracking for small metadata only.

## 5. UX and design-system findings

The strongest existing UI work is the already-documented reduction of repeated actions, tab scroll hints, table edge fades, mobile bottom padding and viewer/scorer accent alignment. The next step should not be more decorative effects. It should be a stable component system.

The CSS stack is too fragmented: `styles.css`, `premium.css`, `pro.css`, `ux.css`, `viewer-pro.css`, `viewer-tabs.css`, `luxe*.css`, `ultimate-card.css`, `match-tabs.css` and other layers all override shared primitives. This makes changes to `.btn`, `.card`, `.sheet`, `.nav`, `.toast` and tabs difficult to predict.

Refactor toward:

- `tokens.css`: colors, spacing, radii, shadows, typography, motion and z-index.
- `primitives.css`: button, link, input, card, sheet, toast, tabs, table-scroll.
- `scorer.css`: scorer-only layouts and interaction states.
- `viewer.css`: public viewer-only layouts.
- `effects.css`: optional visual polish loaded only where needed.

Use CSS `@layer` or an equivalent explicit order. Move recurring inline styles from generated HTML into semantic classes or controlled CSS variables. Keep data-driven values such as chart width or team color as variables only.

The visual polish should also be performance-budgeted. Lazy-load scorer-only effects and advanced result-card code where possible. Avoid cursor spotlight, 3-D tilt, aurora and count-up animation on score-critical surfaces. Maintain reduced-motion support and test low-power/mobile behavior. Live score refresh should not replay entrance animation or cause layout shift.

## 6. Comparable product research: what the market says

The benchmark covered CricHeroes, CricClubs, MyCricket, Play-Cricket, CricHQ and NV Play Cricket.

Across these products, the table stakes are ball-by-ball scoring, public live scorecard/match centre, teams and players, fixtures and standings, basic batting/bowling stats, match/tournament pages, correction/resume capability and simple sharing. CricHeroes and CricClubs show the breadth expected from mature grassroots ecosystems. MyCricket shows that a focused tournament-branded product can still cover the essential local-league information architecture.

Play-Cricket and NV Play provide the strongest reliability lessons. Play-Cricket documents downloading a fixture, scoring locally and syncing later. NV Play documents offline scoring while making it clear that a match is not live-visible until synchronization. PHCCL should adopt this explicit delayed-publication model rather than implying that offline automatically means public live updates.

CricHQ is a maintenance warning: historical capability is not enough if the app is no longer actively available or supported. PHCCL should prioritize installability, update reliability, support documentation and affordable Android compatibility before expanding into broadcast complexity.

Most benchmarks do not clearly document Hindi support, accessibility, conflict resolution or detailed push-notification behavior. That gives PHCCL a credible differentiation opportunity: make bilingual accessibility and sync behavior explicit, testable product promises rather than marketing assumptions.

## 7. Recommended feature roadmap

### P0: reliability and trust

- Bundle and test Devanagari fonts.
- Fix modal focus/inert behavior and tab semantics.
- Repair Supabase Auth user creation and test on staging.
- Convert security suites to LF and run them in CI.
- Add overlay CSP and deployment header tests.
- Define local / queued / syncing / synced / conflict / published states.
- Persist every scoring event locally before attempting network sync.
- Show pending count, last sync, retry and recovery after app/device interruption.
- Define one authoritative live scorer and controlled scorer handoff.

### P1: scorer workflow

- Start an ad-hoc tennis-ball match without requiring a pre-created fixture.
- Reduce setup to teams, overs/rules and players in a few clear steps.
- Make run, extra, wicket, undo and correction controls large and thumb-friendly.
- Add ball/over edit, player/bowler replacement, post-match review and audit history.
- Add illustrated Hindi/English in-app scorer guide and contextual help.
- Preserve optional guest/device-local mode with later account linking.

### P1: viewer and sharing

- Add stable public URLs for match, tournament, team and player.
- Make Live, Recent/Results and Upcoming discoverable.
- Add one-tap share link plus a lightweight scorecard/share image later.
- Keep public viewing account-free and low-bandwidth friendly.
- Show whether the public score is live, delayed or last synchronized.

### P1: tournament operations

- Finish UI integration for fixture generator, clash detection and knockout brackets.
- Provide teams, squads, grounds, officials, rounds, points rules and standings in one organizer flow.
- Add sponsor placement, tournament exports and season archive.
- Support local flexible rules instead of only formal cricket assumptions.

### P2: engagement and analytics

- Add opt-in follows for teams, players and tournaments.
- Notification preferences: match start, wicket, innings break, result, fixture change and table update.
- Surface phase stats, player comparison, career history and run-rate charts after core stats are easy to read.
- Add Hindi template commentary only after event data and translations are stable.

### P3: optional organizer upgrades

- OBS/YouTube overlay hardening.
- External streaming links, sponsor rotations and lightweight galleries.
- WhatsApp scorecard image.
- Wagon wheel/pitch map.
- Auction/draft, umpire assignment and registration-fee tracking.
- AI highlights only after the score pipeline, storage, moderation and cost model are ready.

## 8. Monetization recommendation

Keep casual scoring and basic public viewing free. Charge organizers, not fans, for branded tournament pages, custom domain, advanced exports, sponsor controls, moderation/admin seats, season archive, advanced analytics and optional streaming/overlay services.

Publish one current pricing, privacy, sync and feature contract. Competitor evidence—especially CricClubs—shows that conflicting claims about free tiers, ads and in-app purchases create distrust. PHCCL’s community positioning is stronger with transparent organizer plans and no basic fan paywall.

## 9. Suggested acceptance criteria for the next release

- A Hindi player/team name renders consistently offline on Android, iOS and desktop without clipping.
- Keyboard users cannot tab outside an open sheet; closing it restores focus to the opener.
- Every tab has a correctly associated panel and keyboard arrow navigation.
- A scorer can create a match, record balls offline, close/reopen the app, reconnect and see an explicit queued-to-synced transition.
- A second device cannot silently overwrite the authoritative scorer; conflict or handoff is visible.
- Public viewer shows the last published/synchronized timestamp and does not imply a live state when the scorer is offline.
- All Supabase shell security suites parse and execute in CI.
- `/overlay.html` has a verified CSP/security-header response.
- Primary/secondary/danger button hierarchy and 44px touch target behavior are consistent at 320, 360, 390, 430, 768, 1024 and 1366px.
- Public viewer exposes Live plus Recent/Upcoming without relying on hidden routes.

## References

[1]: https://cricheroes.com/faq "CricHeroes FAQ"
[2]: https://play.google.com/store/apps/details?id=com.cricheroes.cricheroes.alpha%26hl=en_US "CricHeroes Google Play listing"
[3]: https://cricclubs.com/faq.do "CricClubs FAQ"
[4]: https://cricclubs.com/pricing.do "CricClubs pricing"
[5]: https://play.google.com/store/apps/details?id=com.cricclubs%26hl=en_US "CricClubs Google Play listing"
[6]: https://apps.apple.com/au/app/my-cricket-app-local-tournment/id1450603012 "My Cricket App App Store listing"
[7]: http://myappstores.com/cricket "My Cricket developer product page"
[8]: https://play-cricket.ecb.co.uk/hc/en-us/articles/360018664597-How-to-Score-on-PCS "Play-Cricket scoring help"
[9]: https://play-cricket.ecb.co.uk/hc/en-us/articles/115004273149-Scoring-A-Match-Offline-PCS "Play-Cricket offline scoring help"
[10]: https://play-cricket.ecb.co.uk/hc/en-us/articles/360000739725-Getting-Started-With-PCS "Play-Cricket getting started help"
[11]: https://www.crichq.com/ "CricHQ official site"
[12]: https://www.appbrain.com/app/crichq-live-cricket-scoring/nz.co.nuffie.android.crichq "CricHQ app history record"
[13]: https://cricketswitzerland.ch/2021/09/20/crichq/ "Cricket Switzerland CricHQ deployment"
[14]: https://www.nvplay.com/products/cricket-scoring-software "NV Play cricket scoring software"
[15]: https://support.nvplay.com/hc/en-gb/articles/5618438972185-Common-Questions-About-Mobile-Scoring "NV Play mobile scoring support"
[16]: https://www.nvplay.com/pricing "NV Play pricing"
[17]: https://cricheroes.com/associations "CricHeroes associations"
[18]: https://cricclubs.com/leagueManagement.do "CricClubs league management"
[19]: https://apps.apple.com/us/app/play-cricket-scorer/id1213190783 "Play-Cricket Scorer App Store listing"
[20]: https://apps.apple.com/us/app/nv-play-cricket-scorer/id1616737129 "NV Play Scorer App Store listing"
