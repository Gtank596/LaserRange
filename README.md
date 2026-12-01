# LaserRange

A private, installable web app that watches a printed target through the phone camera, detects the flash from a
laser dry-fire training cartridge, scores hits, and saves sessions on the device. A gift project; no backend, no
accounts, no uploads.

**Status (Nov 27, 2026): milestones 1 to 5 of 7 built, 6 under way.** The dashboard shows clearly labeled
sample data. The camera check is real and measures frame timing. Flash detection works on simulated flashes and
stays quiet on a still real camera. With an LED test light, the app on the phone counted 30 of 30 flashes of
100 ms, and in a sweep of shorter ones every flash from 50 ms down to 5 ms and 19 of 20 at 2 ms, with no false
hits (one run each; see "First real flashes" and "Short flashes"). An LED is not the laser. The laser cartridge
has now been tried once (Nov 28), set off by pressing it with a finger and not in a firearm: the app counted 52 flashes and placed them on the target, but how many
flashes were fired was not recorded (see "The first run with the laser cartridge"). In a second, counted run
the same day, also by finger, 8 flashes were fired and 8 counted, each placed where Gabriel saw it land (see
"The first counted cartridge run"). Target calibration and ring scoring
work on the test pattern. On the printed sheet, the app found the square and lined itself up at the first try
(one sheet, one setup, Nov 28); a session now does this by itself every time it starts. Live sessions, on-device saving and
History are built. Two sessions have been run on the phone against the LED sweep, the second one with no
connection: 123 of 123 flashes counted each time, saved, and read back from History. A third session tried
pause on the phone: the nine flashes sent during the pause and the warm-up after it were left out, as intended.
History's trend charts and the first-run welcome with its safety reminder are built and checked in a desktop
browser only. The first scored session on the printed target was run on Nov 28 with the LED: the target was
found, 19 flashes were counted and placed on the rings, and two flashes in the middle of a set were not counted
(see "The first scored session on paper").

## What works today

