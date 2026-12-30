# UX and animation

## Entry and navigation

Mobile-first, fast, playful and uncluttered. Home offers Create Game, Join Game with friendly code, and Play Solo. Guest identity and gopher choice are lightweight. Room lobby shows share link, code, join QR, player readiness, host settings, spectator option and distinct controller pairing QR. Use canonical route parsing/formatting; refresh, back/forward and shared links restore meaningful places. Never put secrets in route history. Offline state and connectivity failures are visible without blocking local play.

## Device roles

On phone, standalone play shows the slingshot, gopher, launcher selection, pull feedback and release. A target-independent predicted distance may be shown while aiming, computed from the exact raw shot model: surface range for flights, tunnel length for downward shots, and explicit no-landing states. Do not show target bearing or live map during normal competitive aiming. Calibration is a separate map/reference flow. On laptop, offer play here, pair phone as controller, or watch only. Paired phone shows controller UI; desktop shows lobby, gameplay and results. Shared display may show all players; it is not itself a player. Disconnecting a display never cancels a shot. Support pointer/keyboard aiming and accessible non-motion alternatives, labeled appropriately for ranked categories.

## Animation direction

Make gopher characters expressive and launch feel tactile: elastic stretch, release, comedic flight or tunneling, camera transition to globe/cutaway, then landing and reveal. Four or five launcher sizes should feel distinct. Animate along engine-produced trajectory samples on simulated elapsed time, using Hermite state queries; compress duration for presentation but preserve relative motion and never change outcome. Show raw and tolerance-adjusted paths when configured, clearly labeled. Reveal geographic context, target, landing markers, arcs/chords, miss distance, angular error, score breakdown and standings. Offer replay, skip and reduced-motion mode; animation timing must not drive game state. For underground shots use cutaway or transparent Earth rather than fake surface arcs. Handle no-landing outcomes visibly.

## Round reveal

After the replay, the globe draws the shots. Miss distance, the shot comparison (for launches and digs), the round points, and the 3D podium then take focus in order. Each shrinks into place as the next arrives. The final collage keeps the actual and correct bearing, elevation and range beside the globe. The compact podium sits above cumulative standings, with each player’s landing miss and bearing error for the round. The globe and aim view stay expandable. Touch or click the expand controls to inspect either full screen. Dig comparison uses the measured shot and ideal path in the original camera or panorama scene.

Once the round is revealed, **Find my gopher** follows the viewer’s actual
landing marker. The local close-up overshoots, fogs the lens, and pulls back to
the same marker. The action changes only the camera. Reduced motion focuses
the marker directly.

Show results skips the animated sequence without skipping the recap. The default globe recap opens three seconds after the last trace finishes; longer room-selected holds are still available. Reduced motion keeps the same order without zooming the tiles. Full standings remain available in larger rooms. Final match results use their separate match-level layout.

## Quality

Test small screens, landscape, desktop, touch drag cancellation, keyboard controls, screen reader labels, focus, contrast and reduced motion. Target smooth 60 fps where possible, degrade gracefully on older phones; profile rather than claim. Lazy-load heavy rendering and imagery; keep controller responsive. Use bundled low-resolution globe and licensed assets offline. Document asset provenance and licenses. No mandatory camera, GPS or motion permission for spectator/desktop/virtual modes. No misleading calibration confidence or fake results.

## Playable 3D stage

The aim view loads the shared Classic rig and the selected optional outfit. The nine original launcher tiers have separate 3D models and release cues. Pulling changes the pouch; releasing locks the pull. Pressing Launch plays a close-up before the existing globe or map replay. Downward shots use the authored digging clips and a soil cutaway. These local shots are choreography only: replay and scoring continue to use the original immutable engine result. Costume selection is local to the viewing device, not a network or scoring property. The last outfit is saved locally; 2D controls still work if WebGL is unavailable.

Git LFS holds the binary source and runtime assets. The production build verifies that all 20 models/portraits were hydrated, and their same-origin runtime files are included in the offline cache. Asset provenance and outfit assembly instructions are in [the wardrobe README](../assets/characters/classic-gopher/wardrobe/README.md). The stage uses the MIT-licensed Three.js renderer and its bundled Meshopt decoder; there are no external model, texture or decoder requests.

