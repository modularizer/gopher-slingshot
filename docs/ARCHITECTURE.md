# Architecture and dependency rules

## Static-first, not server-dependent

Deploy the web application as static assets over HTTPS. The browser owns a local game runtime. A peer host runs the same runtime; an optional Node/Postgres service can run it later. Network and storage are replaceable ports, not prerequisites. A service worker caches the app shell, bundled target catalog, local globe and gopher assets; satellite imagery is optional and may not be cacheable under its license. Offline calibration must have a manual reference fallback. Do not claim first-ever offline load works before installation.

## Proposed workspace

- packages/engine: pure TypeScript domain, geometry, physics, scoring, game state transitions, settings validation. No DOM, Node, React, DB, network, wall clock, random globals or filesystem.
- packages/controllers: adapters for orientation sensors, pointer/keyboard and future hardware; calibration and normalized launch intents.
- packages/session: commands, events, authoritative state, lifecycle, transport and persistence ports. Depends on engine; no specific broker or DB.
- packages/transport-peer: PLAT/Browserver/RTChat integration, isolated from engine. Local in-process adapter needs no network.
- packages/storage-browser: IndexedDB, migrations, import/export, optional sync adapter.
- packages/rendering: Three.js or equivalent; trajectory visualization and animation, no scoring authority.
- apps/web: React/Vite PWA, routing, accessibility, composition, settings and controller/display UX.
- apps/server (future): optional Node service, PostgreSQL, authentication, public directory and ranked authority; never imported by web or engine.

Start with engine and web shell only, add packages when their real implementation lands. Avoid empty abstraction forests. Public package exports are the only cross-package import paths. Internal helpers can use relative imports within a package; no cross-package relative imports or deep imports. Dependency arrows point inward toward pure contracts. Enforce boundaries in tooling and test them.

## Execution

Controller produces calibrated true-north azimuth, elevation, normalized pull and release. Origin provider independently supplies WGS84 location and height. Session validates the intent against game rules and resolves launcher characteristics. Engine produces immutable result with trajectory samples, landing status and score. Renderer consumes result and never decides the score. Storage persists events/results; transport distributes authorized projections. Same shot and versioned configuration must produce equivalent output in browser and Node within specified numeric tolerance. Use explicit seed and time inputs where needed; no implicit time/randomness.

## Ports and authority

Define interfaces only when exercised by at least one real adapter. Commands carry IDs and expected game/round revision; events carry monotonic authority sequence and schema version. Local and peer sessions share the reducer and command validation. Optional remote server implements the same command surface. Client prediction is presentation only; host/server validates and publishes authoritative results. No direct DB calls from UI components.

## Data evolution

Separate stable room identity from game instances; device connections from players; controllers from displays; raw measurement from resolved shot. Version settings, physics, protocol, storage and target datasets independently. Avoid speculative SQL migrations until a backend is justified; use logical contracts in DATA. Add migration fixtures once persisted user data exists. Do not introduce backwards-compatibility branches for nonexistent releases.

## Technology choices

React DOM + Vite, TypeScript strict, pnpm workspaces, Vitest, ESLint, Prettier, Husky, CI. Three.js/React Three Fiber and MapLibre are candidates, not forced dependencies before prototypes. Evaluate PLAT at the networking spike; no duplicate transport implementation. Python/NumPy may validate numerical results offline but cannot become required for the browser game. Rust/WASM only if profiling justifies it.