| Area | State |
|---|---|
| Dashboard (stats, target overlay, navigation) | Built. Shows the most recent saved session; until one exists, sample data that is labeled as such |
| Camera check: start/stop, permission and HTTPS errors, frame timing, processing cost, brightness, report export | Built; run on an iPhone (see "Measured so far") |
| Test pattern source (no camera needed) | Built; software-only |
| Flash detection: red-spot finder, one hit per flash placed where the dot first appeared, rejection of lighting changes, movement and lingering red objects | Built; 38 deterministic unit tests on synthetic frames |
| Detection lab: runs detection on the test pattern and scores it against the flashes it drew; can also watch the rear camera | Built; run on an iPhone on the test pattern, on a still camera scene and on the LED test light (see "Measured so far"). **LED flashes: 30 of 30 at 100 ms; 20 of 20 at each of 50, 30, 20, 10 and 5 ms; 19 of 20 at 2 ms; no false hits. One run each. A laser is untested** |
| LED test light (Arduino): 30 flashes of 100 ms, one per second; a sweep of shorter flashes | Built by hand; sketches in `hardware/`. Both have been run against the phone |
| Printable target: 180 mm square with a 5 mm black border (added Nov 28 so the app can find it; earlier prints have only a thin line and must be reprinted), 10 rings, an unlabelled 50 mm check bar inside the square; the measured length of the bar can be entered so millimetre figures are right at any print size | Built. The first print (Nov 27, the earlier 190 x 210 mm sheet) came out at 95%: the bar measured 47.5 mm. The sheet was then cut down to 183 x 183 mm, and the second print's bar measured 1 15/16 in (49.2 mm, 98.4%) on a ruler marked in sixteenths. On that ruler 50 mm falls halfway between the 1 15/16 and 2 inch marks, so this is between about 97% and 100%. Since then (Nov 29) Gabriel has measured the bar on every sheet he has printed on plain Letter paper, the first of the current sheets included, measured again: 1 7/8 in each time (47.6 mm, 95.2%). The app now takes the bar as that unless another length is chosen on the print screen, under "Print size". **One printer and one kind of paper: an assumption for any other. The 1 15/16 in reading above was superseded by his re-measurement, not explained** |
| Calibration: the app finds the printed square by its black border and places four markers on its corners; the markers can also be dragged, with a magnifier and keyboard nudging; rings are drawn over the picture to confirm the fit; saved on the device | Built. Finding the square: 18 unit tests on drawn pictures of the sheet (angled, noisy, unevenly lit, on light and dark walls, and things that must not be mistaken for it), corners within 1.5 pixels; on the app's test pattern it places the markers exactly. On the iPhone with the printed sheet it was reported to calibrate correctly at the first try (Nov 28; one sheet, one setup, distance and lighting not recorded). **Placing corners by hand has not been tried on a phone** |
| Perspective correction and ring scoring | Built; 19 unit tests with known points seen at an angle. In the lab on the calibrated test pattern, 8 of 8 hits got the expected ring, positions within 0.05% of the ring radius |
| Detection limited to the calibrated target area | Built and unit tested |
| Live session: finds the printed target when it starts and lines itself up (no separate calibration step), counts each flash once, places it on the target and scores it, asks the phone to keep its screen awake. If the target is not found within 5 seconds: try again, count without scores, or use corners placed by hand | Built; run on the test pattern in a desktop browser, with and without a calibration, and twice on the iPhone without a calibration (see "A session on the phone" and "A session with no connection"). **A scored session on a printed target has not been run** |
| Pause and resume: counting and the session clock stop, the camera stays open, and resuming starts with the 2-second warm-up again | Built; 6 unit tests on the clock. In a desktop browser on the test pattern the clock stood still while paused, nothing was counted, and hits were counted again after resuming. Run once on the iPhone (see "A paused session on the phone") |
| Saved sessions (IndexedDB on the device) and History: list, one session in full, a tally of what was seen but not counted and why, copy as JSON, delete | Built; 15 unit tests against a stand-in database, and saved, reloaded and deleted in a desktop browser. On the iPhone two sessions were saved and exported from History. **Whether they survive closing the app or restarting the phone is not recorded** |
| History: one Progress chart for a chosen game on a chosen target (by the measure that game is judged on, and group size where that means something), the bests, and the sessions by day with each one's target, game and result | Rebuilt Nov 30 from three stacked charts (accuracy, group size, hits per session) and a plain list. Unit tests on which sessions go on which chart, the bests, and the words on each row. Checked in a desktop browser with made-up records, since removed. **Not seen on the iPhone** |
| Offline use: a service worker keeps a copy of each build on the device; opening the app asks the network first and falls back to the saved copy; the home screen shows whether a copy is saved | Built; 5 unit tests on how the file list is made. In a desktop browser with the server switched off, the built app reloaded, ran and saved a test-pattern session, and showed History. On the iPhone it was reported working, and a camera session was run and saved with no connection (see "A session with no connection") |
| First-run welcome: what the app does and the safety reminder. Shown in place of every screen until acknowledged on the device, and readable again from the dashboard | Built; 6 unit tests on remembering the acknowledgement. Checked in a desktop browser. **Not seen on the iPhone** |
| Gift card: 4 × 6 in, to print, with a QR code that opens the app (under Dev settings) | Built; checked in a desktop browser only. **Not yet printed, and the code not yet scanned with a phone** |
| Dev settings: the camera check, the detection lab, the gift card, and the detection settings a session runs with (source, sensitivity, dot size limit, target), kept off the dashboard and off the session screen | Built; checked in a desktop browser |
| Quick start: a play button at the top of the Game card on the session screen, which starts the session as it is set | Built; checked in a desktop browser |
| Targets: Rings (the first one), and three on a tall sheet scored by zones: Deer (heart 10, lungs 8, elsewhere 3, antlers included), Rescue (a threat holding someone who must not be hit: a marked spot on the threat 10, the rest of the threat's head 8, arm and body 5, the friend −10) and Five dots (middle of a dot 10, rest of a dot 6). Added Nov 29: Silhouette (a figure with rings on the chest: 11 on the X, then 10 down to 7, and 5 on the rest of the figure), Darts (a dartboard scored as darts is) and Octagon (three eight-sided boxes, one inside the next: 5, 3, 1; first called Practical, with letters on its zones). Then Carnival (a stall with ducks, bottles, cans and a star: 6, 8, 4 and 10). Chosen at the top of the session screen and on the print screen | Built; each run as a simulated session on the test pattern in a desktop browser (Silhouette and Octagon drawn and unit-tested only; Darts and Carnival also run as sessions). **Silhouette, Darts, Octagon and Carnival have not been printed.** **Deer has been printed and run once on the iPhone with the cartridge pressed by finger (Nov 29): the tall frame was found and 20 flashes were counted and placed (see "The deer on paper"). Rescue and Five dots have not been printed.** The print-scale note (95.2%) was confirmed as right for the ring sheet on Nov 28 |
| Called shot, a game for Rings, Rescue and Five dots: the app calls one spot at a time at random (a ring, a marked spot on the threat, a dot), shows it and says it out loud; hitting it scores 10 and brings the next call | Built; run as simulated sessions on all three targets in a desktop browser, where the calls were also passed to the browser's speech. **On the iPhone Gabriel reported hearing every call (Nov 29); no session export from that run** |
| Several sheets on the wall at once: each sheet carries black squares in two of its inner corners, the app finds every frame in the picture, reads the squares, and uses the sheet of the target chosen in the app; the others are ignored. Any arrangement | Built; run on a test pattern of four sheets side by side in a desktop browser, and on synthetic pictures in the unit tests. On paper: one session on the iPhone with two sheets in the picture, where the chosen sheet (Darts) was picked out and 56 hits were counted (see "Two sheets on the wall, on paper"). **More than two sheets has not been tried on paper** |
| Games: a session is played as Bullseye (ordinary ring scoring) or Ring hunt (pick a ring; 10 on it, 5 next to it, 3 elsewhere) | Built; checked on the test pattern in a desktop browser, and Ring hunt run once on the iPhone with the cartridge pressed by finger: 8 of 8 flashes counted, and every hit on the ring Gabriel saw it land on (see "The first counted cartridge run") |
| Two games that have an end, each on one target: 301 on Darts (count down from 301 to exactly 0, with busts) and Clear the stall on Carnival (knock each of the 16 things down once). Each hit and what is left is said out loud, and the session ends by itself when the game is finished | Built; each played through to its end as a simulated session in a desktop browser, with flashes aimed by a temporary test hook that is not in the app. **Not run on the phone or with a real light** |
| Ring hunt and Called shot on Silhouette, where the X is ring 11 | Built; each run as a simulated session in a desktop browser. **Not run on the phone** |
| Two players in one session: each plays their own game on the same sheet, in turns of 3, 5 or 10 hits or the whole go; the app keeps both scores, says whose turn it is, and names the winner | Built; a Bullseye match played out and a 301 match begun, as simulated sessions in a desktop browser. **Not run on the phone** |
| Personal bests: the best done in each game on each target, shown under the game and announced when a session beats it | Built; checked in a desktop browser against saved sessions. **No real session has set one through the app yet** |
| A dot on bright paper: where the background is too bright for redness to rise by the usual amount, a pixel counts for 60% of the room it has left. Flashes that got half way to counting are noted as "too faint to count", shown for a moment and saved with the session, with the pixel the camera gave | Built after a run in which hits on the lighter parts of the Carnival sheet were weak or missing. Run again on the iPhone in the same place afterwards: all 16 things on the sheet were hit, the white star included, and every hit but one read at full strength (see "The same sheet after the change"). **One room, one light, one distance** |
| In-app tutorial, "How it works": six short steps with pictures, one to a screen, with a target to tap on the Shoot step. Shown once after the welcome, and opened from the dashboard after that | Built Nov 30; 14 unit tests on remembering it was shown and on what it says. Checked in a desktop browser at phone size. **Not seen on the iPhone** |

## Setup (Windows 11)

Requires Node.js 18 or newer (developed on 18.18). Node 18 is past end-of-life, so upgrading to the current LTS is
worthwhile when convenient; newer Vite versions need Node 20+.

```powershell
npm install
npm run dev        # http://localhost:5173 on this PC
npm test           # unit tests
npm run build      # production build into dist/
```

## Live site

**https://gtank596.github.io/LaserRange/**

Every push to `main` runs the tests, builds, and publishes here through GitHub Actions
(`.github/workflows/deploy.yml`). This is the simplest way to test on the iPhone: open the address in Safari, go to
**Dev settings**, then **Camera check**, press **Start camera**, hold still for ~10 seconds, then **Copy report**.

## Testing on the iPhone from the local dev server (optional)

Browsers only allow camera access on `https://` pages (or `localhost`), so the phone cannot use the plain
`http://` dev address. Use this route to try changes on the phone before pushing them.

1. PC and iPhone on the same Wi-Fi.
2. Run `npm run dev:https`. Vite prints one or more `Network: https://<address>:5173/` lines.
3. The first time, Windows may ask whether to allow Node.js through the firewall. It needs access on **private**
   networks for the phone to connect.
4. On the iPhone, open the `https://` Network address in Safari. The certificate is self-signed, so Safari warns
   that the connection is not private: choose **Show Details**, then **visit this website**.
5. Open **Dev settings**, then **Camera check**, press **Start camera**, allow the camera, hold still for ~10 seconds, then
   **Copy report** and save the text.

Not yet verified on a real iPhone: that Safari grants the camera after the certificate warning is accepted. If it
refuses, use the live site above, which has a properly trusted certificate (the offline service worker will need
that too).

### What to record from the first iPhone run

Run the camera check in **both** a Safari tab and the installed home-screen app, at each requested rate
(30 / 60 / 120), and keep the reports. The questions that decide the detection design:

- What frame rate is actually *observed* at each requested rate?
- Does the browser report `capabilities` (frame rate range, exposure, focus, torch, zoom)? Which ones?
- Are there long frame intervals or missed frames while the phone sits still?
- Does anything differ between the Safari tab and the installed app?

## Measured so far

Two short runs on Nov 23, 2026, both on the iPhone in the installed home-screen app, rear camera, 120 fps
requested. Two runs is thin evidence: treat these as first readings, not settled facts.

| | Run 1 | Run 2 |
|---|---|---|
| Conditions | Default Safari settings; 160 px analysis; report rebuilt every refresh; screen was scrolled during the run | After changing a Safari frame-rate setting and restarting the phone; 640 px analysis; build `b596ed9` |
| Frames measured | 236 (~4.5 s) | 511 (~8.5 s) |
| Camera's maximum frame rate | 60 | 60 |
| Observed rate | 52 fps | 59.99 fps |
| Frames missed | 34 of ~270 (13%) | **0** |
| Late frames (interval > 1.5x median) | 33 | 0 |
| Analysis cost per frame | 7.2 ms at 160 px | 7.0 ms at 640 px (copy in 1.5, read back 4.6, maths 1.0) |

What both runs agree on:

- **60 fps is the camera's ceiling in Safari.** `capabilities.frameRate.max` is 60 in both; a 120 request is
  delivered as 60. The Safari settings change did not move this.
- **No exposure control is exposed.** Capabilities list focus distance, torch, white balance mode and zoom, but no
  exposure mode, exposure time or ISO.
- **Media-clock timestamps are not usable.** Media time did not advance, so timing relies on callback timestamps,
  which Safari rounds to whole milliseconds.
- **Worker-based frame access exists.** `MediaStreamTrackProcessor` is available inside a worker (not on the main
  thread), with `VideoFrame`. Not used yet.

**Follow-up (reported verbally, no report saved):** with the Safari setting switched back to its default, a third
run was still a steady 60 fps with no missed frames. So the setting was not the cause, and a phone with default
Safari settings should behave the same. The missed frames in run 1 most likely came from scrolling during the run
or from rebuilding the report on every refresh (both were removed at once, so which one is not known).

Still unmeasured: whether a short flash is actually captured at 60 fps with automatic exposure. That needs the
LED fixture.

### Detection lab on the iPhone (test pattern only)

Five runs on Nov 23, 2026, build `b69ef11`, installed app, Normal sensitivity unless noted. Simulated flashes
drawn by the app itself, so this checks the software path at the phone's real frame rate (about 60 fps), not a
camera. Each run is only 14 to 23 flashes.

| Test flash | Found | Missed | False hits |
|---|---|---|---|
| 100 ms, full strength | 15 of 15 | 0 | 0 |
| 33 ms, full strength | 14 of 14 | 0 | 0 |
| 1 screen frame, full strength | 11 of 15 | 4 | 0 |
| 1 screen frame, full strength, High sensitivity | 10 of 14 | 4 | 0 |
| 1 screen frame, 15% strength | 0 of 23 | 23 (expected: below the threshold) | 0 |

- Detection plus frame copy cost **3.5 ms per frame** at 320 px wide, about a fifth of the 16.7 ms budget.
- Position error was 0.1% of the frame.
- Flashes spanning two or more frames were always found. A flash living in a single screen frame was missed about
  a quarter of the time, and raising sensitivity did not help. The likely reason is that the frame never reached
  the detector (the test pattern's own video capture can skip a frame), but those runs did not record frame
  delivery, so that is not confirmed. Lab reports from version 2 on include delivery figures.
- The point to carry forward: **a flash that fits inside one frame is the fragile case.** How long the real
  cartridge's flash lasts is the number that matters most, and it is still unknown.

**Cause of the single-frame misses, confirmed** (build `1c6d686`, 40 flashes): the test pattern was being drawn at
120 fps (the screen's refresh rate) while video reached the detector at 58 fps with no missed frames. A flash
drawn for one 8 ms screen frame is gone before the next video frame about half the time: 26 of 40 never reached
the detector, and all 14 that did were found at full strength. The shortest test flash is now one video frame.

### First runs on the real rear camera

Nov 23, 2026, build `1c6d686`, installed app, phone propped, pointed at a plain still scene. Daylight with the
shades closed (medium brightness). Detection at 320 x 569 pixels.

| Run | Sensitivity | Length | Hits | Rejected | Notes |
|---|---|---|---|---|---|
| Still scene | Normal | 2610 frames (~44 s) | 0 | 0 | |
| Still scene | High | 3164 frames (~53 s) | 0 | 0 | 2 frames not delivered |
| Hand waved twice, room light switched off and on | Normal | 2126 frames (~35 s) | **3 false** | 7 | |

- Frames arrived at 59.85 fps; detection plus frame copy cost 5.7 to 5.9 ms per frame.
- On a still scene there were no false hits even at High sensitivity, over about 97 seconds in total. One scene,
  one lighting condition.
- The three false hits during the disturbance run were all barely over the threshold (peak 60.5 to 62.7 against a
  threshold of 60), one frame long, 2 to 9 pixels. Which disturbance caused them was not recorded; skin tones
  moving through view are the likely source.
- In response the detector now skips frames where anything other than the spot itself changed, and discards a hit
  if the scene was disturbed while it was forming.
- **Retest with that change** (build `cd9f33e`, same scene, same disturbance, 2802 frames, ~47 s): **0 hits**.
  22 frames were flagged as movement and skipped. Between-frame change was 0% of the picture at the median and
  reached 43% at its peak (the light switch). One run, so this shows the fix works here, not how often it would
  fail.
- No real red flash had been shown to the camera at this point.

### First real flashes: the LED test light

Nov 25, 2026, build `67f1933`, installed app, evening indoor light. The test light is a red LED on a breadboard
driven by `hardware/FlashTest`: after a 15 second wait it sends 30 flashes, each 100 ms long, one per second, then
stops. Lab settings: Source Rear camera, Sensitivity Normal, no calibration. An LED is not a laser; these runs say
nothing about the cartridge.

| Run | Setup | Length | Hits | Rejected | Notes |
|---|---|---|---|---|---|
| 1 | Phone held by hand, LED on a white surface | 2441 frames (~41 s) | 29 | 51 | Not interpretable: the phone was moving |
| 2 | Phone propped, breadboard on grey carpet in front of a white wall | 2543 frames (~42 s) | 1 | 20 | The one hit came from bumping the phone before the flashes began. **None of the 30 flashes was counted** |

What run 2 showed, from the report and a screen recording of the same run:

- **The camera delivered every flash.** All 30 are in the screen recording, each visible for 4 to 6 recorded
  frames, one second apart. Frames reached the detector at 59.85 fps with none missed.
- **The detector saw them and threw them away.** 188 frames were flagged "movement", about six per flash. The lit
  LED did not look like a dot: it lit the white breadboard under it and the wall behind it, a red area of about 2%
  of the picture. The limit for a dot is 1%, and at the time anything larger was filed under movement.
- **Replaying the recording through the detector on a PC** (16 seconds, 10 flashes, cropped and shrunk to 320
  pixels wide) reproduced this: 0 hits with the 1% limit, **10 of 10 hits with a 5% limit**, each 83 to 100 ms
  long, 1000 ms apart, at the same place. A screen recording is a re-compressed copy of the preview, so this is
  strong evidence, not the measurement itself; the phone run with the new build is still to do.
- In the same replay a flash's own glow used up most of the allowance for "movement elsewhere" (up to 0.29% of the
  picture against a limit of 0.3%).

Changes made in response:

- A lit area too big to be a dot is now reported as that ("large"), on screen and in the report, instead of as
  movement. If it stays for more than 400 ms the background absorbs it, so it cannot block detection for good.
- The movement check now allows for a flash's own glow: near a spot, change in one direction only (brighter when it
  comes on, darker when it goes off) is part of the flash. Change in both directions near the spot, or any change
  away from it, still counts as movement. In the replay the unexplained change fell from 0.29% to 0.12%.
- The lab has a "Dot size limit" setting (Normal 1%, Large 5%) so a bare LED can be used for timing tests.
- Lab reports (version 5) now carry a time for every hit, the details of every rejection, and every stretch of
  ignored video with its cause and size.

**Run 3, with those changes** (build `09c8b02`, phone propped, bare LED, Sensitivity Normal, Dot size limit Large,
2182 frames, ~36 s):

| Flashes sent | Hits | Missed | False hits | Frames missed by the camera |
|---|---|---|---|---|
| 30 | **30** | 0 | 0 | 0 of 2182 |

- Every hit was 6 or 7 frames long (82 to 109 ms measured, against 100 ms sent) and the hits were 982 to 1009 ms
  apart, which is 1000 ms to within one frame.
- All 30 were placed within 0.3% of the picture's width and height of each other.
- The lit area was 683 to 753 pixels, about 0.4% of the view. That is under the normal 1% limit, unlike run 2
  (about 2%): the same LED can look five times bigger or smaller depending on distance and what it shines on. This
  run did not test the Normal limit.
- In the first 1.5 seconds, before any flash, two short stretches were flagged as movement and two red spots near
  the LED were rejected for staying lit over 400 ms. Nothing was counted as a hit. The cause was not recorded; the
  camera settling its exposure after starting is one possibility.
- One run, one LED, one lighting condition, 100 ms flashes. It shows the whole chain works on a real red flash of
  that length. It says nothing yet about short flashes.

### Short flashes: the LED sweep

Nov 27, 2026, build `14e2ee1`, installed app, phone propped, bare LED. Lab settings: Source Rear camera,
Sensitivity Normal, Dot size limit Large, no calibration. `hardware/FlashSweep` sends a 3-flash marker (100 ms)
and then 20 flashes each of 50, 30, 20, 10, 5 and 2 ms, 1037 ms apart so they do not stay in step with the camera's
frames. 123 flashes over 143 seconds; the run was 9422 frames (~157 s). The report gives a time for every hit, and
each hit was matched to the sketch's schedule by that time.

| Flash length | Sent | Hits | Frames per hit | Lit area (pixels of 182,080) |
|---|---|---|---|---|
| 100 ms (marker) | 3 | **3** | 6 | 4395 to 4685 |
| 50 ms | 20 | **20** | 3 or 4 | 4362 to 4766 |
| 30 ms | 20 | **20** | 2 or 3 | 2501 to 4566 |
| 20 ms | 20 | **20** | 2 | 2144 to 5201 |
| 10 ms | 20 | **20** | 1 or 2 | 636 to 2447 |
| 5 ms | 20 | **20** | 1 or 2 | 277 to 1154 |
| 2 ms | 20 | **19** | 1 | 147 to 329 |
| All | 123 | **122** | | |

- **No false hits.** Every one of the 122 hits falls on a scheduled flash; nothing was counted in the pauses
  between sets or in the 12 seconds after the last flash. The camera missed no frames (59.87 fps).
- **One 2 ms flash was missed**, the fifth of that set. Nine flashes later another 2 ms flash was only just
  caught (147 pixels, half the usual area, and about three quarters of the usual brightness). See the next point
  for why nine.
- **The flashes did step through the camera's frame cycle, but more slowly than designed.** The phone delivers a
  frame every 16.70 ms, not 16.67, so each flash moved roughly 1.5 to 2 ms along the cycle instead of 3.7 ms. In
  the 10, 5 and 2 ms sets the lit area rises and falls in a pattern that repeats about every 9 flashes, so each
  set of 20 covered the whole cycle about twice. The miss and the near-miss are one repeat apart, so there is a
  point in the cycle, a few milliseconds wide, where a 2 ms flash from this LED is weak or lost. Whether that is
  a gap between exposures or the flash being split across two frames was not determined.
- **A shorter flash looks smaller and dimmer, not just briefer.** The camera adds up light over each frame, so a
  2 ms flash lit about 300 pixels where a 50 ms flash lit about 4500. Detection of a short flash therefore
  depends on how bright the light is, which is exactly what differs between this LED and a laser.
- **The reported position moved with flash length.** Long flashes were placed at about (0.49, 0.54), the centre
  of the LED plus everything it lit up; 2 ms flashes at (0.50, 0.51), the LED itself. That is 3.5% of the
  picture's height. A position is the weighted centre of everything that lit up, so glow pulls it. Whether a
  laser dot on paper has enough glow for this to matter is unknown.
- The marker flashes lit about 2.5% of the view here against 0.4% in run 3, with the same LED. The Normal 1% limit
  would have thrown the longer flashes away.
- **The start-of-run artefact came back.** In the first 0.8 seconds, before any flash, 7 frames were flagged as
  movement and a red spot at the LED's position was rejected for staying lit over 400 ms. Nothing was counted.
  Same pattern as run 3, so it is not chance. The unlit LED has a red body; the camera settling after it starts
  is the likely cause, not confirmed. A shorter-lived version of this could be counted as a hit, so the detector
  should not count anything while the camera settles.
- **Change made in response (same day):** nothing is counted in the first 2 seconds of a run, and the background
  follows the picture closely during that time, so whatever is in view when the warm-up ends is the starting
  point. Two seconds, not one, because in run 3 the artefact lasted until 1.85 s. Checked on synthetic frames and
  on the test pattern in a desktop browser; **not yet run on the phone's camera**, so whether it removes the
  artefact there is unconfirmed. Lab reports are now version 6 and carry the warm-up length.
- One run, one LED, one distance, one lighting condition.

### A session on the phone

Nov 27, 2026, build `947e163`, installed app. The new session screen, not the lab: Source Rear camera, Sensitivity
Normal, Dot size limit Large, no calibration, bare LED, `hardware/FlashSweep` again. The session ran 167 seconds
and was exported from History as JSON.

| Flash length | Sent | Hits |
|---|---|---|
| 100 ms (marker) | 3 | **3** |
| 50, 30, 20, 10 and 5 ms | 20 each | **20 each** |
| 2 ms | 20 | **20** |
| All | 123 | **123** |

- Every hit falls on a scheduled flash, and the first hit is the first marker flash, 14.5 s in. Nothing was
  counted during the 2-second warm-up or anywhere else.
- This does not show the warm-up removed the start-of-run red spot: a session export lists hits only, and that
  spot was never counted as a hit before either. It shows the warm-up did no harm.
- The 2 ms set was 20 of 20 this time against 19 of 20 in the lab run. Two runs are too few to call 2 ms
  reliable or unreliable.
- The reported position again moved with flash length: about 3% of the picture's height between the longest and
  shortest flashes.
- The phone stayed awake for the whole 167 seconds. Whether that was the app's request or the phone's own
  Auto-Lock setting was not recorded.
- Saving and History work on the iPhone for this one session. Closing and reopening the app was not recorded.

### A session with no connection

Nov 27, 2026, build `275b675`, the first build that keeps a copy of itself on the phone. The test asked for:
open the app online once, close it, turn on Airplane Mode with Wi-Fi off, open it again from the home screen,
and run a session with Source Rear camera, Sensitivity Normal, Dot size limit Large, no calibration, against
`hardware/FlashSweep`. Gabriel reported that offline worked and sent the session exported from History.

| Flash length | Sent | Hits |
|---|---|---|
| 100 ms (marker) | 3 | **3** |
| 50, 30, 20, 10 and 5 ms | 20 each | **20 each** |
| 2 ms | 20 | **20** |
| All | 123 | **123** |

- The camera opened and the session was saved with no connection: the export exists, with `source` set to the
  rear camera and build `275b675`.
- Every hit falls on a scheduled flash. The first marker flash came 3.0 s into the session, one second after the
  warm-up ended, and was counted.
- The 2 ms set has now been 19, 20 and 20 of 20 in three runs: 59 of 60.
- The reported position moved more than before: the three 100 ms markers sit about 5.5% of the picture's height
  away from the 50 ms flashes, and the shortest flashes fall in between. This is a bare LED with a glow around
  it, so it says little about a small dot on paper, but it is a reminder that position has only been checked on
  the test pattern.
- Not reported back: which of the steps were done exactly as asked, what the home screen's offline label and the
  session's screen-awake line said, and whether the earlier session was still in History.

### A paused session on the phone

Nov 27, 2026, build `cc4e036`. Session screen, Source Rear camera, Sensitivity Normal, Dot size limit Large, no
calibration, `hardware/FlashSweep`. The session was paused once, part of the way through the 50 ms set, for
7.5 seconds, and exported from History.

| Flash length | Sent | Hits | Not counted |
|---|---|---|---|
| 100 ms (marker) | 3 | **3** | |
| 50 ms | 20 | **11** | 9, sent during the pause or the 2-second warm-up after it |
| 30, 20, 10 and 5 ms | 20 each | **20 each** | |
| 2 ms | 20 | **19** | 1 missed |
| All | 123 | **113** | |

- Pause did what it should. Flashes 1 to 4 of the 50 ms set were counted, the next nine were not, and counting
  picked up again with flash 14. The gap between the last hit before and the first hit after is 10.4 s, the
  right size for a 7.5 s pause plus the 2 s warm-up.
- The clock is right: length 153.0 s plus 7.5 s paused is 160.4 s, the same as the time between the saved start
  and end. After the pause the hits still land on their scheduled flashes, to within about one video frame,
  once the pause is taken out (checked at the start and end of each set, not hit by hit).
- The camera stayed open through the pause and carried on afterwards.
- One 2 ms flash was missed (the 13th), and the 4th, nine flashes earlier, was the only weak one of the run.
  The first lab sweep showed the same thing: its miss and its weak flash were also nine flashes apart. The
  flashes step through the camera's frame cycle and come back to the same place about every nine flashes, so
  there looks to be a short part of each frame cycle where a 2 ms flash is mostly not seen. Over four runs the
  2 ms set is 78 of 80.
- This matters for the laser: if the cartridge's pulse is only a few milliseconds, an occasional miss of this
  kind should be expected at 60 frames a second. The pulse length is still not known.

### A found target and the LED

Nov 28, 2026, build `92b5317`, the first session on the phone with a target found. Reported: every time the LED
flashed, the session showed "The picture changed: settling". The hit count was not reported.

- Cause: with a target in use, the limits on how much of the picture may change at once (3%, or 10% on Large)
  and on how big a lit spot may be (1%, or 5%) were being measured against the target's area, not the whole
  picture. A target is a small part of the picture, so a flash that was well inside the limits in every earlier
  run went far over them, and the detector took each flash for a change of lighting.
- This was a mistake in the design, flagged as an untried guess when it was written, not something the tests
  could have caught: the only masked tests watched half the picture.
- Fix: the limits are a share of the whole picture, with or without a target, so a flash is judged the same way
  in both cases. Two tests now cover a target that is 8% of the picture: a flash that is 0.6% of the picture and
  7% of the target is counted; one that is 1.6% of the picture is still refused as too large.
- Re-run on the phone the same day: fixed (next section).

### The first scored session on paper

Nov 28, 2026, build `7fd819c`, iPhone, the printed sheet with the black border. Source Rear camera, Sensitivity
Normal, Dot size limit Large, Target found automatically. The LED sweep was already running when the session
started, and the session lasted 30 seconds. Exported from History.

- **It works end to end.** The target was found, 19 flashes were counted, each was placed on the target and
  given a ring score, and the session was saved with its hit map. Gabriel reported the shown position as "almost
  right" for where the LED was.
- 18 of the 19 hits are on ring 9, within about 15 mm of each other on the paper. Over the session they drift
  about 15 mm in one direction, and the last hit is far away, outside the rings: the LED was probably being
  moved by hand at the end. With a bare LED the reported position is the middle of its glow on the paper, not
  the LED itself.
- **Two flashes inside a set were not counted**, the 5th and the 14th of what looks like the 20 ms set (hits
  seen in 2 to 3 frames, 1.03 s apart). They are nine flashes apart, the same spacing as the misses in the 2 ms
  sets, so they fall at the same point in the camera's frame cycle. The 20 ms set was 80 of 80 in the four
  earlier runs, with no target and the phone further from the LED. Why these two were refused is not known: a
  session export lists hits only. The likeliest reason is that at that point in the cycle the whole flash lands
  in one frame, the glow on the white paper is at its biggest, and it goes over the "too big" limit; this is a
  guess. Two more flashes after the last hit were also not counted, while the LED was apparently being moved.
- To stop guessing, a session now keeps a tally of the times it saw something and did not count it, by reason
  (too big, movement, the picture changed, stayed lit too long, too soon after a hit). It is shown under Details
  and saved with the session. Built after this run, so this run has no tally.
- The session was saved with a print scale of 95.2%, which means a bar measurement of 47.6 mm (or a square side
  of 171.4 mm) is stored on the phone. Whether that was measured on the sheet in use was not recorded.
- Group size came out as 87 mm because of the one far hit. Accuracy 85% (162 of 190).
- A laser dot is small and has no glow of this kind, so it may not have this trouble. That is a hope, not a
  measurement: nothing has been tried with the cartridge.

### The first run with the laser cartridge

Nov 28, 2026, build `7fd819c` (the build before the "seen but not counted" tally), iPhone, the printed sheet.
Source Rear camera, Sensitivity Normal, Dot size limit Normal, Target found automatically. A Mantis Pink Rhino
9mm cartridge, tried by Gabriel, who set it off by pressing it with a finger: **it was not in a firearm.**
49 seconds. Exported from History. How far away it was was not recorded, and **the flashes were not counted**,
so this run says what the app counted and nothing about what it missed.

- **52 flashes were counted and placed on the target.** 49 landed on the rings, from the 10 out to ring 1, and
  3 outside. The positions wander all over the target, as they would if the dot was being moved about rather
  than aimed. Signal was "strong" for 50 of the 52 and "fair" for two.
- **The laser dot fits the Normal dot size limit** (1% of the picture), which the bare LED never did. Whether
  any frame was refused as too big in between is not known: this build kept no tally.
- **The flashes are long.** Each hit records the number of video frames the light was seen in: 4 to 24, half
  of them 12 or more, 43 of the 52 between 9 and 16. At 60 frames a second that is roughly 70 to 400 ms lit,
  typically about 200 ms. This is what the camera saw in one run, not the cartridge's specification. The first
  four flashes, about 1.1 s apart, were lit for 22 to 24 frames; the later ones, as little as 0.27 s apart,
  mostly 9 to 15. The likeliest reason is that the light stays on for as long as the finger presses, so slow
  presses gave long flashes and quick ones short ones. That is a guess. Either way, **these lengths are finger
  presses and say nothing about how long the flash lasts when the cartridge is used in a firearm.** That is
  still unknown and may be much shorter.
- With flashes as long as these, catching one that falls between frames is not the risk; the app's own limits
  are. This holds for finger presses only. For real use the worry behind the LED sweep (a short flash caught
  in one frame or none) still stands until the flash length there is measured:
  - **"Stayed lit too long" was set at 400 ms**, and four of the counted flashes were within a frame or two of
    it. Any flash a little longer would have been refused, and this run cannot say whether that happened. The
    limit is now 1000 ms. That is a guess with room to spare, not a measured upper limit.
  - **A hit within 120 ms of the end of the last one is refused.** Six of the counted flashes began 130 to
    150 ms after the one before ended, right at that edge. Whether any closer ones were refused is not known.
    The limit has not been changed.
- Changes made because of this run:
  - A hit is now placed where the dot was in the first 50 ms it was seen (three frames), not at the average
    over the whole time it was lit. A dot that is lit for a fifth of a second can move while it is on. For a
    dot that stays still the two are the same.
  - A dot that drifts while lit is one hit however far it goes: a jump is now measured from the previous frame,
    not from the hit's average position.
  - Each hit records how long it was lit (first frame seen to last) and how far the dot moved in that time, and
    Details shows the range of lit times for the session.
  - None of this has run on the phone.
- The steps between one hit and the next are small (mostly 2% to 6% of the picture), too small for these to be
  pieces of one long-lit moving dot cut up by the app: under the old rule such pieces would have been several
  times further apart. They are separate flashes.
- Not known from this run: how many flashes were missed or refused; whether positions are right (there was no
  known aim point); the dot's size in the picture; behaviour at another distance or in other light.

### The first counted cartridge run

Nov 28, 2026 (23:48 UTC), build `5662def`, iPhone, the printed sheet. Game Ring hunt on ring 5, Source Rear
camera, Sensitivity Normal, Dot size limit Normal, Target found automatically. The cartridge was pressed by
finger again, not used in a firearm. 30 seconds. Exported from History. This is the first run on the phone of
the changes made after the first cartridge run, of the "seen but not counted" tally, and of games.

- **8 flashes fired, 8 counted.** The count of flashes fired is Gabriel's. The tally of things seen and not
  counted is zero for every reason: nothing was refused.
- **Every hit was where the dot landed**, by Gabriel's report: he checked each one against the ring the dot was
  on. The hits were on rings 2, 1, 1, 5, 3, 5, 4 and 5; Ring hunt scored them 47 of 80 with 3 on the picked
  ring. This is a check by eye of eight hits, to the nearest ring (8 mm), not a measurement of the error in
  millimetres.
- **Flash length:** 300 to 400 ms, typically about 320 ms (19 to 25 frames). All of them long, which fits the
  light staying on for as long as the finger presses. One was 400 ms, at the edge of the old 400 ms limit, so
  raising it to 1000 ms was needed for presses like these.
- **The dot moves while it is lit:** by up to 3% of the picture, which in this setup is roughly 12 mm on the
  paper, a ring and a half. So placing a hit where the dot first appeared, not at the average, is what kept
  these on the right ring. (Rough figure: it converts a share of the picture to millimetres using this run's
  own hits.)
- Signal was "strong" for all eight.
- The session was saved with a print scale of 95.2% again, from the bar measurement stored on the phone.
- Still one setup, one distance, one light, eight flashes.

Still unknown: how long the flash lasts when the cartridge is used in a firearm (every lit time so far is a
finger press), and whether such a flash is caught as reliably; the miss rate over more than eight flashes;
flashes under 2 ms.

### Two sheets on the wall, on paper

Session started Nov 29, 2026, 04:12 UTC, build `9d49d80`, iPhone, rear camera. Target Darts, game Called shot
with spoken calls, Sensitivity Normal, Dot size limit Normal, Target: Find it automatically. Print scale 95.2%
from the stored bar measurement. Gabriel's report with the export: "The two targets next to each other works
amazingly!" He also said he "did horribly", which is about his aim, not the app.

This is the first run with marked sheets on paper, and the first real session through the closer view.

- **The sheet was picked out.** The export records 2 sheets in the picture and the target found by the app.
  Which sheet the other one was is not in the export and was not said.
- **The closer view was used.** The session analysed a part of the picture 42% of its width and 30% of its
  height (the Darts sheet with a margin), which only happens when the sheet is under 36% of the picture's
  width. So the phone was further back than in any earlier session.
- **56 hits in 1 minute 43, and nothing seen and not counted:** every count under "seen but not counted" is 0.
- **13 calls hit**, 39 hits on the board but not on the number called, 4 off the board. On average 5.3 s from
  one call being hit to the next.
- **Each flash stayed lit 140 to 400 ms** as the camera saw it. How the cartridge was set off was not said this
  time; in every earlier run it was by finger.
- **The last 10.7 seconds are 25 hits about 0.4 s apart, tracing a loop round the bull** at 40 to 60 mm from
  it, while the bull was being called. The export alone cannot tell quick presses from a light held on and
  swept, so Gabriel was asked: they were **separate presses**. So those are 25 flashes counted as 25 hits,
  at about 2.5 presses a second, the fastest run of flashes counted so far. What the app does with a light
  that is held on and moved has still not been tried.

What this run does not show: that each hit was placed where it landed when seen through the closer view
(Gabriel checked that by eye in an earlier run on the ring sheet at closer range, and did not say this time);
more than two sheets; the sheet marked in all four corners, unless that was the other sheet.

### A run where the lighter the paper, the weaker the hit

Session started Nov 29, 2026, 19:32 UTC, build `ce46b43`, iPhone, rear camera. Target Carnival, game Clear the
stall, set for two players with the whole go as a turn (only the first player shot). Sensitivity Normal, Dot
size limit Normal, Target: Find it automatically. Two sheets in the picture; the closer view was used, 27% of
the picture wide and 20% high, so the sheet was about 22% of the picture's width: further back than in the
run on two sheets the day before (about 33%).

Gabriel's report: the phone "was having a hard time registering hits", only some things on the stall could be
hit, and it was the same in other games.

What the export shows: 20 hits in 3 minutes 34. All three ducks and all four bottles went down, three of the
eight cans, and the star never. Sorted by what was under the dot, with the strength the app gave the hit (1 is
the most it shows):

| Under the dot | Printed tone | Strength of the hits there |
|---|---|---|
| The black border (3 hits that landed on it) | black | 1.0, 1.0, 1.0 |
| A duck | the darkest grey | 0.19 to 0.23 the first time; 0.03 to 0.13 later |
| A bottle | the middle grey | 0.16 to 0.24 |
| A can | the lightest grey | 0.04 to 0.08, seen for 2 or 3 frames |
| The star | white | never counted |

- **The lighter the paper under the dot, the weaker the hit,** down to nothing on white. Three of the four
  hits recorded as misses landed on the black border and were the strongest of the session; the fourth was
  beside a bottle at 0.04.
- **Only the peak of each flash was counted.** These hits were lit for 0 to 233 ms as the app saw them, many
  for a frame or two. In the run the day before they were lit for 140 to 400 ms. The dot was only just over
  the line, so most of each flash fell under it, and some flashes will never have crossed it.
- **Why, as it was guessed at the time, without a picture:** the detector asked every pixel for the same rise
  in redness (60 of 255), and on bright paper red has little room left under 255. That fits the order in the
  table. **The next run showed the guess was only partly right** (see "The same sheet after the change"): the
  test that fell short was mostly the other one, for a blown-out pixel's rise in brightness.
- **Not explained:** why this run and not the one the day before, which had white on its sheet too and mostly
  full-strength hits. The phone was further back and it was a different time of day; how bright the sheet was
  to the camera was not recorded in either run. No frame was kept, so what a dot on white paper looked like to
  the camera (how far red rose, whether green and blue rose with it) is not known.

What was changed (see "How detection works"): the rise a pixel needs now depends on how bright its background
is; flashes that got half way are noted and saved; every hit saves the pixel the camera gave for it; and a
session saves how bright the sheet was.

### The same sheet after the change

Session started Nov 29, 2026, 19:55 UTC, 23 minutes after the run above, build `d6f8365`. The same target,
game and settings (Carnival, Clear the stall, Sensitivity Normal, Dot size limit Normal, Target: Find it
automatically), one player. Two sheets in the picture; the closer view was 27% of the picture wide and 20%
high, as before. Gabriel's report: "it all worked this time!"

- **Every thing on the sheet was hit:** all 16 down, the white star and all eight cans included, in 58 hits and
  1 minute 39.
- **57 of the 58 hits read at full strength** (1.0), where the run before read 0.03 to 0.24 on the sheet.
- **The whole of each flash was seen again:** lit for 190 to 390 ms (one of 784 ms), where the run before saw
  0 to 233 ms.
- **Nothing was seen and not counted, and no flash was too faint to count.**
- **The white paper was at 194 of 255 to the camera** (the level 90% of the sheet is under); the middle of the
  sheet's tones was at 176.

**What the camera gives for the dot,** from the strongest pixel saved with each hit:

| Part of the dot | Red, green, blue | What it is against paper at 194 |
|---|---|---|
| The middle | about 255, 245, 249 | white: a rise in brightness of about 55, and almost no redness |
| The edge (seen on 4 hits whose strongest pixel was on plain paper) | about 249, 150, 177 | red: about 70 redder than the paper, because green and blue come out lower than the paper |

So the earlier account was wrong about which test fell short. The middle of the dot is blown out to white.
The detector does count a blown-out pixel, by its rise in brightness, but it asked for a rise of 60, and on
paper at 194 there is room for 55. So the middle of the dot was not counted there at all, and only the thin
red edge was, at 70 against 60: just over the line, which is the strength of 0.2 or so seen in the run
before. On black there was room for both. The change scaled both tests by the room a pixel has, which is why
it worked.

Things in this run that are not explained or not checked:

- **38 of the 58 hits were misses,** 10 of them round the star before it went down and 8 on the black border.
  Gabriel was asked whether any of them had looked like a hit to the eye: no, "just my aim" (the cartridge was
  set off by hand). So nothing in this run suggests a hit was put in the wrong place. That is his recollection
  of a run, not a check of each hit against a known aim point.
- **The first hit is the one weak one:** strength 0.05, one frame, a pixel of 239, 187, 199, placed about 5 mm
  above the sheet's border, at the edge of the area the app watches (which reaches 4% past the frame). It
  came 2 s before the first full-strength hit. It may be the edge of a flash that landed above the sheet. It
  may be something that would not have counted before the change. Not known.
- Paper brighter than 194, another room, another light, another distance: not tried.

## The dashboard, Dev settings and the gift card

The dashboard carries only what a session needs: Start session, History, Print the target, How it works, and
Welcome and safety. On **I understand** the first-run welcome goes on to How it works the first time, and to
the dashboard once that has been shown.

**Dev settings** (bottom of the dashboard) holds the tools used to build and test the app: the camera check, the
detection lab, the gift card, and the detection settings. The hope is that the person the app is for never
needs any of them.

**The detection settings** (Source, Sensitivity, Dot size limit, Target) were on the session screen until Nov 29
and are now set in Dev settings, before a test. They are kept in memory only: closing the app puts them back
to the everyday ones (rear camera, Normal, Normal, find the target automatically), so a test setup cannot be
left on for long by accident. Every phone test described in this file that says "under Detection settings"
now means there.

**The session screen says nothing when it is ready.** It used to open with "Ready. Point the rear camera at the
target, then start." Now the line at the top is only there when something is not as usual: the detection
settings have been changed (it lists what, says so if the session will be simulated, and links to Dev
settings), or a session could not start or was stopped.

**The screen while a session counts** (Nov 30) was cut down the same way:

- **No "Session running" line.** A session that found its target and is running as usual says nothing at the
  top. The line is there only for what is not usual: a simulated session, no target in use, corners placed by
  hand, or a pause. The note that the screen is being kept awake is gone too; it is only said when the phone
  would not do it.
- **One view, with a switch.** The picture of the target with the hits on it, and what the camera sees, used
  to be one above the other. Now they share one card. The picture of the target is the usual view; a button
  beside the card's heading switches to the camera and back. The heading says which is showing ("Target" or
  "Camera"). While the app is looking for the target, and in a session without one, the card shows the camera
  and there is no switch.