### Inspecting the 3D assets

Open `assets/characters/classic-gopher/viewer.html` after running `git lfs pull`.
If you double-click the HTML, use the folder picker to select `apps/web/public`;
browsers block automatic reads of neighboring files from a local HTML page.
Alternatively, serve the repository root with
`python3 -m http.server 8000 --bind 127.0.0.1` and open
`http://127.0.0.1:8000/assets/characters/classic-gopher/viewer.html`.
The hosted copy is `viewer.html` next to the game.

In either preview, drag to orbit, right- or Shift-drag to pan, and scroll to zoom.
On touchscreens, drag with one finger to orbit and use two fingers to pan or zoom.
The launch preview has a free camera and replays on the loaded scene from frame zero.
The pull slider previews elastic travel: low power leaves slack, high power draws
the pouch substantially farther, and the lighter forks bend with the bands still
attached. These changes are visual only; geographic physics and scores are unchanged.

Edit the viewer sources in `apps/web/viewer` and regenerate both HTML copies with
`pnpm --filter @gopher/web build:viewer`.

To fire directly, grab the gopher or the sling pouch and drag. A longer drag pulls
farther; moving back toward the grab point eases the pull. Let go to fire. A tap
doesn't fire, and Escape cancels a pull. Drag the background to orbit without
moving the sling. The pull slider and Preview launch button still work independently.

The Pine Forest, Residential Park, Empire State Building, and Mountain Summit
environments use separate 360° equirectangular sky maps. They stay fixed in world
space while the camera orbits. The modeled foreground still feathers into the
distance. The panoramas are generated game artwork, not survey-accurate photos.
The four 1536 × 768 runtime WebPs are capped at 256 KiB each and checked in
directly for offline use. The original backplates and the 3D assets remain in LFS.

The viewer opens with a wider, near-level camera. The themed backdrops keep nearby
geometry in the diorama, not in the sky map: the trees, houses, far skyline and
mountain ridges in the panorama read at a distance. On the rooftop and summit
the foreground surface establishes where the viewer is standing.

Residential Park keeps an open grassy 3D foreground, with the neighborhood in
the panorama. The Pine Forest backdrop supplies the trees rather than placing
low-poly pines between the camera and the launcher. Mountain Summit uses
slightly browned alpine grass around the existing rocks.

Residential Park is the default environment. Legacy Practice Field selections
and viewer links resolve to the park.

The flight close-up leaves enough time for the launcher's opening pose, a
tumble and Superman. The muzzle follows the rendered trajectory tangent while
the torso stretches headfirst. The viewer follows by default; turn off
**Follow flight** to watch from a stationary camera. The underground cutaway
and actual shot physics are separate.

## Real-aiming playtest

During a round there are no form controls. The game rotates launch scenes per
round; the outfit selected before starting is used throughout the match and
on replay. Pull the sling to set miles, release to lock, then press Launch.
Point the phone up or down to select the route. The fullscreen launch scene has a compass you can tap to enable phone aim or
drag sideways to turn and up or down to tilt. A picture in the lower-right
offers the adjacent launcher at full stretch or below 20% pull.
Without sensor readings, drag the scenery to aim from behind the gopher.
A live perpendicular side view stays in the top-right corner.
The orbit moves the actual heading and pitch; scrolling zooms without
changing the shot. Drag the gopher itself down to load a launch or up to load
a dig, then release to lock. Launch appears after the pull is locked; pressing
Launch or Dig takes the shot.
For air shots, the guide shows the first metres of the solved trajectory at
scene scale. Long flights continue out of view rather than landing inside the
set. The guide is calculated in the background with no target information.
the dig pull does not change the length of the chord. Arrow keys on the compass and slingshot
provide the same controls. Calibration and personal origin entry are pregame
settings. The room’s Difficulty determines which compass options are available.
The ground readout displays the current aim only; it never gives away the
destination bearing.

