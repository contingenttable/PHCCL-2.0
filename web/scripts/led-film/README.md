# The films of the LED board

Nothing here runs on the site. `cut.py` makes the films in `web/led3d/film/` from three free clips of real tennis-ball cricket. It needs ffmpeg.

| Clip on Pexels | By | Used for |
|---|---|---|
| [37317943](https://www.pexels.com/video/cricket-practice-in-outdoor-net-session-37317943/) | Shulabh Singh Chauhan | the bowler |
| [36188658](https://www.pexels.com/video/recreational-cricket-match-at-durham-park-36188658/) | Athar Abbas | the batter of the six and the free hit |
| [32543231](https://www.pexels.com/video/cricketer-practicing-batting-on-sunny-day-32543231/) | Agha Bycric | the batter of the four and the fifty |

Download them, name them `<number>.mp4`, and from `web/` run:

    python3 scripts/led-film/cut.py CLIPS led3d/film [face four six ...]

`C` in `cut.py` lists the shots: clip, start, length on screen, speed, and the part of the picture. To use the league's own match clips, put them beside the others
and name them there. Hold the phone sideways, 5 to 10 seconds a clip. After a change of length correct `FILMS` in `led3d/manifest.js`; a test compares them.

The daylight ground behind the 3D scenes (`led3d/ground/day.webp`) and the earlier, drawn films were made with Blender; their sources are in the history of this folder (pull request 22).