- **Pause and End are icon buttons beside the title "Session".** Paused, the first is filled and shows a play
  mark. End session is the square. They are only there while a session is counting.
- **How the camera keeps going under the picture, and what is not known.** The app takes its frames from the
  video on the page, as the browser presents them. In the picture view the video is still on the page, the
  same size, underneath the picture: it is not removed or made invisible, because a browser may stop
  presenting a video it is not drawing. **Whether the iPhone keeps giving frames from a video covered like
  this has not been tried.** In a desktop browser it does: 15 hits were counted with the picture showing. As
  a safeguard, if no frame arrives for 2 seconds while the picture is showing, the session puts the camera
  view back by itself, leaves it there, says why, and saves that it happened (`cameraStalled`).

**The result of a session** (Nov 30) was cut down and given graphs:

- **Order:** the headline tiles, the match (with two players), the hit map, then the buttons, then Details.
- **The buttons sit between the hit map and Details:** New session, History, and a square delete button at
  the end of the row. Delete asks first, in a box under the buttons ("Delete this session for good? It cannot
  be brought back."), with Delete and Keep it; Keep it has the focus. Before, delete was a link at the bottom
  that needed two taps.
- **Details opens with two graphs of the game just played** (`src/sessions/breakdown.js` for the numbers,
  `src/ui/sessionCharts.js` for the drawing):
  - *How it went, hit by hit.* 301: the points left after each hit, a line stepping down from 301. Clear the
    stall: the things still standing. Called shot with one player: the seconds each call took. Every other
    game: the points each hit scored, as columns, going below the line for a hit that cost points. With two
    players, a line each (the second dashed) or columns marked by player (the second hatched), with a key.
    Touching or pointing at the plot names the hit under it.
  - *Where the hits landed.* A bar for each ring or zone that was hit, with its count, whatever the game made
    of the hit. The dartboard's pieces are counted by kind (trebles, doubles, singles, bull).
- **Taken out of Details:** how long each flash stayed lit, the source, and the detection settings. They are
  still in the session's export (History, Copy as text), which is what a test is read from.
- **The list of hits is folded away** under "Seen but not counted", and that line is only there when the app
  did refuse something (too big, movement, too soon after a hit, stayed lit, or too faint). A session in
  which nothing was refused shows no list of hits; the export still has every hit.
- **What was not counted is in that list too,** among the hits in the order it happened. Each such row is
  tinted with a bar at its edge, has a dash for a number, and says "Not counted:" with the reason and, when
  the app knows it, where it was ("Not counted: too soon after a hit · Ring 7"). A flash refused for its
  timing or for staying lit has a place, and so has something too big; movement and a change of the whole
  picture have none. With two players the row names whose turn it was.
  A session now saves a note of each refusal for this (`refused`: when, why, where; the first 60), beside the
  counts it always saved. A session saved before that has the counts only, and its list says so.
- **The closing note is gone** ("A session records what the camera detected..."). Gabriel will say it in
  person when he hands the gift over. It is still true: a flash the camera did not see is not counted and is
  not shown as a miss, and how many cartridge flashes are missed has not been measured.
- The same result is shown for a saved session in History. There the buttons between the hit map and Details
  are Copy as text and the square delete button, and delete asks first in the same way.
- **The two graph colours** are steps of the app's teal and amber, #3DA888 and #C7803E, checked for the dark
  card with a palette validator: lightness, separation for the common kinds of colour blindness, and
  contrast all pass. The app's own teal and amber are brighter than that check's band for dark backgrounds.
- **Not verified:** on the phone. Checked in a desktop browser: a Bullseye session run and ended, the delete
  question answered both ways, and saved sessions made up for the purpose to see the other graphs (a 301
  match, a Clear the stall with refused flashes, a Rescue run with a hit that cost points). The list with
  what was not counted: a simulated session in which the app refused one flash for staying lit, which was
  saved, listed in its place and marked; and a saved session deleted from History through the question.

**History** (Nov 30) was rebuilt to match:

- **Progress, at the top:** one chart, where there were three one above the other. A list picks the game and
  target ("Rings · Bullseye", "Darts · 301"); it opens on the one played most recently. The chart shows the
  measure that game is judged on, the same one its personal best uses: the share of the points for Bullseye,
  Ring hunt and Free aim, hits to finish for 301 and Clear the stall, seconds a call for Called shot. For the
  first three a second list switches to group size. Above the plot: the best and the latest. Touching the
  plot names the session under it, with a link. One line under it says what the number is.
  The old accuracy chart was Bullseye on the ring target only; every game now has a chart once it has been
  played twice. The chart of hits per session is gone: it said how long a session was, not how it went.
- **Bests:** the record for each game on each target that has one, most recently set first, each a link to the
  session it was set in. The first four show; the rest are folded under "N more".
- **Sessions, by day** ("Today", "Yesterday", then the date), newest first. Each row has a small picture of its
  target, what was played ("Rings · Ring hunt 5"), the time, and how it came out in the game's own terms
  ("88 of 100 points", "Finished in 7 hits", "Dad won · Gabriel 70 points, Dad 90 points"). A row is marked
  "Best" if the session holds a record, "2 players" for a match, and "Simulated" for the test pattern. The
  first twelve show; the rest are folded under "N older".
- **Taken out:** the paragraph under each chart, the notes about which sessions a chart left out, and the
  sentence counting the sessions (the count is beside the heading).
- **Search and filter.** A button with a magnifying glass, beside the Sessions heading, opens a panel: a
  search box (words are looked for in the target, the game, the result, the players' names and the day, in
  any order), and lists for the target, the game, one player or two, how long ago (today, the last 7 days,
  the last 30), and newest or oldest first, plus a box for "only sessions that hold a best". The list
  underneath changes as each is set, and the count beside the heading reads "2 of 9". Only the targets and
  games that have been played are offered. The button is filled while anything is narrowing the list, so a
  filter left on shows with the panel closed. The filter is not saved: it lasts while the app is open, so
  it is still there after opening a session and coming back (`src/sessions/search.js`).
- **A list that reopened by itself** (found by Gabriel on the iPhone, Nov 30): choosing a game or a measure
  in the Progress card brought the picker straight back up, until the same thing was chosen twice. The app
  was drawing the list again after each choice and then putting the focus back on it, and on the iPhone
  focus on a list opens its picker. The list is now drawn once and left alone, and the app never gives a
  list the focus. The same habit was in the Players card (turn length, hits each), the print screen (bar
  length) and Dev settings (after "Back to the everyday settings"), and was taken out there too.
  **Not confirmed on the iPhone yet:** a desktop browser does not open a list on focus, so the fix was
  checked there only by seeing that the list is the same element after a choice and is never given the focus.
- The numbers are `src/sessions/progress.js`; the chart is `src/ui/trendChart.js`.
- **Not verified:** on the phone, or with real sessions. Checked in a desktop browser with ten made-up
  sessions across four games, since removed.

**Quick start.** The Game card has a round play button in its top right corner, in line with its heading. It
does what Start session at the bottom of the screen does, for someone who has the target and game set already
and does not want to scroll.

There is no printed guide. A printable quick guide was built on Nov 28 and removed the same day: Gabriel
will be there to show how the app works. Its place is taken by the in-app tutorial below. The guide's text is
in the Git history (`src/app/screens/guide.js`, commit `e6c5168`).

### How it works (the tutorial)

Built Nov 30, once the rest of the app had settled. Gabriel's brief for it: expect some common sense, and do
not repeat the warning from the welcome.

- **Six steps, one to a screen,** each a picture, a heading and two or three short paragraphs: Print a target,
  Prop up the phone, Choose what to shoot, Shoot, See how you did, and If shots are not counting. Back and
  Next under the card (the arrow keys do the same at a keyboard), "Step 2 of 6" and a row of bars above it,
  and Home in the corner to leave at any point. The last step's button is Start session.
- **The pictures** are drawn in the app's own style: three of the printed sheets side by side; the phone on a
  stand watching the sheet while the person stands further back, with "your distance" marked between the
  person and the target; the four things chosen before a session; a sample result; and two camera views, one
  with the whole sheet in the picture (a tick) and one with the sheet cut off (a cross), told apart by the
  marks and by words.
- **A target to tap** on the Shoot step. Each tap is judged by the same rule as a real shot (`judgeHit`) and
  drawn the way a session draws it: a dot for a hit, an open ring for a miss, a halo round the latest. A line
  under it says what the tap was and keeps count ("A hit on ring 7: 7 points. 2 hits, 1 miss, 17 points.").
  Nothing is saved; Clear empties it. It keeps the latest 12 taps.
- **The sample result** on the See how you did step is made from the same sample hits as the empty dashboard,
  with one miss added, and is tagged "Sample".
- **When it is shown.** Once, straight after **I understand** on the first-run welcome. Opening it marks it
  as shown (`laserrange.tutorial` on the device), so it is never forced: someone who leaves half way is not
  sent back to it. After that it is the **How it works** row on the dashboard.
- **What it leaves out, on purpose.** The welcome's safety reminder is not repeated. Like the rest of the app
  it says nothing about a firearm and gives no handling advice; it speaks of "every flash from the cartridge
  that lands on the sheet" and leaves how the flash comes about to the cartridge's own instructions. The
  tests check both. The note about the phone asking to use the camera moved here from the welcome.
- **It has to be kept in step with the screens.** It names buttons and cards ("Start session", the round play
  button beside "Game", the square button beside "Session", the button beside "Target"). When one of those
  changes, the wording in `src/app/screens/tutorial.js` has to change with it.
- **Not verified:** on the iPhone. Checked in a desktop browser at phone size (375 by 812): every step, Back
  and Next, the hand-off from the welcome on a fresh device, and taps on the practice target (centre, an outer
  ring, and a corner off the rings).

The **gift card** is a 4 × 6 inch card to print and cut out, with three lines that can be changed (For,
Message, From; kept on the device only) and a **QR code for the app's address**.

- A copy of the app opened from a public https address prints its own address; a development copy prints the
  published one, `https://gtank596.github.io/LaserRange/`.
- The QR code is made by the app itself (`src/guide/qr.js`), with no library and no connection.
- **How the code was checked** (Nov 28, on a desktop): 41 codes across all the sizes the maker supports were
  compared module by module with the ones OpenCV's encoder makes; they match, apart from a module that carries
  no data. The code for the app's address was read back by OpenCV's reader from the bare pattern and from
  screenshots of the card as the browser draws it.
- **Not checked:** nothing has been printed. The print layout was looked at by switching the print styles on in
  a desktop browser (card 101.6 × 152.4 mm, code 49 mm across), which is not the same as a printer. The printed
  code has not been scanned with an iPhone. Do both before the card is wrapped.

## Targets

A target is a printed frame (a bold black border) with something to aim at inside it. The app finds the frame,
so every target can be found and lined up the same way; what differs is the frame's shape and how a hit scores.

| Target | Frame | Scoring |
|---|---|---|
| Rings | 180 mm square | Rings 10 to 1; Bullseye or Ring hunt (see Games) |
| Deer | 184 × 244 mm, upright | Heart 10, lungs 8, elsewhere on the deer 3 (the antlers included), a miss 0 |
| Rescue | 184 × 244 mm, upright | A marked spot on the threat (head, shoulder, elbow, hip) 10, the rest of the threat's head 8, the rest of the threat's arm 5, the rest of the threat's body 5, the friend −10, a miss 0 |
| Five dots | 184 × 244 mm, upright | Middle of a dot 10, rest of a dot 6, a miss 0 |
| Silhouette | 184 × 244 mm, upright | The X 11, the ring round it 10, then 9, 8 and 7 going out; the rest of the figure 5; a miss 0. The X is still printed as an X |
| Darts | 184 × 244 mm, upright | Each number scores itself; the outer ring doubles it and the inner ring trebles it; bull 50, the ring round it 25; a miss 0. The most one hit can score is 60 |
| Octagon | 184 × 244 mm, upright | The inner box 5, the box round it 3, the outer box 1, a miss 0 |
| Carnival | 184 × 244 mm, upright | The star 10, a bottle 8, a duck 6, a can 4; a shelf, the star's string or a gap between things is a miss, 0 |

- **Choosing:** the target is picked at the top of the session screen (and on the print screen; it is one
  choice, remembered on the device). The sheets can all stay on the wall: the app picks out the chosen one
  (see "Several sheets on the wall").
- **Zones:** a tall target is a list of zones, front to back, each a set of shapes with points
  (`src/targets/zoneTargets.js`). A hit belongs to the first zone that contains it. On Rescue the threat's arm
  is in front of the friend, and the friend in front of the threat's body; the marked spots are in front of
  everything. One description of each shape is
  used for the printed sheet, the picture on screen, the test pattern and the scoring, so they cannot disagree.
- **A score can go below zero** on Rescue. Accuracy then reads 0%.
- **Told apart without colour:** each zone prints its points as a number; the friend is white with hatching and
  a heavy outline, the rest light grey.
- **On paper** everything is light grey or white, so a red dot should stay visible on it, and every shape stays
  at least 13 mm inside the frame's edge, because the app recognises the frame by the white paper just inside
  its border.
- **Saved sessions** keep the target's id, each hit's place on the target in units of 100 mm from the middle of
  the frame, the zone it landed in (`zone`) and its points. The ring target is unchanged: one unit is still the
  outer ring's radius, so sessions already saved read as before.
- **History:** a session on a tall target carries the target's name as a label and is left out of the accuracy
  chart with the game sessions.
- **The three added on Nov 29** came from Gabriel's reference pictures (a figure target with chest rings, and
  an eight-sided target with lettered zones) and his wish for a dartboard. They are drawn afresh in this
  app's greys, not copied. The silhouette's figure is the darker grey a dot was seen on in the deer run, with
  a white X in the middle. The dartboard keeps a real board's order of numbers, but its doubles and trebles
  rings are 7 mm wide, about twice a real board's for its size (they would be 3 mm): a real board's would be
  too fine for a dot of light. Its printed numbers are not part of the board. The octagon scores 5,
  3 and 1, as that kind of target usually does, where the other targets score out of 10. It was first named
  Practical and printed the letters A, C and D on its zones; Gabriel asked for a new name and the numbers
  instead. Anything saved under the old name still finds it.