The lobby turntable selects a playable costume when it centers; achievement-locked
gophers can be brought into the spotlight to inspect their unlock requirement.
Each built-in costume has a short, distinct selection cue. The occasional stamp
gag plays Foley and a gopher voice along the same animation timeline; leaving
or interrupting the gag stops playback. Both use the game's sound settings.

The lobby’s Settings keeps the sound strip and section list on the first screen.
Open **Game rules** to see course, round play and between-round pacing controls.
**Aiming & location** separates device aiming from your launch point.
**Location photos** puts saved launch locations, live lookup and optional
provider tools in separate groups. **Sharing & multiplayer** shows room
and homepage links directly, above pairing and public/private room actions.
**How to play & FAQ** opens the existing guide or jumps to its illustrated FAQ
without leaving the lobby; closing returns you to the Settings action you used.

Offline only is off by default; game updates are on by default, including
when first switching offline. The update pause is available only in Offline
only mode. Returning online always allows updates again.

The **Offline only** switch at the top of lobby Settings opens a local copy of the
current course. In a room with other players, it asks before leaving. The switch
stays on for this device until changed. Multiplayer, ratings exchange, telemetry
and live map imagery stay off; installed or bundled assets and saved photos still
work. **Allow game updates** lets the app check for and install builds without
joining online play. Uncached game
assets may still load from the game's own site when connected; Offline only does
not turn off the browser’s connection. The browser can independently request the
service-worker script, but the worker will not install the build while paused.

In solo setup, use a preset launch location, request a one-time device location,
or set virtual coordinates. The optional offline world map places a rough pin;
edit the coordinates directly for precision. In a room, the host chooses a
shared origin or permits personal origins. Personal locations remain on the
display until the player fires, then the host uses the committed location for
physics and replay. A paired phone has a separate **Use this phone’s location**
control; the display only uses that fix when the room permits personal origins.

We use device location to judge **From here** shots. **City spots** works
without it. People playing in the same public game receive only your selected
shared view; the public game list doesn’t get shot locations.

- **Within 20 miles** uses a stable offset for the player’s coarse area.
- **Use San Francisco** always uses a public San Francisco landmark.

Both options score the real shot privately. The shared landing preserves the
direction from the target to the miss, and scales how far it misses by the ratio
of public to real launch-to-target distance. That reproduces the same base
landing score. Any long-route bonus from the real flight remains in the total;
the public arc is illustrative, not a physical replay. If a projection would
go beyond the antipode, the pin stops there and the original miss percentage
and score remain visible. The true launch and landing stay on your device.
These settings protect game data, not IP addresses exchanged
by direct peer connections.

The location grant and Settings → Permissions show these choices before requesting
location. Settings also supports recovery for motion, camera and microphone without
prompting until tapped. The site administrator can receive a coarse install area
only with telemetry enabled; the lookup point is shifted at least 20 miles locally
and neither coordinate is sent to the collector.

Permission for motion is separate. Enable motion, point the phone’s physical top end
along a known direction, and record the reference bearing. Manual controls
remain available. The reference is a heading correction, not a certificate of
compass accuracy.

The in-game slingshot and airborne replay have two synchronized cameras. The
main camera moves continuously from eye level with an upright phone to overhead
with a flat phone. The corner inset stays perpendicular; tap it to swap and
hold the current views. **Use phone tilt** restores automatic tracking or
requests sensor permission. Camera tilt does not turn on motion aiming or alter
a shot. The underground sequence keeps its side cutaway so soil does not hide
the gopher.

For an airborne shot, pick the launcher and heading and pull for a requested
surface distance. The game searches for a force and arc that match that
distance using the raw physics, without reading the hidden target. If it
cannot find a matching landing, the attempt is not submitted. Pull less or
change launchers. Release to lock the distance, then use the Launch
button to take the shot. At full stretch the next stronger launcher is offered;
under 20%, the next smaller launcher offers finer adjustment. Adjustments
preserve distance across tiers up to the new launcher's limit. Digging follows a straight chord to the far surface with no strength control.
With motion aiming enabled, point the physical top end of the phone into the
ground to dig along that line. Let go after pulling up to lock both heading and
downward angle. Dig keeps the same camera framing, tilt response and swappable
inset as Flight; turning the phone changes the view, not the locked beam. The
amber beam marks where the dig enters the stage’s assumed ground plane. Before
locking, the live-camera Dig beam stays lined up with the center of the main
view even as the rider sways or the phone leans sideways.

