# Mobile loading and rendering

A room link shows the responsive wardrobe poster and unlocks its navigation
before starting WebGL. While the room connects, players can edit their name and
pick a costume; starting the game still waits for the live room. The launcher,
score/replay code, terrain and optional imagery are split out of the entry
script. The service worker starts its first offline install after the page's
initial load and queues the static files at low priority.

The wardrobe upgrades the spotlight, then adjacent seats, with one detailed
load in flight. It holds at most five detailed rigs on compact screens and
seven on desktop; remaining seats retain silhouettes. On compact screens the
wardrobe shares the starter body (about 274 KiB) and adds the selected costume
layers instead of downloading the desktop body. Data Saver, slow network hints
and measured staging time can keep the picker lightweight.

The round queue warms the known first-round scenery before later rounds,
pauses for wardrobe input and hidden tabs, and never runs during aim. On 3G it
only warms the first round. The lobby warms the small starter rig, not the
full-detail Classic body.

The first aiming frame reuses the lobby's parsed starter body and costume
when present. It doesn't wait for the full rig or for imagery to settle.
On a fast connection the full rig starts loading after that frame and swaps
into the same stage after an active drag ends, without resetting the shot.
Replay continues to use the full authored animations when available.

A high-density compact screen is capped at 1.25 device pixels per CSS pixel
for the main aim view, with a smaller independent GPU buffer for the inset. The
quality budget falls under sustained frame pressure. Idle and offscreen views
stop drawing until motion, animation or an explicit update needs a new frame.

Between rounds there is no document navigation. After the current review
settles, capable desktop devices keep one prepared, inert canvas for the next
committed origin, launcher and costume. It paints on demand, does not run an
idle animation loop, and only begins a full-detail upgrade once visible. The
same canvas becomes interactive on round advance. Compact, low-memory, and
slow-link devices warm asset bytes instead of allocating a second canvas.
The first round warms shared assets in the lobby; its exact target and
launcher are not committed until the match starts.

## Reproduce the cold-room benchmark

Build the production app with Git LFS assets present and serve the output with
Vite preview. Then use Chromium and an externally installed Playwright module:

```sh
npm install --prefix /tmp/gopher-bench playwright
/tmp/gopher-bench/node_modules/.bin/playwright install chromium
PLAYWRIGHT_MODULE=/tmp/gopher-bench/node_modules/playwright/index.mjs \
  node scripts/benchmark-lobby.mjs http://127.0.0.1:4173/ 3
```

The benchmark opens a cold room in a new browser context each time, exercises
the picker, starts the game after the first 3D frame, then waits for rendered aim.
It blocks third-party requests and emulates a 390×844 phone, 4× CPU slowdown,
100 ms latency, and 4.1 Mbps download throughput. Report medians and do not
treat software-rendered Chromium timings as physical-phone measurements.

### Measurements

Medians of three cold loads per build, using the scripted profile above. The
baseline was `e64ec96`. These timings include the default 2D-to-3D transition
and start the round as soon as the 3D lobby appears.

| Measurement                     |  Before |   After |
| ------------------------------- | ------: | ------: |
| Gzipped entry JavaScript        |  624 KB |  129 KB |
| Room link → usable picker       |  2.23 s |  0.72 s |
| Room link → first 3D frame      |  3.41 s |  3.19 s |
| Start click → first 3D aim view |  6.54 s |  6.64 s |
| Room link → first 3D aim view   | 10.68 s | 11.10 s |

These are the original staged-lobby results, before starter-first aim. That
pass didn't materially speed up round one because aiming still waited for the
full-detail Classic body (about 14 MB). In starter-first aim a test can hold
that asset's response and confirm that a shot can still be submitted. Offline,
the installed starter rig remains usable without a full-model download.

In a separate Chromium rendering check at 3× device density the inset used
a 160×107 GPU buffer for its 195×130 CSS area, with no multisampling.
The settled view drew no frames during an 800 ms sample and redrew when it
returned onscreen.

### Starter-first aim follow-up

With the same emulated mobile profile and three cold visits, the median
**Start → usable aim** fell from 6.64 s to 1.98 s. **Room link → usable aim**
fell from 11.10 s to 6.19 s. The controlled request test held the full Classic
response: the installed starter rig was used without another download and a
shot could be pulled back and submitted before the full response arrived.
On a capable desktop Chromium profile, round two displayed the same canvas
that had rendered its hidden preview; the document navigation count stayed
at one.