- **Carnival** is the eighth sheet, and its subject was left to the app's author: a stall with three shelves.
  Three ducks on the top one, four bottles on the middle one with a star hanging between them, and on the
  bottom one six cans stacked three, two, one, with a can standing alone either side. The shelves, the string
  and the cans' rims are drawn only.
- **Called shot on Darts** calls a number, its double, its treble, or the bull. For a number, any part of its
  slice counts; for a double only the outer ring of that number, for a treble only the inner ring; the bull
  is either part of it. Doubles and trebles were added on Nov 30 at Gabriel's asking: until then it called
  only numbers and the bull, which was a choice made to keep the calls easy to hit, not a limit. A double or
  a treble is a band 7 mm wide, so a number or the bull is called twice as often as any one of them: about
  half the calls are numbers, a quarter doubles, a quarter trebles. **Not tried on the phone**: whether the
  app places a dot well enough to tell a 7 mm ring from the slice beside it has not been checked. On
  Carnival it calls a duck, a bottle, the star, the can on top of the stack, or one of the two cans standing
  alone. On Silhouette it calls the X or one of the rings, and only the ring itself counts, not what is
  inside it. Octagon has no Called shot.
- **Adding a target** means adding it to `src/targets/zoneTargets.js`. Corners placed by hand (the fallback
  screen) work for the ring target only.