For a landed airborne shot, **Scored flight replay** uses the engine trajectory
used by the scored globe. Its timing and distances are scaled for presentation.
Underground shots and flights without a modeled landing still show the exact
engine route in the geographic view; the opening 3D scene is illustrative.

After the replay, both launch and dig reveal an expandable aim comparison
beside the globe. Your beam uses the submitted compass bearing and pitch.
The ideal dig is the straight chord to the target. For an ideal launch the
terrain-aware flight planner searches for a loft and pull that match the
target route; the card names a stronger launcher when one was needed.
If it cannot solve the loft, the target bearing still shows without an
invented pitch. The miss-distance line stays at least 16 px at default text
size after it collapses into the results layout.

Lobby gags can begin after 12–20 seconds of uninterrupted idle time, then
wait longer between acts. The opening round stays clean in a normal match.
On later scheduled rounds the replay can switch to a ready, smaller gag if
the preferred one has not loaded or is too expensive to render. If neither
is ready the replay continues without waiting. That skipped act does not
count as used. When downloads are disabled, late or blocked, eligible flights have
a built-in pocket-map act available once per match with no added asset downloads.
Reduced motion still suppresses gag animation.

On eligible untimed solo flight rounds, **Vacation** can replace the large
launch button. The actual Launch stays reachable. Vacation opens a short
animated postcard without changing the aim, pull, score, or timer.

In the Shotbook, **Get free points** opens a small vending counter. The gopher
turns the crank and counts three traffic cones. Nothing changes in the player
record or the ranking table.

**Your progress** on final standings compares the shot total with the median and best of your
previous games with matching play and scoring settings. The line graph shows all comparable games and uses only
completed games stored on this device, using the official points from standings, including
appeals and any podium point transfers. The first comparable game becomes the starting point.

**Appeal my score** opens a repeatable courtroom on round results and final
standings. Each hearing takes at least 16 seconds. Give the judge a cookie to
earn one real match point, even above 5,000; a claim that the game glitched earns nothing. Each appellant sees their own costumed gopher
before the judge; other players watch the ongoing hearing. The camera cuts to
the appellant’s celebration or disappointment after the ruling. While another player has an
open hearing, the standings show **Watch [name]’s appeal**, which jumps to the live moment. The next round
waits for all filed cases, then starts a fresh countdown so anyone can
appeal again. After the last verdict, the first player to choose Continue or Appeal again
decides what the room does. The courtroom has its own mute control, and its bonus never
changes the measured shot or accuracy rating.

**Sudden death round** is a local soccer shootout gag for a player behind the
unique match winner. The shootout keeps that player behind and does not
change the recorded standings.

A rare, very wide miss can trigger a 3D parade in the actual landing scene,
only when its photographic panorama is already visible. If a nearby photo
isn’t available, the game can use its terrain-matched real photograph;
procedural scenery alone never triggers the parade. Its
fanfare lasts 5.35 seconds before the scratch, followed by a rotating sign with
the real miss and the band leaving. The landing holds for 10.1 replay seconds
and then continues normally; players can skip at any time. The gag never
changes scoring, plays on a manual replay, or delays a cut when its cast is
unavailable.

Digs use their own underground acts (the tunnel work crew and wrong-turn
sign) and can also draw from the same terrain-matched endings as flights.
A land ending follows the pop-out and touchdown; an underwater ending joins
after the seabed breach. None changes the scored path, exit coordinates, or
mileage. The opening round and unscheduled rounds can still play clean.

## World, Cities, and Trivia courses

New lobbies use the updated Standard course. Standard and Cities rotate
through six continent pools before repeating a continent, and shuffle the
cities or landmarks inside each pool. The catalog adds 60 city locations,
including 17 in Africa and 18 in South America. Ordinary seeded selection
still discourages nearby rounds without forbidding them.

