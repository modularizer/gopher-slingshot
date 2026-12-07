# Onboarding browser checks

The regular browser smoke covers playing a match, the last-round transition, and offline reload.
The optional onboarding audit starts each case in a fresh browser profile instead. It checks the
first-run guide and its persistence, join controls, preset lobby, course choice, and permission
recovery across seven viewport sizes (including 320 px and phone landscape).

## Run locally

Start the built app, then run the audit with Playwright installed. To keep this tool out of the app
and not change the workspace's dependency lockfile, you can install it into a temporary directory:

```sh
qa="$(mktemp -d)"
npm install --prefix "$qa" playwright
"$qa/node_modules/.bin/playwright" install chromium firefox webkit
GAME_URL=http://localhost:4173/ PLAYWRIGHT_MODULE="$qa/node_modules/playwright/index.mjs" \
  node scripts/smoke-onboarding.mjs
```

Set `ENGINES=chromium,webkit` to pick engines, `CASE='layout|GPS'` to filter, or
`SCREENSHOTS=/tmp/gopher-qa` to save viewport captures. An external Chromium can be selected via
`CHROME_BIN`. On Linux, the browser engines may need additional system libraries.

These are real browser engines, not physical devices. Permission outcomes and sensor readings
are stubbed, so no prompts or device sharing are needed to reproduce these transitions.
Native prompts, installed PWA behavior, camera/gyro hardware, sleep/resume, real-device GPU
pressure, and multi-device transport still need a device pass.

## Launch modes

New games default to **From here** on phones and **City to city** on desktops, even when a
desktop window is narrow. **Launch from** is a room rule; **Aim with** is a local control
choice. Capable phones default to **Point my phone** for either origin, while desktops and
devices without motion use drag automatically and do not show the aim row. An explicit aim
choice is saved on the device and never changes an invite URL or room settings. Dragging from your own
location needs only GPS. Phone motion in a city room needs no GPS or camera.

Chromium with mocked iOS permissions verified both combinations and the active-round
compass switch. Switching from drag to motion and back prompted for motion only once,
stayed in the same document, and kept the loaded heading, elevation and distance. Launching
from a synthetic GPS fix near Times Square rendered the credited nearby real panorama.
Holding that real photo request open still let the bundled panorama and 3D compass render.
These checks did not exercise real phone sensors or native OS prompts.

## Fault-injection follow-up

The 360 px Chromium preset-room run with a simulated 4× slower CPU, 1.6 Mbps download,
and 150 ms latency reached an interactive lobby in about 2.4 seconds and the aim UI in
about 4.8 seconds. This is one test machine, not a timing guarantee. Blocking WebGL,
GLBs, and launch panoramas still let both Android- and iPhone-shaped profiles load a
shot using the fallback art. Blocking the tab-storage API used to leave direct room
links stuck on “Opening the game…”; the direct-invite case now checks that getting into
a room and aiming works without it. Reload recovery still requires browser storage.

Blocking the external MQTT script leaves a local room shell but stops multiplayer
discovery. The room shows that it is offline and can be retried. This is not evidence
that the broker is unreliable; it identifies an external dependency needed by a fresh
multiplayer load. Real OS installation and physical sensor tests remain separate.

A split static deployment also reproduced a misleading PWA update result: newer
online HTML plus the previous service worker used to say the installed update was
ready even though the old shell still reopened. The repair page now checks that the
active worker can deliver the advertised build. Coherent upgrade and reopening the
same cached room offline both passed.
