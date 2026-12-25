# How the films of the LED board are made

Nothing here runs on the site. These scripts draw the films in `web/led3d/film/` and the daylight picture `web/led3d/ground/day.webp`. They are kept so that a shot can be changed later.

| Script | What it does |
|---|---|
| `convert.py`, `hum.py` | body, hair, clothes and shoes from the MakeHuman data, with MPFB |
| `kit.py`, `cast.py` | the league's own kit (white, tinted on the board), skin, cap, bat, ball, cloth |
| `rigk.py`, `acts.py` | recorded human movement put on the players: batting, bowling, running, standing |
| `ground.py` | sky, sun, turf, pitch, trees, pavilion, boards, crowd, stumps |
| `shots.py`, `evs.py` | the shots of the opening, and of each event |
| `film.py`, `post.py` | draws one shot: a colour picture and a mask for each side per frame, then lens and colour |
| `edit.py` | cuts the shots into films and packs picture and masks |
| `ground_strip.py`, `ground_sky.py`, `ground_map.py` | the ground all round, for the 3D scenes |

They need Python 3.11 with `bpy` 4.5, numpy, scipy, Pillow and OpenEXR, plus ffmpeg, and expect one working folder, `/tmp/b3d`, with: Ubuntu's `makehuman-data` package unpacked in `deb/`,
MPFB in `site/`, and the CMU recordings 09, 16, 124 as BVH files in `bvh/`. One frame takes about 12 seconds on a processor core or two; all of them about an hour and a half on four cores.

    python film.py swing 8 960 a:0/1        # one shot, 8 samples, 960 wide, every frame
    python edit.py /tmp/b3d/fr ../../led3d/film six bowled

After a change of length, correct `FILMS` in `led3d/manifest.js`.