- The Rescue target is a human-shaped no-shoot target, a step away from the brief's "friendly rather than
  militaristic". Gabriel asked for it (Nov 28) from a reference picture, and on Nov 29 asked for it to be
  closer to that picture: two figures from the chest up, the threat behind with one arm across the friend and
  a blade at the neck, and four marked spots on the threat. The friend carries no mark to aim at. The blade is
  drawn only: a hit on it scores as whatever is under it. A second redraw the same day gave the threat a real
  arm (shoulder, an elbow out to the side, forearm across the friend) and a slim body beside the friend, in
  place of one wide shape with an arm stuck on it.
- **The deer's antlers count like the rest of the deer** (3 points). At first a hit on one was a miss; Gabriel
  asked for the change on Nov 29 after his first deer run. An antler is scored as the 3.2 mm line it is drawn
  as, so a hit in the gap between two tines is still a miss. A saved session keeps each hit's place and is
  scored again when it is read, so that first run now reads 92 points, not 83: three of its five hits up among
  the antlers were on one.
- **On paper so far:** Deer only, once (next section). Rescue and Five dots have not been printed; Rescue's
  darker grey is the tone of the deer's heart, which the dot was seen on in that run. Still unknown for any
  tall sheet: whether it prints at the right size on Letter, and how good placement is near the top and bottom
  of the sheet. Checked without paper: each target run as a simulated session in a desktop browser, and
  synthetic pictures of a tall frame, straight on and at an angle, in the unit tests.

