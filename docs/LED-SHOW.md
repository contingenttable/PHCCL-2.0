# LED show: animations and sound of the scoreboard

The board (`#/v/led/<match>`) is an ordinary page. The show is a layer on top of it. It reads the same published score as every spectator, never writes, and
the scorer's own screen has neither animation nor sound.

| Part | File |
|---|---|
| What happened (events with fixed names) | `web/led-events.js` |
| What plays next (priority, waiting, cutting in, cancelling) | `web/led-queue.js` |
| The controller and the layer | `web/led-show.js`, `web/styles/led-show.css` |
| Event list: length, priority, sound cues, moment of the hit | `web/led3d/manifest.js` |
| Scenes, camera and light | `web/led3d/scenes.js`, `stage.js` |
| Reusable 3D assets | `web/led3d/ball.js` (tennis ball), `props.js` (bat, stumps, pad, hands, shoe, crest, trophy, rope, metal letters), `world.js` (stadium, turf, particles), `kit.js` (materials, light) |
| Sound player and files | `web/led-sound.js`, `web/led3d/audio/`, made by `web/scripts/make-led-sounds.py` |
| Settings of this screen, operator panel | `web/led-settings.js`, `web/led-panel.js` |
| Gallery and test match | `web/led-lab.js` (`#/v/ledlab`), `web/led-sim.js` (`#/v/led/sim`) |
| Light version without 3D | `web/led-moments.js`, `led-art.js`, `led-face.js` |

## On match day

1. Open the board on the machine that feeds the LED wall, press the full-screen button, then the speaker button once. Browsers play no sound before a press.
2. The sliders button (or the O key) opens the board controls: volumes, animations on or off, picture quality, skip, clear the queue.
   Keys: O controls, S skip, C clear, M mute.
3. Try everything first at `#/v/ledlab`, and a pretend match at `#/v/led/sim`. Neither touches a real match.

## Rules

- An event is named after the innings, the number of the delivery and the kind, for example `0:27:six`. It plays once. Opening, refreshing or reconnecting
  takes note of where the match stands and replays nothing.
- Up to three deliveries that arrive together are all shown, in order. After a longer gap the board just catches up.
- Undo or a correction removes a moment that is no longer true. The same ball entered again is not celebrated a second time.
- When play runs ahead, wides, no balls, maidens and fours give way first. A result may cut a small moment short once it has made its point.
- The score bar stays visible under the picture, and wide, no ball and free hit take only a strip. The board underneath keeps updating.
- The deliveries of a super over are not published ball by ball, so the board announces the super over and its result, not its fours and sixes.
- Champions and the trophy play when the match is the tournament's final (`fin` in the public snapshot).

## Picture quality

Automatic picks from the graphics chip and memory: high (up to 2560 across, bloom, 4x smoothing), medium (1600), low (1120, no shadows) or the light version.
It steps down by itself when frames take too long, and uses the light version with reduced motion, without WebGL 2, on software rendering, or if the graphics
chip drops the picture. The 3D part (about 260 KB compressed) and the sounds (1.3 MB) load only on a board, never on phones that follow a score.

## Adding an event

Add a line to `manifest.js`, a scene function of the same name to `scenes.js`, an example to `SAMPLE` in `led-sim.js`, a still in `led3d/stills/`, and emit it
from `led-events.js`. `tests/led-events.test.js` fails until all of them are there.

## Licences

| What | Licence | Source |
|---|---|---|
| three.js 0.188 | MIT, © three.js authors | https://github.com/mrdoob/three.js/blob/dev/LICENSE |
| GSAP 3.15 | GSAP Standard "no charge" licence, © Webflow | https://gsap.com/standard-license |
| Archivo, outlines of A to Z and 0 to 9 in `led3d/type.json` | SIL Open Font License 1.1, © The Archivo Project Authors | https://github.com/Omnibus-Type/Archivo |
| Models, textures, scenes, stills | Made for this project in code | `web/led3d/` |
| All 26 sounds | Made for this project in code, no recordings or samples | `web/scripts/make-led-sounds.py` |

No broadcast audio, music, footage, brand logos or remote files are used. No paid service or key is needed.
