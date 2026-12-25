# LED show: animations and sound of the scoreboard

The board (`#/v/led/<match>`) is an ordinary page. The show is a layer on top of it. It reads the same published score as every spectator, never writes, and
the scorer's own screen has neither animation nor sound.

| Part | File |
|---|---|
| What happened (events with fixed names) | `web/led-events.js` |
| What plays next (priority, waiting, cutting in, cancelling) | `web/led-queue.js` |
| The controller and the layer | `web/led-show.js`, `web/styles/led-show.css` |
| Event list: length, priority, sound cues, moment of the hit | `web/led3d/manifest.js` |
| Filmed moments: player, lettering | `web/led-film.js`, `web/styles/led-film.css`, films in `web/led3d/film/`, made with `web/scripts/led-film/` |
| Scenes, camera and light | `web/led3d/scenes.js`, `stage.js` |
| Reusable 3D assets | `web/led3d/ball.js` (tennis ball), `props.js` (bat, stumps, pad, hands, shoe, crest, trophy, rope, metal letters), `world.js` (surroundings, turf, particles), `ground/day.webp` (the ground in daylight), `kit.js` (materials, light) |
| Sound player and files | `web/led-sound.js`, `web/led3d/audio/`, made by `web/scripts/make-led-sounds.py` and, the crowd, `web/scripts/make-led-crowd.py` |
| Settings of this screen, operator panel | `web/led-settings.js`, `web/led-panel.js` |
| Gallery and test match | `web/led-lab.js` (`#/v/ledlab`), `web/led-sim.js` (`#/v/led/sim`) |
| Light version without 3D | `web/led-moments.js`, `led-art.js` |

## Board designs

Anyone watching can press **Design** at the top left of the board (or the D key) and pick a look: Midnight, Blackout, Gold plaque, Pavilion, Team colours, Daylight.
The choice is kept on that device (`phccl.led` in local storage, `led-settings.js`); it is never sent anywhere, so a viewer cannot change the board at the ground.
To set the ground's own board, open it on that machine and pick there once.

A look is one block of variables and its layout in `web/styles/led-designs.css` plus its name in `web/led-looks.js`. The match, the 3D pictures and the sound are the same in all of them.

## QR code

The code in the corner of the board opens this same board when scanned (`/b/<id>`, a short link with the score photo as its preview). `/m/<id>` still opens the match page. It carries no button, but a click or tap on it opens the share options: phone share sheet, WhatsApp, copy link, download.

## Logos

`web/led-logo.js` takes a plain background off a team's logo on the device, so it stands without a ring or a box, on the board and as a solid piece in 3D.
The stored picture is not changed. A logo whose edge has several colours is shown as a plain round picture; a team without a logo shows its initials.

## Films

The opening, fours, sixes, wickets, hat-trick, wide, no ball, free hit, fifty and hundred are short films cut from free clips of real tennis-ball cricket: a bowler
and two batters without pads or helmets, by day. Being films, they look the same on every machine.

- **Teams.** The players in the clips are not ours and their shirts keep their own colours. Crest, name and word of the two teams are page text over the film, on a strap in
  the main colour of the team's logo, or the colour the app already gives a team without one.
- **Wickets.** No free clip of a real tennis-ball wicket, catch or celebration was found, so every kind of wicket shows the bowler and differs by its word and sound. The
  league's own clips can take their place.
- **Format.** 1280 x 720 at 25 pictures a second, H.264 and VP9. The browser takes the one it can play. A board fetches the films once, one after
  another, the opening first; phones that follow a score never do. With the browser's data saver on, only the opening is fetched.
- **When a film cannot play.** Moments fall back to the 3D scene or the light drawing of the same name. The opening never does: its last frame (`face-end.webp`) stands
  still with both teams on it. Reduced motion shows that frame too.
- **Changing one.** `web/scripts/led-film/README.md`. Its length and the time of its word are in `FILMS` in `manifest.js`; a test compares them with the files.

## Match opening

Before the first ball the board plays one 17.6 s opening every 75 seconds, the same in every match, on every screen and every time: ball in the bowler's hand, shoes, bat, eyes, run-up,
delivery, the shot, then the batting side of the board with its crest and name, the other side, and both face to face. If the toss and the teams are known they follow it, always in
that order. The times sit on a beat of 0.6 s (`HIT.open` in `manifest.js`) that `audio/opening.mp3` keeps: move one and you must move the other.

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
chip drops the picture. The films do not depend on this setting. The 3D part (about 260 KB compressed), the sounds (1.3 MB) and the films (7.6 MB) load only on a board, never on phones that follow a score.

## Adding an event

Add a line to `manifest.js`, a scene function of the same name to `scenes.js`, an example to `SAMPLE` in `led-sim.js`, a still in `led3d/stills/`, and emit it
from `led-events.js`. `tests/led-events.test.js` fails until all of them are there.

## Licences

| What | Licence | Source |
|---|---|---|
| three.js 0.188 | MIT, © three.js authors | https://github.com/mrdoob/three.js/blob/dev/LICENSE |
| GSAP 3.15 | GSAP Standard "no charge" licence, © Webflow | https://gsap.com/standard-license |
| Barlow Condensed 700, Cinzel 700 (`web/fonts/led-*.woff2`), used by some board designs | SIL Open Font License 1.1, licence files beside them | https://github.com/jpt/barlow, https://github.com/NDISCOVER/Cinzel |
| Archivo, outlines of A to Z and 0 to 9 in `led3d/type.json` | SIL Open Font License 1.1, © The Archivo Project Authors | https://github.com/Omnibus-Type/Archivo |
| Models, textures, 3D scenes | Made for this project in code | `web/led3d/` |
| Films | Three clips under the Pexels licence (free, also commercially, may be changed, no credit needed): 37317943 Shulabh Singh Chauhan, 36188658 Athar Abbas, 32543231 Agha Bycric. The people in them may not be shown in a bad light or as if they endorsed us | https://www.pexels.com/license/ |
| Crowd: `roar`, `cheer`, `applause`, `ooh`, `achieve`, `triumph`, `opening` | Mixed from stadium recordings of Mixkit, free sound effects licence. Only our mixes are here, not the recordings | `web/scripts/make-led-crowd.py`, https://mixkit.co/license/ |
| Ground picture of the 3D scenes | Made for this project with Blender | history of `web/scripts/led-film/` |
| The other 19 sounds | Made for this project in code | `web/scripts/make-led-sounds.py` |

No broadcast footage or audio, music or remote files are used. No paid service or key is needed.