### The deer on paper

Nov 29, 2026 (00:23 UTC), build `3148911`, iPhone, the Deer sheet printed. Source Rear camera, Sensitivity
Normal, Dot size limit Normal, Target found automatically. The cartridge pressed by finger. 50 seconds.
Exported from History. The number of flashes fired was not given.

- **The tall frame was found** by the camera at the first session on it, and the session ran as a zone target.
- **20 flashes counted, nothing refused** (the tally of things seen and not counted is zero for every reason).
- **The dot is seen on the grey fills:** 3 hits on the heart, 4 on the lungs, 7 elsewhere on the deer, all with
  a "strong" signal. 6 hits were misses: one far off to the lower right, and five up among the antlers, which
  did not count at the time (they do now, see above).
- Flashes were lit for 220 to 530 ms. One at 533 ms would have been refused under the old 400 ms limit.
- Gabriel's report was that the deer "looks great". Whether each hit was placed where the dot landed was not
  said for this run.


### Several sheets on the wall

Swapping the paper for every change of target was a nuisance, so the sheets can all be up at once, in any
arrangement. The target is still chosen in the app; the app finds that sheet among the others.

- **Corner marks.** Each tall sheet has black 8 mm squares in its inner corners, tucked against the border.
  Six sheets have two: Deer the two top corners, Rescue the two bottom ones, Five dots top-left and
  bottom-right, Silhouette top-right and bottom-left, Darts the two left corners, Octagon the two right ones.
  That is all six ways of marking two corners out of four. Carnival has all four marked. The ring sheet has
  none: it is the only square one, so its shape is enough. Any two patterns differ in at least two corners,
  so a single corner read wrongly matches no sheet at all, never the wrong one.
- **No room for a ninth sheet this way.** Two corners or four is every pattern that keeps that rule, and no
  marks at all has to mean "not marked". (An earlier note here said a seventh tall sheet would already need
  another scheme. That was wrong: it overlooked marking all four.) A ninth sheet would need a different
  shape of frame, more places for marks, or giving up the rule.
- **When a session starts** the app finds every frame in the picture, reads each one's corners, and lines up on
  the sheet of the chosen target. The other sheets are outlined with a dashed line while it looks, and from
  then on everything outside the chosen sheet is ignored, a flash on another sheet included.
- **If the chosen sheet is not there** it says so and names the sheets it can see.
- **A sheet printed before the marks existed** still works: one unmarked tall sheet is taken for the chosen
  target, as before. Two unmarked tall sheets cannot be told apart, and the app says so.
- **Keeping the detail.** With more sheets in view the phone stands further back and each sheet is smaller in
  the picture. When the chosen sheet is narrower than 36% of the picture, the session analyses only the part
  of the picture around it, at up to the usual working size (`src/calibration/view.js`). The detector's limits
  are converted so that "too big" and "movement" mean the same amount of the real scene. In every session run
  on the phone so far the sheet was 44% to 48% of the picture's width, so those would run exactly as before.
- A saved session records how many sheets were in the picture and the part of the picture analysed, when those
  apply.
- The check bar on each sheet moved 12 mm to the right, clear of the bottom-left corner.
- **On paper:** one session with two sheets in the picture, where the chosen one was picked out and the
  closer view was used (see "Two sheets on the wall, on paper"). Still unknown: more than two sheets; how far
  back the phone can stand before hits are placed badly; whether hits seen through the closer view are placed
  as well as the ones checked by eye at closer range. Checked without paper: four sheets side by side
  on the test pattern in a desktop browser (each target picked out, flashes on the other sheets ignored;
  Carnival, with its four marks, was picked out this way too), and synthetic pictures of two and three
  sheets, one at an angle, in the unit tests. All eight sheets together have not been tried, even simulated:
  the test pattern draws four at most.

## Games

A game is a way of scoring the same hits on the same target. It never changes what the camera detects or where
a hit is placed: it takes the ring a hit landed on and decides what that is worth. The game is chosen at the
top of the session screen and remembered on the device, **separately for each target**: the game a target was
last played with, and how it was set (the ring picked, whether it speaks), comes back when that target is
chosen again, and a target never played starts on its ordinary game. Until Nov 29 there was one choice for
every target, so picking Ring hunt on the rings and then choosing the silhouette left Ring hunt picked there
too; Gabriel found that and asked for them to be separate.

- **Bullseye** is the ordinary one: the ring's own value, 10 in the centre down to 1.
- **Ring hunt**: pick a ring, by tapping it on the target or with − and +. A hit on that ring scores 10, a hit
  on a ring next to it 5, anywhere else on the target 3, and off the target 0. The centre is worth only 3
  unless it is the ring picked or next to it. The target shows the picked ring filled in; a hit on it is drawn
  as a diamond, and the third headline number is the count of hits on the ring.
- **Called shot** (Rings, Rescue, Five dots): the app calls one spot at a time, at random and never the same
  one twice running: any ring on the ring target, one of the four marked spots on Rescue (head, shoulder,
  elbow, hip), or one of the five dots. The call is shown in large letters, picked out on the target, and said
  out loud. A hit on the called spot scores 10 and brings the next call. A hit anywhere else scores 0 and the
  call stays; on Rescue the friend still costs 10. On Five dots anywhere in the called dot counts. The third
  headline number is the count of calls hit, and Details gives the average time from one call being hit to
  the next. The deer has no Called shot: it has nothing to call but its heart and lungs.
- **Ring hunt and Called shot on Silhouette.** The silhouette lists its rings, so both games work on it.
  There a ring is named by what it scores: ring 7 on the outside up to ring 10, and the X, which scores 11, is
  ring 11. Ring hunt scores as on the ring target (10 on the ring, 5 next to it, 3 anywhere else on the
  figure, 0 off it); the picker is the figure's chest, tapped the same way. The rest of the figure is not a
  ring and cannot be picked.
- **301** (Darts only): start at 301, and each hit takes its score off, doubles and trebles included. A hit
  worth more than is left is a bust and takes nothing off. Reaching exactly 0 finishes the game, on any part
  of the board: there is no rule that the last hit must be a double. The large line on the session screen
  shows what is left.
- **Clear the stall** (Carnival only): each of the sixteen things counts once. The first hit knocks it down
  and scores its points; it is then drawn dimmed with a dashed outline, and a hit on it scores nothing. The
  game is finished when nothing is left standing. The whole stall is worth 92.
- **Games with an end.** When 301 or Clear the stall is finished the session ends by itself and is saved, as
  if Stop had been tapped. The result says so, and Details says how many hits it took. For these two games the
  percentage is how far through the game the session got.
- **What is said.** In 301: the hit and what is left ("Treble 20. 241 left"), "Bust. 31 left", "Miss", and
  "Game!" at the end. In Clear the stall: "Duck. 15 left", "That duck is already down", "Miss", and "All
  clear!". Each can be switched off under the game, like Called shot's calls. Not heard on the phone yet for
  these two games.
- Each hit in Called shot, 301 and Clear the stall saves where the game had got to when it landed (`call`:
  the spot being called, the points left, or which things were down), so the session can be scored again when
  it is read, like any other. The game setting saves whether it was spoken
  (`game: { id: 'call', voice: true }`).
