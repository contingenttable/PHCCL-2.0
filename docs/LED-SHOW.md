# LED show: animations and sound of the scoreboard

The board (`#/v/led/<match>`) is an ordinary page. The show is a layer on top of it. It reads the same published score as every spectator, never writes, and
the scorer's own screen has neither animation nor sound.

| Part | File |
|---|---|
| What happened (events with fixed names) | `web/led-events.js` |
| What plays next (priority, waiting, cutting in, cancelling) | `web/led-queue.js` |
| The controller and the layer | `web/led-show.js`, `web/styles/led-show.css` |
| Event list: length, priority, sound cues, moment of the hit | `web/ledfx/manifest.js` |
| The pictures: pieces, movements, team colours | `web/led-gfx.js`, `web/styles/led-gfx.css` |
| Ball, stump, bail, bat, trophy and coin as pictures | `web/ledfx/img/`, made by `web/scripts/led-props/` |
| Sound player and files | `web/led-sound.js`, `web/ledfx/audio/`, made by `web/scripts/make-led-sounds.py` and, the crowd, `web/scripts/make-led-crowd.py` |
| Settings of this screen, operator panel | `web/led-settings.js`, `web/led-panel.js` |
| Gallery and test match | `web/led-lab.js` (`#/v/ledlab`), `web/led-sim.js` (`#/v/led/sim`) |

## Board designs

Anyone watching can press **Design** at the top left of the board (or the D key) and pick a look: Midnight, Blackout, Gold plaque, Pavilion, Team colours, Daylight.
The choice is kept on that device (`phccl.led` in local storage, `led-settings.js`); it is never sent anywhere, so a viewer cannot change the board at the ground.
To set the ground's own board, open it on that machine and pick there once.

A look is one block of variables and its layout in `web/styles/led-designs.css` plus its name in `web/led-looks.js`. The match, the animations and the sound are the same in all of them.

## QR code

The code in the corner of the board opens this same board when scanned (`/b/<id>`, a short link with the score photo as its preview). `/m/<id>` still opens the match page. It carries no button, but a click or tap on it opens the share options: phone share sheet, WhatsApp, copy link, download.

## Logos

`web/led-logo.js` takes a plain background off a team's logo on the device, so it stands without a ring or a box, on the board and in the animations.
The stored picture is not changed. A logo whose edge has several colours is shown as a plain round picture; a team without a logo shows its initials.

## How the animations are made

Every moment is a handful of finished pieces (letters, planes in the team's colour, the crest, pictures of the ball, the bat and the stumps) that CSS slides, turns
and scales. There is no video, no 3D, no canvas and no script that runs for each frame. Films and 3D scenes were tried first and made slow boards stutter; do not
bring them back.

- **Two rules**, both tested in `tests/led-gfx.test.js`: a keyframe may touch `transform` and `opacity` only, and the resting style of every piece is the finished
  picture. So with reduced motion a moment is simply a still card.
- **Weight.** The six pictures are about 190 KB together and are the same for every moment. They and the sounds load only on a board, never on phones that follow a score.
- **Colours.** The main colour of a team's logo, darkened until white letters can be read on it. If two teams are too alike, the second turns nearly black in its own hue.
- **Upright phones** show the picture as a lying strip in the middle of the board.
- **Speed.** Chromium with software drawing and the processor slowed four times, 1280 x 720: a six ran at 23 pictures a second with the films and at 60 now, and the page is busy
  for about 120 ms of each second instead of all of it. Not measured on a real TV stick or LED processor.

## Match opening

Before the first ball the board plays one 13.6 s opening every 75 seconds, the same in every match, on every screen and every time: match day, the ball through the stumps, one side
with its crest and name, the other side, and both face to face. If the toss and the teams are known they follow it, always in that order. The beats are `HIT.open` in
`manifest.js`; `audio/opening.mp3` has the crowd rising on two of them, so move one and you must rebuild the other.

## On match day

1. Open the board on the machine that feeds the LED wall, press the full-screen button, then the speaker button once. Browsers play no sound before a press.
2. The sliders button (or the O key) opens the board controls: volumes, animations on or off, skip, clear the queue.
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

## Adding an event

Add a line to `manifest.js`, a function of the same name to `M` in `led-gfx.js`, an example to `SAMPLE` in `led-sim.js`, a still in `ledfx/stills/`, and emit it
from `led-events.js`. `tests/led-events.test.js` and `tests/led-gfx.test.js` fail until all of them are there.

## Licences

| What | Licence | Source |
|---|---|---|
| three.js 0.188, only to make the pictures in `ledfx/img/`, not part of the site | MIT, © three.js authors | https://github.com/mrdoob/three.js/blob/dev/LICENSE |
| Barlow Condensed 700, Cinzel 700 (`web/fonts/led-*.woff2`), used by the animations and some board designs | SIL Open Font License 1.1, licence files beside them | https://github.com/jpt/barlow, https://github.com/NDISCOVER/Cinzel |
| Pictures of ball, bat, stumps, trophy and coin | Made for this project in code (lettering on them: Archivo, SIL Open Font License 1.1) | `web/scripts/led-props/`, https://github.com/Omnibus-Type/Archivo |
| Crowd: `roar`, `cheer`, `applause`, `ooh`, `achieve`, `triumph`, `opening` | Mixed from stadium recordings of Mixkit, free sound effects licence. Only our mixes are here, not the recordings | `web/scripts/make-led-crowd.py`, https://mixkit.co/license/ |
| The other 11 sounds | Made for this project in code | `web/scripts/make-led-sounds.py` |

No broadcast footage or audio, music or remote files are used. No paid service or key is needed.