Choose **Trivia** under **Course**. The question is the only destination cue
while aiming; the map answer appears when the round is revealed. Trivia
does not preselect a sling based on the hidden distance. Questions and
coordinates are bundled for offline play. The app hides spoilers in normal
play; it does not claim to prevent someone inspecting client data.

The new world and city collections have separate course IDs so already
shared `world` and `cities` seed links, daily challenges, and saved rooms
keep their original courses.

## Animation Studio

Open **Animation Studio** from the game header, or add `?studio=1` to the
game URL. Choose any installed costume, launcher, and one of the four sets.
The Studio never starts a round or uses location, trajectories, or scoring:
its flights are animation previews, using an illustrative constant-gravity arc.

Launcher strength, pull power and elevation determine the peak. Low arcs stay
near the ground. Higher trajectories reach cloud decks and storms, and only
the highest flights climb into the upper atmosphere. Depending on the shot,
the descent passes a plane, birds, or treetops before ground or rooftop impact.
At the apex the path briefly holds while the gopher floats and the camera makes
a full turn. Translucent neon streams sample the same path as the gopher. Outside
the apex move, switch between Auto, Chase, Side, Front, and Wide. Pause, adjust
speed, or go full screen without changing the shot. A downward launch shows
surface entry, digging in a soil cutaway, and a pop-out and landing.

After an airborne replay, **Explore flight in 3D** opens the complete authored
route as a single diorama. Orbit, pan, or zoom to inspect the launch arc,
weather, high-altitude segment, and landing together. The overview samples
the same path as the played animation.

## Room links

The home URL opens a new random room. Visit `/ROOM-ID` to find or create that
room; custom IDs are case-insensitive and use letters, numbers, and hyphens.
The older `?room=ROOM-ID` invite format still works. Solo and Animation Studio
remain at `/solo` and `/studio`.

Edit your display name in the room. It saves as you type, appears in the roster
and on claimed costumes, and stays in this browser for future rooms.
A named room looks for a reachable host before creating a lobby; its state lives
in the host's browser, not in a persistent room database.

Use **Observer** in the bottom-left of the lobby stage to watch without a player
costume or shot controls. The observer seat shows the gopher wearing 3D glasses. Switching
back during a round puts you back in for the next round. Close the tab to leave.
The room code can be copied, and the sharing QR opens the room for another
player. **Copy a link** offers the room or the game homepage. **Share a link**
sends the room invite straight to the device's share sheet; browsers without
native sharing open the Copy chooser instead. The phone controller QR pairs a
separate phone with this display rather
than adding a player; keep the room open here while you aim and fire on the phone.

## 3D character picker

The multiplayer room landing page shows the turntable and live player roster
together, including a portrait for each claimed costume. The small portrait
sheet is rendered from the game models in wardrobe order (five columns). Click the room code to
copy it, or the link icon to choose what to copy. Spectators see everyone in
the room and have a separate observing seat. In
solo setup and Animation Studio, open **3D character picker**.

The room host accepts claims in order. Each claimed gopher shows its owner's
name near the pedestal; a taken outfit can still be previewed but not claimed.
If there are more active players than costumes, duplicates become available
automatically. Spectators do not count. When a round starts, players who
haven't chosen receive an open costume, and the room's picks carry into the
launch and replay.
Drag the turntable, use the arrow buttons or keys, or tap a figure to bring it
into the spotlight. The incoming gopher celebrates, the outgoing one sulks, and the
cast wobbles as the table turns. Tap the spotlighted gopher again to cycle
through a jump, a twist, and a roll. Each costume blinks on its own schedule.
Tap the clockwork attendant or its **SPIN** lever to start a full turn and land
on a different available costume. With keyboard focus on the turntable, press
**R** to pull the lever. Reduced motion chooses immediately without the full
turn. Scroll, pinch, or press **+** / **-** to zoom the stage, pan with
shift-drag, right-drag, or two fingers, and double-click or press **0** to
reset the view. In the lobby, the centered costume is selected automatically,
and costumes reserved by other players are skipped. Locked special gophers can
be centered without equipping them; **How to unlock** shows their achievement and
opens My Gopher. Returning to a
room restores the last available pick; new rooms prioritize recently played
costumes. If 3D is unavailable, the arrow buttons and **Random character**
still select a costume. The standalone picker keeps its confirmation button.

