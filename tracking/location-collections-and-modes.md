# Location collections and game modes

Status: Planned. Keep MVP scope focused on playable offline gameplay. These tasks must not block core physics, aiming, or multiplayer.

## Task 1 — Location-set domain model (MVP architecture)

- Define a reusable location collection with ID, title, description, visibility, ownership (optional for offline guests), and ordered or unordered entries.
- Each entry stores stable geographic coordinates, optional elevation and label, plus provenance (preset, map selection, address search, import).
- Keep location sets independent of rooms, game sessions, input devices, physics and display modes.
- Define how game rules reference a collection and choose a location per game, round or shot.
- Support offline/local persistence; server synchronization remains optional.
- Acceptance: preset and user-created collections can feed the same game-rule interface without backend dependencies.

## Task 2 — Curated game modes (MVP or next iteration)

- Define built-in collections such as Worldwide, United States, Stadiums and World Wonders.
- Make modes data-driven, not hard-coded in physics or scoring.
- Specify whether a mode chooses launch locations, targets or both; make that explicit in UX and rules.
- Acceptance: adding a collection does not require modifying the physics engine.

## Task 3 — Manual location selection UX (post-core MVP)

- Provide a map picker and address/place search to choose favorite places.
- Support selection before a game and, when rules permit, before each shot.
- Let users name, edit, reorder, remove and save collections; show map previews and validate coordinates.
- Make location selection work with virtual GPS mode and desktop play.
- Acceptance: users can build a collection entirely manually and play from it without an account.

## Task 4 — Sharing and privacy (later)

- Allow explicit export/import or sharing of chosen collections; private by default.
- Preview exact locations before sharing and warn that sensitive coordinates may reveal homes or routines.
- Never automatically publish favorites, imported locations or location history.
- Acceptance: local collections remain private unless a user deliberately shares them.

## Task 5 — Optional automatic discovery/import (future research only; NOT MVP)

- Investigate opt-in, local-first imports of geotagged photos and user-provided location-history exports; investigate service integrations only if supported and permissioned.
- Do not assume Google Maps, Instagram or operating systems expose historical location data through an API.
- Require clear consent, preview and selective approval; avoid uploading raw location history, and provide deletion controls.
- Evaluate privacy risks, including reidentification even without names.
- No implementation commitment or dependency on this task for earlier milestones.

## Engineering guardrails

- No geolocation permissions for manual map/address selection.
- Treat real-world player position, virtual launch origin, collection membership and actual shot parameters as separate concepts.
- Keep collection selection deterministic/testable and avoid backend-only dependencies.
- Do not add tracking, scraping or automatic import to MVP.