- **The spoken call** uses the browser's own speech, so nothing is downloaded or sent. Browsers only let a page
  speak after a tap, so the tap on Start session says a silent word first. On the iPhone Gabriel reported
  hearing every call (Nov 29; which of Safari and the home-screen app was not said). If nothing is said the
  game still works from the screen, and the spoken call can be switched off under the game.
- On a zone target the ordinary game is called Free aim in the picker. Deer and Octagon have no other game,
  and still show Free aim as a tile, so the Game card looks the same on every target.
- A ring is named by its Bullseye value: "ring 5" is the ring that scores 5 in Bullseye. On the printed sheet
  each ring is 8 mm wide.
- A saved session keeps its game and how it was set (`game: { id: 'ring', ring: 5 }`), and each hit keeps its
  place on the target and the ring it landed on (`score`), plus what it was worth in the game (`points`) when
  the game is not Bullseye. A session saved before games existed has no `game` and is read as Bullseye.
- History keeps each game on each target to a chart of its own (see "History"): a percentage under one
  game's rules does not belong on the same line as another's.
- Without a target ("No target: count only", or when the target is not found and Count only is chosen) there
  is no game: hits are only counted.
- Adding a game means adding it to `src/games/games.js` (its rules, its words) and, if it needs a setting, to
  the picker in `src/ui/gamePicker.js`. Games work from ring numbers, so they carry over to other ring targets.
  A target offers Ring hunt if it lists `rings`, Called shot if it lists `calls`, and a game of its own if it
  names one in `games`.
- On the tall sheets the hit map now draws every hit inside the frame. Before, a hit more than a little over
  100 mm from the middle (a bottom corner of the sheet) was left off the map and counted as "outside the
  rings", though it was scored correctly.
- **Run once on the phone** (see "The first counted cartridge run"): 8 of 8 flashes counted, each on the ring
  Gabriel saw it land on. Ring hunt asks more of hit placement than Bullseye does, since one ring is 8 mm
  wide; that one run is all the evidence so far that placement is good enough for it.

## Two players

Two people can play one session, taking turns at the same sheet. It is set on the session screen under
Players: their names (the first goes first), how long a turn is, and how many hits each has.

- **Each plays their own game.** Their own score; in 301 their own 301 to count down; in Clear the stall
  their own stall; in Called shot their own calls.
- **A turn** is 3, 5 or 10 hits, or "the whole go": everything a player has to do, in one turn. Gabriel asked
  for turns of several shots, not a change after every shot.
- **Who wins.** In a game without an end each player has 10, 15, 20 or 30 hits, and the higher score wins. In
  301 and Clear the stall, whoever finishes in fewer hits wins: once one has finished, the other plays on
  until they finish too or have had as many hits, so going first is no advantage. Equal is a draw. The session
  ends by itself when the match is decided. Ended early, it has no winner.
- **On the session screen:** both players' scores side by side, the one whose turn it is outlined and marked;
  the hits left in the turn; and the target showing that player's hits only (and in Clear the stall, their
  stall). The turn is said out loud ("Dad's turn. 244 left."), and so is the winner. This can be switched off.
- **Pass.** A turn counts the hits the app sees. A shot that misses the sheet altogether is not seen and cannot
  be counted, so there is a Pass button that hands the turn over. Hits not taken are still that player's.
- **Saved** as `players: { names, turn, hitsEach }` on the session and `player: 0 | 1` on each hit. The result
  shows the winner and each player's numbers, and the hit list says whose each hit was. On History's Progress
  chart each player's part of a match is a point of its own, with their name.
- Two players need a target: with "No target: count only" hits are only counted.
- The rules are in `src/games/match.js`.
- **Not verified:** not run on the phone. Checked as simulated sessions in a desktop browser (a Bullseye match
  to its end, a turn passed by hand, a 301 match begun) and in unit tests.

## Personal bests

The best that has been done in each game on each target, on this device. It is shown under the game on the
session screen ("Best so far: finished in 14 hits"), and a session that beats it says so at the top of its
result, with what it beat.

- **301 and Clear the stall:** finishing in the fewest hits. An unfinished game sets no record.
- **Called shot:** the shortest average time from one call being hit to the next, with at least 5 calls hit.
- **Bullseye, Ring hunt and Free aim:** the highest share of the points on offer, with at least 5 hits. A
  share and not a total, so a long session does not beat a good one. Ring hunt has one record whichever ring
  was picked.
- Equal does not beat: the first to do it keeps the record.
- In a match each player's part counts by itself, and the record remembers whose it was.
- Simulated sessions set no records.
- Nothing is stored for this: the records are worked out from the saved sessions each time
  (`src/sessions/records.js`), so deleting a session takes its record with it.
- **Not verified:** no real session has been finished since this was added, so no record has been set or
  beaten through the app itself. Checked against copies of saved sessions in a desktop browser, and in unit
  tests.

## How detection works

Each frame is shrunk to 320 pixels wide and compared with a slowly updating memory of the scene. Nothing is
counted in the first 2 seconds after starting, while the camera settles.

1. **Per pixel:** how much redder is it than it was (red minus the larger of green and blue)? A pixel also counts
   if it is blown out and much brighter than before, which is how the white centre of a bright dot is kept.
   **How much redder it has to be depends on its background.** The usual amount is 60 of 255 (35 with
   Sensitivity High, 90 with Low). Red stops at 255, so on a background brighter than about 155 there is not
   room for a rise of 60; there a pixel counts for 60% of the room it has, and never for less than 25. On
   paper the camera sees at 210 that is a rise of 27. A hit's strength is measured against what its own pixel
   needed, so "strong" means the same everywhere. The 60% and the 25 are guesses (Nov 29). The test for a
   blown-out pixel's rise in brightness is scaled the same way, and on the phone that turned out to be the one
   that matters: the camera gives the middle of the dot as white (see "The same sheet after the change").
2. **Per frame:** changed pixels are grouped into regions. A region must be small (a dot, not a red shirt) and
   contain at least one genuinely red pixel. If a large share of the frame changes at once, the frame is treated
   as a lighting change or camera movement and skipped.
3. **Size check:** if any lit region is too big to be a dot, the frame is skipped and reported as "large".
4. **Movement check:** a flash changes its own spot and the glow around it, in one direction: brighter when it
   comes on, darker when it goes off. If other parts of the frame changed since the previous frame, or the area
   around the spot got both brighter and darker (an object arriving in one place and leaving another), something
   is moving in view; the frame is skipped and any hit that was forming is discarded.
5. **Across frames:** spots in consecutive frames become one hit unless the spot jumps from one frame to the
   next. The hit is placed where the spot was in its first 50 ms. Something that stays lit longer than 1000 ms
   is rejected as an object (400 ms until the first cartridge run), and a second hit within 120 ms of the last
   is suppressed.

**Too faint to count.** Each frame the detector also reports the watched pixel that came closest to counting.
If something gets at least half way there, for a moment, in one place, and never becomes a hit, it is noted
as a flash too faint to count: the session screen says so for a moment, and the session saves how many there
were and the first 60 in full (`faint`: where, how far redness rose and how far it had to, and the pixel as
the camera gave it). These are not hits and are never scored. They are there so that "the app did not count
it" can be told from "the camera did not see it". Something faint that comes and stays is noted once, when
it arrives. A session also saves how bright the watched area was to the camera (`light`: the middle value and
the level 90% of it is under, which on a printed sheet is about the white paper), and each hit saves its
strongest pixel as the camera gave it (`px`, `bg`).

Known gap: a small reddish object entering the view slowly, with no trailing edge yet in frame, can still look
like a flash for a frame or two. Limiting detection to the calibrated target area (milestone 4) should reduce
this.

All thresholds live in `src/detection/params.js` and are untuned starting guesses. `src/simulation/exposureModel.js`
is an illustrative model of how a short flash overlaps a frame's exposure; it is for building test sequences and
must not be quoted as a capture rate.

## How calibration works

The printed target is a square with the rings centred inside it. Seen by a camera at an angle, the square appears
as a general four-sided shape. From the square's four corners, the app computes the perspective mapping
(a homography) between the picture and the flat sheet, so any spot in the picture can be placed on the target as if
viewed square-on. Because the printed sizes are known (180 mm square, 80 mm outer ring), a placed spot gets a ring
score, and distances can later be given in millimetres.

- The corners are the outer corners of the square's black border. Marker 1 goes on the top-left one, then
  clockwise.
- **Finding the square.** When the camera starts, and whenever "Find the square" is pressed, the app looks for the
  border in one frame (`src/calibration/findSquare.js`). It marks pixels clearly darker than their surroundings,
  groups the ones that touch, reduces each big hollow group's outline to four corners, re-draws each side as the
  best straight line through the outline, and accepts the result only if the picture is dark along the border
  band and light just inside and just outside it on all four sides. If nothing passes, it says so and the
  markers stay where they were. The markers can always be dragged afterwards.
- It needs the whole border in the picture, white paper showing all round it, and the square at least an eighth
  of the picture's shorter side. At 960 pixels across, the 5 mm border is about four pixels thick with the phone
  a metre away; much further and it becomes too thin to find.
- **It cannot tell how big the sheet printed.** A smaller sheet nearer the camera makes exactly the same picture
  as a bigger one further away, so size still comes from a ruler (see the print screen). The paper's own edges
  could serve as a known size (Letter is 215.9 mm wide), but only where they stand out from the wall, and trimmed
  paper would give a wrong answer; this is not built.
- **A session lines itself up when it starts.** Start session opens the camera and looks for the square every
  350 ms. When two looks in a row find it in the same place (so the phone has stopped moving and the camera has
  settled), the session uses those corners and begins counting. Nothing is saved between sessions, so each one
  is lined up for where the phone and the target are now. If the square is not found within 5 seconds the
  session offers: try again, count hits without scores, or use corners placed by hand if some are saved.
- If the phone or the target moves during a session, positions are wrong from then on. The app does not detect
  that; end the session and start another.
- Placing the corners by hand (the old calibrate screen) is kept as a fallback, reached from the "could not find
  the target" message. Corners saved there are used by the next session, and only with the source and picture
  size they were made with.
- In Dev settings, under Detection settings, a session can also be told to use no target at all, for tests
  with a bare LED.
- With a target in use, detection watches only the target area, so movement elsewhere is ignored. The limits on
  how big a spot may be stay shares of the whole picture.

## Unverified assumptions

- **Calibration accuracy.** Checked against known points in software only. How precisely corners can be placed
  by hand on a phone, lens distortion, and a sheet that is not flat are all unmeasured.
- **Finding the square on real paper.** Reported to work at the first try on the iPhone (one sheet, one setup).
  Beyond that, tested on drawn pictures only. Glare on the ink, shadows across the
  border, curled paper, a patterned wall and other black-bordered things in view (a picture frame, a monitor)
  are all untried. The check for white paper outside the border means a sheet trimmed to the border, or mounted
  on something dark with no white showing, will not be found.
- **Print scale.** The first print came out at 95% (the 50 mm bar measured 47.5 mm). What shrank it is not
  known: a page cannot see the print window's or the printer's scaling, and the browser and settings used were
  not recorded. Two things were changed in response. The sheet's drawing went from 190 x 210 mm to 183 x 183 mm
  (the bar and caption moved inside the square), which fits inside half-inch margins on Letter and A4, so a
  browser has less reason to shrink it. And the print screen takes the bar's measured length, which corrects
  millimetre figures whatever the print size. Ring scores never depended on print size. The new sheet's bar
  measured 1 15/16 in (49.2 mm) on a sixteenth-inch ruler: closer, and within that ruler's reach of full size,
  but not shown to be exactly 100%. Measuring a side of the square (7 3/32 in at full size) would be about three
  and a half times finer. Even at 98.4% a 40 mm group would be off by well under a millimetre.
  **Nov 29:** Gabriel reported the bar at 1 7/8 in on all his prints on plain printer paper, and at 1 7/8 in on
  the original when he measured it again. So the app now takes 1 7/8 in (47.6 mm, 95.2%) as the usual print
  size without asking, and the print screen was cut down to choosing a sheet and printing it. The choice of
  another bar length is still there, under "Print size", as a list in sixteenths of an inch; typing a
  measurement, and measuring a side of the frame, were taken out. A session saves which it used (`printScaleBy`:
  `usual` or `chosen`). What is assumed: that a sheet printed elsewhere comes out the same size. A sheet printed
  at true full size would have its group sizes understated by about 5% until the length is changed. Scores are
  not affected either way.
