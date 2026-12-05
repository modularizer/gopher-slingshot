# Product specification

## Vision

Gopher Slingshot teaches intuitive geography through a physical aiming game. A destination such as Beijing is named; the player chooses a launcher, points their phone in the real direction they believe the destination lies, pulls the gopher back and releases. Downward shots tunnel through Earth; upward shots fly under a configurable gravity model. The normal phone screen is the slingshot itself, not a map or a compass answer key. The reveal is a delightful animation followed by precise geographic feedback. A game should be easy to join and fun to watch even for nonplayers.

## First playable scope

- Installable responsive React PWA on iOS Safari, Android and desktop; no native distribution requirement. Offline solo with bundled target catalog, simplified Earth assets, saved settings and manual origin fallback. No login required.
- Location permission optional; real origin or arbitrary virtual latitude/longitude, optional height. Manual map selection; do not conflate actual and virtual coordinates.
- Physical phone aiming with sensor permission, calibration, quality feedback and clear fallback. Desktop mouse/keyboard fallback uses the same launch intent; immersive street-level scene is not required.
- Four or five launchers minimum: proposed Twig, Pocket, Field, Heavy, Planetary. Different maximum energy/range and pull resolution, not merely cosmetic. Exact scales and curves are playtest settings, not hardcoded facts.
- Pull and release, upward/downward shot classification, deterministic trajectory, landing, miss distance, angular feedback, configurable scoring and sensor tolerance. Support local and global targets; allow 2D map mode and 3D mode via settings as they mature.
- Fun gopher character selection (cosmetic), launch animation, globe/cutaway, results overlay, standings, next round.
- Guest room creation and join by friendly code or link; host settings and ready state; blind or live reveal; peer multiplayer, spectators, join/leave/reconnect; QR controller/display pairing.
- Persistent local player identity and history; basic solo and room results. Optional cloud persistence must not be a dependency.

## Future scope, deliberately not mandatory now

Matchmaking, ranked competition and daily leaderboards (shared daily courses exist), lifetime/best-N statistics, cross-device account recovery, server-authoritative games and PostgreSQL sync. Curated first-person 3D launch locations (five to ten initially), arbitrary street-level scenery only if licensed and feasible, headset VR, physical slingshot controllers, terrain collisions, wind/drag, altitude-dependent launch speed, landing-angle and velocity challenges, physical tabletop or arcade product.

## Settings

Expose round count, target pool, allowed origins/input types, launcher ranges, gravity/trajectory model, scoring curve/weights, heading/elevation tolerance, reveal timing and animation presentation. Defaults are provisional; five rounds and 0–5000 per round are reasonable starting points. Never lock undecided scoring weights into architecture. Allow a host to choose blind vs live reveal independently of whether friends are colocated. Ranked rules must be standardized, versioned and distinct from casual customization.

## Acceptance journey

A guest opens the site, can create a room or enter a friendly code, chooses a gopher, calibrates if needed, sets ready, and plays. A laptop can display a QR to pair the same player's phone; a spectator can watch without taking a slot. Everyone can leave/rejoin without blocking a round. At reveal, the user sees entertaining motion and truthful paths, actual/adjusted landing, error and scores. After a game, return to the same room for a rematch. A solo user can do the equivalent without a network after initial installation.
