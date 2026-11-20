# CSS layers

There is no CSS build step of our own: `web/index.html` links the stylesheets in a fixed order and **the link order is the cascade**
(later file wins when specificity is equal). Vite bundles them into one file in that same order.

| Group | Files (in order) |
|---|---|
| Foundation | `fonts.css`, `tokens.css`, `styles.css` |
| Studio / viewer base | `premium.css`, `broadcast.css`, `pro.css`, `ux.css`, `qm.css`, `viewer-pro.css`, `viewer-tabs.css`, `release.css`, `presence.css` |
| Luxe | `luxe.css`, `lux-pro.css`, `polish.css`, **`luxe-late.css`** (was `luxe-max` + `luxe-ultra` + `luxe-ultimate`) |
| Components on top | `ultimate-card.css`, `match-tabs.css`, `cards.css`, `prestige.css` |
| Last word | `consistency.css` |

## Rules
* Do **not** add a new layer file. Put new rules in the file that owns the component; if it is a deliberate override, `consistency.css`.
* Merge only files that are **adjacent** in the order above and keep their rules in the same order. Then check that nothing changed:
  build before and after and compare `dist/assets/main-*.css` (`cmp` must say identical). The `luxe-late.css` merge was done and verified this way.
* Removed as dead: `privacy.css` (was never linked).

## Next merge candidates (not done yet)
`ultimate-card.css` + `match-tabs.css` + `cards.css` + `prestige.css` (adjacent), then `viewer-pro.css` + `viewer-tabs.css`.
Overlapping selectors across layers (the same rule restyled three times) need a visual comparison (`npm run visual`) before they are collapsed; that is a design decision, not a mechanical one.
