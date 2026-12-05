# Multiplayer, pairing and trust

## Room lifecycle

Room has stable ID and memorable case-insensitive alias (e.g. GREEN-LLAMA); URL and join input resolve the same room. Separate room from games and rounds. Room may persist locally or in future server directory; a peer room is discoverable only while a host or directory is reachable. Do not promise permanent global discovery without infrastructure. Avoid collisions using high-entropy underlying IDs; friendly names are not credentials.

Players have stable guest IDs and display names; devices have separate IDs and roles (controller, display, standalone, spectator). A player may have multiple devices. Pair via QR with short-lived one-time secret, scoped to player and room, confirmed by host/player. Never place durable credentials in share URLs. Pairing must not create a duplicate player. Spectators receive only authorized public state.

Host starts a game when ready, snapshots rules, opens rounds. Join mid-round as spectator or next-round participant by default; leave/disconnect never blocks others. Freeze round eligibility; use configurable deadline, explicit skip/forfeit, idempotent submission and reconnect resume. Preserve completed shots. Distinguish host departure from ordinary departure. Host migration requires epoch/authority election, last committed snapshot and split-brain prevention; until proven, show explicit host loss and recovery/end state rather than fake continuity.

## Reveal

Blind mode: no other players' raw inputs, landing, trajectory or score delivered to unauthorized clients before reveal. Hide own landing if it would leak to colocated players; a launch-only animation is safe. Live mode: show committed shots as they arrive. Reveal policy belongs to authority, not CSS hiding. Round progression must not depend on animation completion. Spectators obey same reveal gate.

## Transport

First inspect PLAT css:// and Browserver runtime, plus RTChat's MQTT/STUN/WebRTC implementation. Reuse supported packages or extract a narrow adapter; do not import IDE UI or reinvent signaling. Public MQTT broker is for rendezvous/signaling, not trusted game state. WebRTC data channels carry commands/events; TURN may be required on restrictive networks. Provide visible connecting/reconnecting/failed states, retry/backoff, cancellation, bounded queues and payload sizes. Solo never initializes network. Test two real browser contexts and phone-to-desktop on separate networks, not just in-memory mocks.

## Protocol and security

Validate all inbound messages at runtime; version envelopes, authenticate peer identity and bind session/room/player/role. Use unpredictable IDs, authenticated pairing, replay protection, sequence/revision checks, deduplication and bounded resource use. Public broker metadata is observable; minimize topic/identity leakage, avoid coordinates and names, encrypt/authenticate sensitive signaling where supported. WebRTC encryption alone does not authenticate application identity. RTChat explicitly documents metadata exposure; do not inherit insecure defaults unquestioned. Never trust a client's score, claimed role or settings. A peer host can cheat; casual games must not be advertised as trusted ranked play. Ranked service needs server authority and clear limits on verifying physical sensors.

## Future public play

Public lobby directory, moderation, reporting, blocking, rate limits, abuse handling and privacy controls before stranger matchmaking. Daily challenge uses versioned target set, origin/rules and UTC window. Separate ranked categories by input/origin/model/tolerance; do not mix incomparable results. Optional server persistence and host recovery do not become mandatory for solo.

## Games and addresses

A game is where shots start, what they aim at and how many rounds, and the address is `<base>/<origins>/<destinations>/<rounds>/<compass>/<room>` (`games.ts`). `<base>` is the deployment's base path (`/gopher-slingshot/` on GitHub Pages) and every address is built from it; nothing is page-relative or root-absolute.

- **Origins:** `me` (each player's own location), `cities` (featured city spots, rotating), `each` (see below), or a custom blob.
- **Destinations:** `world`, `wonders`, `cities`, `usa`, `stadiums`, or a custom blob; for `each`, exactly one place (`/each/nyc/ROOM`).
- **Rounds:** 1 to 10. Three segments mean origins, destinations, room, so an all-digit room code still works. `each` games take their round count from the shared locations.
- **Compass:** `nc` (no compass), `hc` (heading compass; the default) or `hmc` (heading and map); `mc` allows the same as `hmc` but starts players on the map compass alone. It is part of the room's settings, set from the address on a fresh room, and the lobby's compass rules keep the address in step. Rounds and compass are each optional between the destinations and the room.
- **Defaults:** `/<room>` redirects (an in-page address rewrite; static hosting has no server redirects) to `/me/world/5/hc/<room>`, then to the room's real game once the host's settings arrive. `/` makes a fresh room the same way, and `/me/usa` makes a fresh room on that game.
- **Public rooms:** the game is part of the identity. `/me/usa/5/PUBLIC-2-4` and `/me/stadiums/5/PUBLIC-2-4` are different rooms (the peer room code gets a short hash of the game; the address never shows it). A bare `/public-2-5` is the default game's room. A full lobby hands everyone to a private room that plays the same game. For other rooms the game path is not part of the identity.
- **Custom places:** a segment may be a base64url blob of up to ten `{name, city, state, country, lat, lng}` (`customPlaces.ts`). Each place has a self-describing id (`cp:<blob>`, like the `geo:` origins), so every peer resolves it identically with no registry; a set is `cs:<blob>` (origins) or `cu:<blob>` (modeId). Everything decoded is validated for count, length and coordinate range. Custom origins rotate in the order given, never on top of the target.
- **Everyone's locations (`each`):** every player shares where they are with the room, rounded to about 110 m and only while such a game is set up. The match has one round per shared location (at most ten), all aimed at the one destination; everyone shoots from that player's place. Shooting from your own location shows the camera behind the scene when one is available, otherwise a nearby panorama; from anyone else's, always a panorama. A game is derived from existing room settings, plus a `location` event and a per-player `locationId`.

- **Build a room:** the lobby and the public-rooms page have a **Build a room…** dialog (`RoomBuilder.tsx`) that picks origins, destination, rounds and compass, shows the resulting address, and opens a fresh room there or copies the link. It has no custom-place editor yet; custom blobs are written into the address by hand.

Evidence: unit tests only (routing, base path, redirect defaults, public identity, custom blobs, each-location plans). Not yet exercised in two real browsers or on a phone.
