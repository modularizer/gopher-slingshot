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
only warms the first round. Low-bandwidth or compact profiles do not prefetch
the full-detail Classic model. That model is still used on the launch and
replay screens.

A high-density compact screen is capped at 1.25 device pixels per CSS pixel
for the main aim view, with a smaller independent GPU buffer for the inset. The
quality budget falls under sustained frame pressure. Idle and offscreen views
stop drawing until motion, animation or an explicit update needs a new frame.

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

The fast lobby does not make round one faster. The first launch still has to
load the full-detail Classic body (about 14 MB); the new wardrobe never pulls
that body ahead of a compact player's first round. Offline, if the full mesh
isn't cached, the launch scene can use the installed starter rig instead.

In a separate Chromium rendering check at 3× device density the inset used
a 160×107 GPU buffer for its 195×130 CSS area, with no multisampling.
The settled view drew no frames during an 800 ms sample and redrew when it
returned onscreen.
