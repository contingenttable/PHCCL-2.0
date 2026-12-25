# Broadcast Studio

Open **Broadcast** in the menu (on a phone: **More**, **Broadcast Studio**), or the Broadcast Studio tile on Home. A match page has a **Broadcast** button too. Scorers of the match and Admins can use it. Database update 018 must be in place.

## Graphics in OBS

1. In Broadcast Studio press **Copy link**.
2. In OBS add a **Browser** source, paste the link, and set 1920 × 1080. The background is transparent.
3. Choose a graphic, look at the preview, then press **Put on air**. Tick *Send every change straight to air* to skip the button.

There are eleven graphics: score panel, corner panel, score strip, batters, bowler, partnership, chase, match title, result, name strap and clear. Fours, sixes,
wickets, fifties and hundreds can show by themselves for a few seconds.

**Copy link fixed to this graphic** makes a source that never changes, for people who prefer to switch scenes in OBS.

**Delay** holds the score back so it changes just after the ball is seen on the video. Start with the delay of your stream and adjust by eye.

## Direct link to OBS (optional)

Without it the overlay asks the server for changes every few seconds. With it, changes reach OBS at once, even with no internet.

1. In OBS open *Tools, WebSocket Server Settings*, and turn the server on with a password.
2. In Broadcast Studio, on **the same computer**, enter the port and password and press **Connect**.

The password is used once to sign in to OBS and is not saved or sent to the server. Only `localhost` is accepted. The studio can add the overlay source and
send it updates; it cannot start or stop your stream.

## YouTube Live

Paste the **public** link of the video, the one viewers open. Never paste the stream key: the app does not need it and has no field for it. The match page
then shows the video.

To link balls to the video, read the time shown on the video at this moment, type it in, and press **Match video to balls**. Wickets, fours and sixes on the match
page then jump to that point. Do it again if the stream was restarted. This works for matches scored ball by ball while the video was running.
