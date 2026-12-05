# Decisions and prior art

## Accepted

- Static-first offline solo; optional backend only. Shared deterministic TypeScript engine.
- React DOM PWA, Node-compatible shared code, pnpm workspace. Native iOS distribution not required.
- Rooms distinct from games; device roles distinct from players; QR pairing, spectators and mid-game join/leave are first-class.
- WGS84 ellipsoid, separate origin/controller/launch parameters, configurable models and scoring, immutable raw/adjusted results.
- Time-stamped trajectory samples with ECEF velocity are the replay contract; cubic Hermite interpolation answers arbitrary-time state queries. Impact events are separate from landing status.
- Terrain uses a locally bundled NOAA ETOPO1 0.5° global heightfield with 1′ Grand Canyon/Everest patches. No remote elevation lookup. Full-resolution global DEMs and tree/building colliders remain future adapters, not fake heightfield features.
- Standard-atmosphere drag is enabled through a launcher ballistic coefficient; wind remains a frozen ECEF provider seam with no UI yet.
- Aim previews use the raw physical shot with a placeholder target, not a duplicate range formula or target-bearing hint; flights show surface range and tunnels show path length.
- Multiplayer early; inspect and reuse existing peer networking rather than reinventing it.

## Reference repositories inspected at documentation level

- [Browserver README](https://github.com/modularizer/browserver/blob/master/README.md) and contributor docs: static React/Vite browser-hosted runtime, PLAT owns css://, MQTT/STUN/WebRTC and trust. Reuse runtime/transport capability, not IDE chrome.
- [PLAT README](https://github.com/modularizer/plat/blob/master/README.md) and TypeScript README: method-centric transport-independent interfaces and browser-hosted servers. Evaluate current published package/API before adopting.
- [RTChat README](https://github.com/modularizer/rtchat/blob/master/README.md): MQTT-signaled WebRTC, dependency injection, RSA-PSS identity; explicitly warns of public metadata exposure. Security hardening required before reuse in public play.
- [Pygforge contributor contract](https://github.com/modularizer/pygforge/blob/main/AGENTS.md) and pyproject: strict policy, file budgets, coverage and evidence.
- [dbug engineering guidelines](https://github.com/modularizer/dbug/blob/master/docs/engineering-guidelines.md), contributor docs and package.json: pnpm, typed lint, hooks, one quality gate, pure services, URL state, root-cause fixes.

This is a documentation review, not an implementation audit. Networking source/API compatibility, actual package releases and security behavior remain to be verified.

## Open decisions

- PLAT dependency vs narrow reuse adapter: prototype actual peer connection, inspect source and package exports, measure bundle/runtime cost, document choice. Do not assume a separate MQTT project name; RTChat is confirmed prior art.
- Exact launcher scales, scoring curve, tolerance bounds, gravity/arc model and round defaults: tune after sensor and playtest evidence.
- Map/imagery provider, offline assets and licensing; renderer selection after prototype.
- Host migration protocol and persistence; no promise of permanent peer-only discovery.
- Optional PostgreSQL deployment, authentication, public directory, ranked anti-cheat and daily scoring/eligibility: deferred. Daily courses themselves are decided: a client-only function of the UTC date and challenge number (`/daily-N`), unranked.
- Physical controller protocol, first-person locations, full-resolution global terrain, tree/building colliders, active weather, VR: deferred; preserve extension seams.

## Destination pictures (open)

`pano` place display needs an image of any of ~700 destinations, and only four panoramas are bundled (the launch spots). Reversible default: reuse the existing nearby-panorama lookup (bundled, saved, or live Mapillary where enabled with a build-time public token), fall back to an Esri aerial tile (the same optional online imagery the calibration map uses), and fall back to showing the name when neither loads, so offline play is never blocked. The destination is a public catalog place and only the current round is looked up. Open: bundle a licensed panorama set for the most-played collections, and decide whether an aerial tile counts as fair for guessing.

## Shared recaps (decided, unranked)

A recap link carries raw shots, not scores, and the page recomputes. That makes a claimed score impossible to forge without the shots, but anyone can still share shots they invented, so a recap proves "these shots score this", not that a person played them. Not for leaderboards.

## Course seeds and catalog versions (open)

A course seed names a course only for the catalog build that produced it: adding, removing or moving a place, or reordering a collection, changes what an old `?seed=` link or past `?date=` daily plays. Reversible default: accept that, keep the daily pool append-only, and do not claim stable history. If links must outlive catalog edits, add a catalog version to the link (and keep old catalogs) before any leaderboard relies on it.

## Calibration map imagery (open)

The calibration map loads Esri World Imagery tiles from `server.arcgisonline.com`, only while the dialog is open, with attribution shown. It is optional online help, not required for offline play. Reversible default; confirm the provider's terms for a public release or swap the URL in `slippyMap.ts`.