Backlog: rare, playful interactions between adjacent gophers, such as pulling
faces, squabbling, or tossing an acorn. Keep them idle-only and interruptible
so they never get in the way of choosing a character.

The airborne replay uses a spherical Earth beneath the camera, textured with
land relief and bathymetry from the bundled public-domain NOAA ETOPO1 grid.
Scored replays align the globe with the flight's latitude, longitude, and
bearing. Animation Studio uses an illustrative route for its chosen set.
Local launch scenery and the landing view stay in place at low altitude.
The visual clock gives the low-altitude climb and flybys more time without
changing the shot, total replay length, or landing. Regenerate the 63 KB
texture with `python3 scripts/generate-flight-earth.py` (NumPy and Pillow).

## First-run guide

The lobby opens the guide for new players. **I’ve got it** dismisses it without
requiring a match, and **How to play** reopens it. The welcome poster uses the
Classic rig on the same stage as its optional live wave. The orthographic
Pacific globe uses the game's public-domain NOAA ETOPO1 relief texture; its
solid arc and the optional dashed due-west comparison are computed on a sphere.

### Difficulty and aiming help

| Difficulty     | Compass                            | Aiming globe                                      |
| -------------- | ---------------------------------- | ------------------------------------------------- |
| Easy (default) | Heading, with optional Map or Both | Explore both places; optionally reveal the answer |
| Medium         | Heading, with optional Map or Both | Explore both places; no route reveal              |
| Hard           | Heading only                       | Off                                               |
| Expert         | Off                                | Off                                               |

When allowed, the globe icon sits above the compass. The globe marks the launch
point and target, including in photo-based rounds. On Easy, **Reveal optimal
path** draws a dotted shortest surface route and shows its initial bearing
and distance. It never moves the sling, takes a shot, changes scoring, or
pauses the turn timer.

In the lobby and in **Build a room**, choose **Both** (default), **Launch only**, or **Dig only**. **Compass** can be
allowed or turned off for the room. If left unchanged, it follows the difficulty preset. These rules
travel in the room link and apply to all players.

Open **Trivia** in the course picker to choose **Capitals**, **Landmarks**, **Natural Wonders**, **History**,
**Sports**, or **Arts & Culture** (107 questions each). **Mixed** draws from all 642 categorized questions. The selected pack
is part of the room link; original Trivia links still use the original 31-question pool.

Trivia clues use events, people, designs, or other identifying facts without naming the answer's
city, country, or region. Each round opens with the clue over the same scene you will aim in.
Tap **Start aiming** to skip the reading countdown, or wait and it advances automatically.
Longer questions get longer to read, without cutting into a room's aiming timer.

Trivia questions are read aloud when game audio is on. The speaker button uses the same remembered
game mute as the lobby. The clock uses the packaged clip's length plus two seconds. During those
last two seconds, **Replay question** gives the whole room another full reading window and preserves
the aiming allowance. Audio still respects each player's own mute setting. Replay is unavailable
after a player has fired; skipping ahead to aim doesn't stop other players from requesting a replay.

