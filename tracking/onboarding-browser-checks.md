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

## Known gaps reproduced

- A phone exposes its orientation API but never delivers valid readings: a preset lobby stays
  blocked and the manual aim path is not offered.
- Denying motion permission in the iOS-shaped path also leaves a preset lobby gated.
- Keep real location required for `/me/` and `/each/`. Recovering from missing motion in a preset
  room should not silently substitute a location or bypass that policy.

These are recorded as `BUG` results so the audit can still surface unrelated regressions. App
assertion failures are reported as `FAIL`. Engines that cannot run on the host are reported separately.