- **Detection settings.** Chosen against synthetic frames, plus one recording of an LED. The true size and
  brightness of a laser dot on paper are unmeasured, so the 1% dot size limit is a guess. The limit is 1% of the whole picture
  whether or not a target is in use (see "A found target and the LED").
- **The LED is not the laser.** It is far longer (100 ms so far), a different brightness, and lights up its
  surroundings. It can show whether the camera and detector catch a red flash of a given length; it cannot show
  that the cartridge will be detected.
- **Saved sessions staying saved.** Sessions are in the browser's own on-device database. Safari can clear a
  website's storage after weeks without a visit; an app on the home screen is treated more generously. Not yet
  checked on the iPhone: closing and reopening the app, and a restart of the phone.
- **Offline use on the iPhone.** Reported working once, with a camera session run and saved (see "A session with
  no connection"). Not checked: how long the iPhone keeps the saved copy, Safari as opposed to the home-screen
  app, and picking up a new build after a spell offline.
- **Pause on the iPhone.** Worked for one 7.5-second pause. Whether the iPhone leaves the camera open for a
  pause of several minutes has not been tried. Locking the phone still ends the session.
- **Keeping the screen awake.** A session asks the phone not to lock, because a locked phone stops the camera and
  ends the session. Whether the iPhone grants this, in Safari and as a home-screen app, has not been checked. The
  session screen says whether it was granted.
- **Frame rate.** Requested values are hints. 120 fps was not available in the one run so far (see above); a Safari
  tab has not been measured separately from the installed app.
- **Flash capture.** Frame timing says when frames reach the page, not how long the sensor exposed each frame.
  Whether a short flash is caught depends on exposure and rolling-shutter timing, which the page may not be able
  to read or control. This has to be measured with the LED fixture, not inferred from frame rate.
- **Pulse duration.** The Pink Rhino's pulse length is not known from its maker. In one run the camera saw
  flashes lit for roughly 70 to 400 ms (see "The first run with the laser cartridge"). The code assumes only
  that a flash is over within 1000 ms, which is a guess. Those flashes were finger presses; the length in real
  use is unknown.
- **Frame metadata.** `requestVideoFrameCallback` fields for camera streams differ between browsers; "frames
  missed" shows "not reported" when the browser does not supply the count.
- **Installed mode.** Camera behaviour in the home-screen app can differ from a Safari tab.
- **Several sheets on the wall.** One session on paper with two sheets (see "Two sheets on the wall, on
  paper"). More than two, and hit placement through the closer view, are not checked.
- **A dot on bright paper.** The rule that asks less of a pixel on a bright background worked in one run, in
  one room, with the paper at 194 to the camera (see "The same sheet after the change"). Not known: paper the
  camera sees brighter than that (above about 240 there is no room at all for the white middle of the dot,
  and only its red edge is left); whether asking for less lets through something that is not a flash (one
  weak single-frame hit at the top edge of that run is unexplained).
- **A light held on and moved** has not been tried. (The 25 hits tracing a loop at the end of the run on two
  sheets were separate presses, by Gabriel's report.)
- **Two players.** A turn counts the hits the app sees. A shot that misses the sheet is not seen, so the count
  can fall behind the shots taken; the Pass button is the remedy. Not tried on the phone.
- **Personal bests** rest on what the camera saw: "finished in 14 hits" is 14 hits counted.
- **Speech on the iPhone.** Heard once, by Gabriel's report. Not known: Safari against the home-screen app, or
  after the phone has sat untouched for a long time.
- **The tall targets on paper.** Deer has been run once; Rescue and Five dots only on the test pattern (see
  Targets).
- **Telling one ring from the next.** Ring hunt scores by single rings, 8 mm wide on paper. In one run of
  eight hits every hit was on the ring Gabriel saw it land on. The error in millimetres has not been measured,
  nor placement at another distance or angle.
- **The printed QR code.** Read back on a desktop from screenshots, never from paper and never by a phone.
- **Hardware.** The camera sees the cartridge's flash (one run, set off by finger). How many flashes it misses, and how the app
  behaves in the setup it will really be used in, are unverified. The app never claims a firearm is safe or
  unloaded.

## Project layout

```text
index.html
hardware/               Arduino sketches for the LED test light (LedBlink: wiring check; FlashTest: 30 flashes of 100 ms; FlashSweep: 50 ms down to 2 ms)
public/                 manifest and icons (PNG icons generated by scripts/make-icons.mjs)
scripts/make-icons.mjs  dependency-free icon generator: npm run icons
src/
  main.js               entry: routes -> screens
  app/                  router, shared state, build label, wake lock, speech for Called shot, the first-run welcome's memory and the tutorial's, screens (welcome, tutorial, home, session, history, calibrate, print, dev, card, camera, lab)
  camera/               stream, video session, frame loop, frame statistics, pixel sampler, feature probe, error messages
  detection/            frame detector, region finder, hit grouping, settings, scoring against ground truth
  games/                games: what a hit is worth under each game's rules, and the remembered choice; two players taking turns (match.js)
  targets/              targets scored by zones: their shapes, what each zone is worth, how they are drawn
  calibration/          perspective mapping, finding every printed frame in a picture and reading its corner marks, target definitions and printable sheet, which sheet is which, the part of the picture analysed, print scale, ring scoring, saved calibration
  sessions/             session records and totals, personal bests (records.js), what History shows (progress.js), the session clock (pauses left out), the arithmetic of History's chart (trends.js), on-device storage (IndexedDB), sample data for the empty dashboard
  guide/                for the gift card: QR code maker, the address the code points at, the card's editable lines
  pwa/                  service worker template, the build step that fills it in, registration
  simulation/           test-pattern video source, synthetic frames for tests, illustrative exposure model
  ui/                   icons, target overlay, game picker, session summary, trend charts
  styles/               design tokens and app styles
```

Tests live next to the code they cover as `*.test.js`. Logic that can be pure (statistics, scoring, error
classification, pixel analysis) is kept free of DOM access so it can be tested in Node.

## Distance

How far the person shooting is from the target, in yards. Added Nov 30 at Gabriel's asking: distance matters
in shooting practice, and a session at 3 yards is not the same feat as one at 10.

- **Chosen on the session screen,** at the top of the Game card, above the games: a list of every yard from 1
  to 15, then 20, 25, 30, 40 and 50. It had a card of its own between Game and Players until Dec 1, where it
  was easy to miss; in the Game card it is passed on the way to the games and sits beside the "Best so far"
  line it decides. Until a distance has been chosen the list says "Choose…" and has a dashed outline.
- **Required, and remembered.** A session with the camera will not start until a distance has been chosen:
  pressing Start (either button) without one shows "Choose how far away you are, then start." under the list
  and brings it into view. Once chosen it is kept on the device, so it only needs changing when the person
  moves. The test pattern needs none and saves none.
- **Saved with the session** as `distanceYd`, and shown in its Details, on its row in History, and in the
  export.
- **Part of what a session was.** Bests and progress are kept for a game on a target *at a distance*: "Best so
  far at 7 yd" under the game picker is the best at the distance now chosen, a new best is judged against
  sessions at the same distance only, and History's Progress list has an entry for each distance ("Rings ·
  Bullseye · 7 yd"). History's search has a Distance filter, and words such as "7 yd" are found.
- **Sessions saved before this** have no distance. They keep their own bests and their own Progress entry,
  with no distance in the name, and the Distance filter offers "No distance" for them.
- **The app does not measure it and cannot.** The phone watches the target from wherever it is propped, which
  says nothing about where the person stands. It is what was chosen, saved as chosen; nothing in detection or
  scoring uses it. With two players there is one distance for both.
- The list is `src/sessions/distance.js`.
- **Not verified:** on the phone. Checked in a desktop browser: Start held back until a distance was chosen,
  the choice remembered, the best line following the distance, and History's rows, Progress list, bests and
  filter with made-up sessions at 3 and 7 yards and with none.

## Scoring definitions (open to change)

- **Shot, hit, miss** (the app's words since Nov 30). A **shot** is a flash the app saw on the sheet and
  counted. A **hit** is a shot that landed on the target's design: inside the rings, or on any zone of a
  zone target, the ones that cost points included. A **miss** is a shot on the sheet that was not on the
  design: outside the outer ring, between the ducks, beside the deer. Shots = hits + misses.
  Before this the app called every shot a "hit", so a shot between two ducks was reported as a hit that
  scored 0. Gabriel pointed out that it is a miss, and should be called one.
  The headline number is now Hits, with the misses under it ("16 Hits, 4 misses"); without a target there
  is nothing to hit or miss, and the number is Shots. On the hit map a miss is an open ring where a hit is
  a disc. Turns, records and games count shots: "finished in 14 shots", "15 shots each, 5 at a time".
  **What a miss is not:** a shot that missed the sheet altogether. The app never sees that, so it is not a
  miss in the app, and not a shot either.
  **In the saved data the old names stand:** a session's `hits` is the list of every shot, and a summary's
  `hits` is how many shots there were; `onTarget` is the hits and `misses` the misses. Earlier sections of
  this file, written before the change, say "hit" for every flash counted.
- **Score**: in Bullseye, the sum of ring values, 10 at the centre down to 1 at the outer ring. In Ring hunt,
  10 for a hit on the picked ring, 5 on a ring next to it, 3 elsewhere on the target, 0 off it. A hit on a line
  gets the higher ring in both.
- **Accuracy**: points scored / points possible for the shots that were seen, under the session's game. A miss
  counts against it, as a shot that scored 0. It cannot account for shots the camera never saw.
- **Group size**: the widest distance between any two shots, misses included, in millimetres, taken from the
  target's printed size.
  It is right if the sheet's bar is the length the app takes it to be: 1 7/8 in unless another was chosen on
  the print screen before the session (each scored session keeps the print scale it was run with, and whether
  that was the usual one or a chosen one).
- **Not scored**: a session run without a target. Shots are counted and their place in the picture is kept;
  no score, accuracy or group size is given.
- **Simulated**: a session run on the test pattern. It is saved and labeled as simulated wherever it appears.
- **Length and hit times**: time spent watching. Pauses are left out of both, and the total time paused is
  saved separately.
- **The Progress chart**: one point per session of the chosen game on the chosen target, oldest on the left,
  on a scale starting at zero. A session is on it only if it could have set that game's record (at least 5
  hits, at least 5 calls hit, or a finished game); simulated sessions are left out; a chart needs two points;
  the latest 20 are drawn.
- A session is saved automatically when it ends with at least one hit, and can be deleted afterwards. A session
  with no hits is not saved.

## Roadmap

1. ~~Scaffold, theme, dashboard~~
2. ~~Camera permission flow, preview, frame telemetry~~ (iPhone run pending)
3. ~~Simulation: controllable synthetic flashes and deterministic detection fixtures~~ (full-frame-rate run pending)
4. ~~Calibration: four-corner overlay, homography, known-point tests, finding the printed square automatically~~ (found on the printed sheet, and one scored session run on it with the LED)
5. ~~Arduino LED fixture~~: built; 30 of 30 flashes of 100 ms and 122 of 123 in the short-flash sweep counted (a dot-sized light still to run)
6. Real pipeline: detection on camera frames, thresholds, measured hit/miss rates (**go/no-go Dec 5**)
7. ~~Sessions, IndexedDB, history, trend charts, pause, offline service worker~~ (a scored session, pause and
   the charts still to try on the phone), ~~first-run welcome with the safety reminder~~, ~~QR gift card~~ (still to
   print, and the printed code still to scan with the phone). The printable guide was built and removed; ~~an
   in-app tutorial takes its place~~ (still to see on the phone)