The clips are synthesized locally with Kokoro v1.0 `am_fenrir` and Jerry’s approved cartoon voice processing
([model and license](https://huggingface.co/hexgrad/Kokoro-82M)). No model or voice API is shipped.
The player fetches only the current MP3 when unmuted. The original recordings are preserved.
Newly authored clues and answers without recordings use the device's English speaking voice and
a word-count reading budget. After the shot replay, the answer card shows a real, attributed
Wikimedia Commons photograph, the exact target globe, coordinates, and a fun fact. The photograph
is fetched only after reveal and cached locally for subsequent offline visits; if it is unavailable,
the globe and written answer remain usable. No photo loading blocks shot results.
The shot-results button shows when the card will advance; replay restarts both narration and its countdown. To regenerate edited questions, install `kokoro-onnx` and FFmpeg with the `rubberband` filter, download the local
[ONNX model and voice files](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0),
and run:

```sh
node scripts/trivia-narration-input.mjs > /tmp/trivia-questions.json
python scripts/build-trivia-narration.py --questions /tmp/trivia-questions.json \
  --model /path/to/kokoro-v1.0.int8.onnx --voices /path/to/voices-v1.0.bin
```

To regenerate the answer clips separately, use `node scripts/trivia-narration-input.mjs --answers`
as the input and pass `--manifest apps/web/src/triviaAnswerNarration.json` to the same renderer.
Both banks share the on-demand MP3 directory.

**Robin Hood on the standings.** Once per match, after everyone has taken a shot in the round and only with a runaway lead, Robin Hood can take one or two points per opponent from the winner and hand those points to the other shooters. Spectators are excluded. The transfer spends at most 5% of the gap, leaves shot accuracy untouched, and appears in the real match totals. The standings animation can be skipped without affecting the points or the room.

**Sabotage in a casual multiplayer room.** Fire a shot to get an item on nonfinal round standings. Tap it and choose an avatar. Each sender can use one item and each target can receive one prank for the following round. The recipient sees the sender on their replay and standings. Beam Noodles and Wet Cement alter the 3D presentation, while Goose Inspector stamps QUESTIONABLE on the live stage before aiming, then replaces the first flight replay with a spectacular 3D equipment failure; every shot still counts as fired and rewatching it shows the real trajectory. A compact receipt on the Goose clip confirms the actual points from the room’s recorded shot. These never change aim, score, clocks, or round readiness.

In solo play these gags can surprise you without a sender: roughly one match in four draws one gag for one round. A shared selection keeps each daily challenge the same for every player. Pranks sent by actual players credit their sender.

Coffee Break and Teddy Copilot can appear in the same next-round item slot as the pranks. They’re little 3D gifts with no gameplay effect. With Teddy Copilot, the gopher cradles the plush on the launch rig, through the real replay and landing, and when rewatching that shot. The replay names the sender when another player sent one; solo surprises have no sender.

In rooms that start with the Gag-o-Gram picker, a small package icon floats on the round podium. Players can choose from the prank and charm icons, pick a recipient, and spend their one delivery for the round. Older rooms keep their original assigned-item rule.

When Robin Hood raids the round or final standings, he enters the existing 3D
podium, lifts the leader’s purse and sends coin hand-offs to the podium gophers.
Coins for players below the podium go into the wings. There is no cutaway scene.
The receipt shows the actual transfer even with reduced motion or without WebGL.
The gag uses the room’s recorded transfer; it does not change player scores or
delay the ordinary round-advance countdown.

## Replay video export

**Download video** on a personal round's results opens a local recording job. It reuses the
actual 3D renderer and the resolved shot's replay, including its scenery credits. No recorder
runs during ordinary play, and preparing a clip does not change score or round readiness.
The preview can be saved as MP4 or WebM, depending on the browser's encoder. It includes
the 3D animation only, with no microphone, room voice, or screen capture. The phone's built-in
screen recorder is the option for capturing the entire aiming and launch interface.

## Share a full game

From the last round or **Final standings**, use the chain-link icon to send a playable challenge
with all the rounds you played and your official total. Choose **Final shot** to send just that shot. The dialog offers
native sharing, a copyable link, a collapsible QR code, and the read-only recap
when available. The recipient can play on their own schedule, review each
shot, compare totals, and forward the same course with their result added.
The per-shot share icon still opens the original one-shot challenge.

A challenge reuses the original ordered destinations, bundled trivia clues,
aiming aids, shot mode and scoring rules. It plays those rounds locally, not
as a live or timed multiplayer room. For location-based rounds, players can use
their own location or a public fallback; exact coordinates and recorded aim
never travel in a challenge link. Courses that require an unbundled place or
question are not offered as challenges. Shared scores are informal benchmarks,
not independently verified competition results.
