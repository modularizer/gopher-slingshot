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
desktop window is narrow. The mode above Course is a room rule, not a viewport setting. Existing
invites retain the room’s launch-origin path. A phone can choose **City to city** before granting
permissions for a new game; a city invite on a phone starts with manual aiming and never requests
GPS, motion, or camera. **From here** still requires location for `/me/` and `/each/` as before.

The two new onboarding scenarios passed in Chromium with mocked iOS permission and sensor inputs.
They verified the desktop and phone defaults, switching before setup, and starting a city-to-city
round on a phone without requesting any of those permissions. This is not a physical sensor test.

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
