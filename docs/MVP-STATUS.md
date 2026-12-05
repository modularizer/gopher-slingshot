# MVP readiness and verification

This is a **playable alpha**, not a production release.

## Current real-aiming playtest build

On main: preset, geolocated and virtual launch origins; an offline terrain map
pin; shared or per-player room origins; optional location from the paired
phone; screen-axis motion input and known-bearing correction; scored cinematic
replay for landed flights using engine samples. The previous solo and room
flows are still available with manual aiming.

Remaining acceptance is real hardware and deployment: iPhone Safari and Android
Chrome permissions and compass accuracy, actual QR pairing on separate
devices/networks, location denial and offline use from the hosted build, and a
full match with each. Browser tests use synthetic sensor fixes and simulated
room transport; they do not establish aiming accuracy or broker reliability.

## Implemented in the repository

- Static React/Vite web frontend, GitHub Pages build, versioned precache service worker and PWA manifest.
- About 700 bundled places in 19 catalogs and 21 collections (world landmarks, ancient sites, castles, towers, bridges, mountains, lakes, parks, beaches, vacations, theme parks, university libraries, baseball/football/soccer stadiums, US state capitols, parliaments, capital cities), with seeded course shuffling, `?seed=` course links, `?solo=1` offline rooms and `/daily-N` daily challenges, shareable `/recap` result pages, and lobby settings for how much of each destination and origin is shown (including a guess-from-a-picture mode).
- Five launchers with distinct tunnel ranges and upward flight speeds.
- A tactile SVG slingshot (mouse/touch drag to pull and release), plus accessible slider/button fallback.
- Live target-independent range/tunnel distance while aiming in solo and multiplayer, computed from
  the exact raw physical shot and the same frozen environment used for firing.
- Multi-round solo sessions with target bearing hidden during aiming, results, totals and local history.
- Optional browser orientation input and manual reference-bearing calibration (experimental).
- WGS84 coordinates, deterministic underground chords with surface exits, central-gravity RK4 flight,
  ellipsoid/terrain intersection, surface miss distances and explicit no-landing statuses.
- Time-stamped trajectory samples with ECEF velocity, Hermite arbitrary-time queries, impact events
  with speed/incidence, and explicit `timed-out` versus `escaped` classification.
- Bundled NOAA ETOPO1 terrain (0.5° global, 1′ Grand Canyon/Everest patches), sea-level policy and
  terrain-aware launch/landing heights.
- US Standard Atmosphere 1976 density and launcher ballistic-coefficient drag, with a frozen ECEF
  wind-field seam and constant/still-air adapters. Winds are not exposed in the UI.
- Configurable angular tolerance with raw and adjusted time-resolved shots and score breakdown.
- Animated rotatable globe, underground cutaway and 2D geographic coordinate view.
- Casual RTChat-based WebRTC host rooms with friendly codes and invite links, guest readiness,
  spectator role, host-controlled rounds, blind/live reveal, standings and rematches.
- Locally hosted, pinned RTChat bundle with MIT attribution. Removed RTChat's debug monkeypatch
  of the browser camera/microphone API; remote MQTT broker remains an untrusted rendezvous service.
- No application backend is needed for solo play. Multiplayer needs broker and peer connectivity.

## Automated verification completed

- GitHub Actions quality gate on the integration branch: **passed**.
- Frozen `pnpm install --frozen-lockfile`: passed.
- Prettier, type-aware ESLint, strict TypeScript, policy checks and production Vite build: passed.
- Unit tests cover WGS84 geometry, temporal trajectories, terrain, drag, wind, tolerance and the
  room reducer; exact count and coverage are recorded in the task/session evidence for this change.
- Bundled terrain data is verified against real Everest and Grand Canyon relief and an Everest
  terrain landing.
- Production build generated a versioned offline cache containing four application assets.
- Verified core code was merged in [pull request #5](https://github.com/modularizer/gopher-slingshot/pull/5).
- Headless Chrome completed five solo rounds, verified saved history and reloaded offline with
  networking disabled. Browser smoke and its strict CI gate passed in
  [pull request #6](https://github.com/modularizer/gopher-slingshot/pull/6).
- Chrome verified the actual slingshot mouse drag-and-release interaction launches a shot,
  not merely the fallback Launch button. Regression coverage was merged in
  [pull request #8](https://github.com/modularizer/gopher-slingshot/pull/8).
- A live MQTT broker handshake and a two-tab WebRTC room passed in GitHub Actions, including
  guest join, blind reveal confidentiality and synchronized first-round results. The opt-in
  integration test was merged in [pull request #7](https://github.com/modularizer/gopher-slingshot/pull/7).

These checks **do not prove iOS/Android behavior or a real two-device multiplayer session**.

## Remaining MVP release blockers

1. **Mobile/browser acceptance:** The five-round headless-Chrome path is verified. Still test
   real touch devices, accessibility, reduced motion, screen sizes and calibration permissions.
2. **Mobile offline acceptance:** Headless Chrome offline reload is verified. Still install the PWA
   on Android and iPhone, disable the network, reload and validate update/history recovery.
3. **Sensor verification:** Test iOS Safari/PWA and Android orientation permission, reference
   calibration, drift and actual aiming accuracy. Current orientation handling is provisional.
4. **Peer networking acceptance:** Same-host two-tab WebRTC and blind reveal passed in Chrome.
   Still test two separate physical devices/networks, spectators, timeouts, reconnects,
   host departure and degraded signaling/TURN paths.
5. **Pairing:** A QR pairs a phone to a display without another room seat. A full match over
   this path is still required on actual devices/networks.
6. **Security hardening:** Room host is trusted for casual play; the RTChat peer identity
   is not strong enough for ranked or sensitive multiplayer. Validate protocol flood limits
   and abuse controls before public matchmaking.
7. **Hosting:** GitHub Pages workflow is configured but no publicly reachable deployment
   is confirmed. The private repository has deliberately not been made public.
8. **Polish:** Playtest drag/terrain tuning, improve character expressions and movement, and
   validate launcher ranges and landing outcomes against real-world relief.

The game is now a browser-verified **solo and casual-peer alpha**, but not a fully verified
multiplayer MVP until real-device, two-network and controller/display-pairing checks pass.

## Scope decisions

Full-resolution global terrain, tree/building colliders and active winds, public matchmaking,
server-side ranking, arbitrary first-person environments, user-made collections and optional
geotagged-location imports remain deferred. A coarse bundled relief model and a still-air/drag
environment are implemented; they are not a global high-resolution DEM or weather simulation.
Automatic location-history import is strictly opt-in research only, not part of MVP.
