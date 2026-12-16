# Data and configuration

Logical schema first; do not require PostgreSQL in MVP. Browser IndexedDB persists local data; optional relational Postgres adapter can follow. Use stable opaque IDs and human-readable names separately. Validate and version serialized contracts; no arbitrary unvalidated JSON from peers.

## Entities

- Player: id, display name, cosmetic character, optional account reference. Guest identity local; optional account linking later.
- Device/session: id, player reference if applicable, role, connection state, calibration reference. Ephemeral connection and durable identity are distinct.
- Room: id, friendly alias, visibility, owner/authority policy, default settings reference, created time. Membership separate from connection.
- Game: id, room id optional for solo, status, rules snapshot, rules hash/version, authority epoch, target seed/catalog version.
- Round: id, game id, index, target snapshot, optional rule override, deadline, eligibility snapshot, reveal status.
- Shot: id, round/player id, command id, origin snapshot, controller type, resolved raw parameters, launcher snapshot including ballistic coefficient, terrain/atmosphere/wind identifiers, versions and serializable parameters/seeds, calibration quality/version, accepted revision. Physical location optional and not retained when unnecessary.
- Shot result: shot id, physics/scoring/optimizer versions, raw and adjusted parameters, ordered time/position/ECEF-velocity trajectory samples, impact event, landing status, miss, error metrics, score breakdown. Immutable derived versions.
- Event: session id, sequence, epoch, command id, type, schema version, payload, explicit timestamp.
- Challenge/rating/statistics (future): standardized rules/category, target set, eligibility, best-N and all-shot aggregates, rating history and provenance.

## Settings

One typed schema, defaults bundled for offline use, per-room preset, per-game snapshot, optional per-round override. Resolve precedence defaults < room preset < game override < round override. Validate bounds and cross-field invariants; snapshot effective settings and version at round start. No retroactive mutation. UI settings editor exposes meaningful units and descriptions; advanced options grouped. Future Postgres stores defaults/presets and snapshots, syncs optionally; browser still has bundled defaults. Runtime deployment secrets are separate from gameplay settings.

Proposed fields: target pool and round count, origin policy, controller policy, launcher definitions (range, speed, ballistic coefficient), trajectory model/gravity, terrain provider ID/version, atmosphere model, wind field ID/version, altitudeSpeedEffect (false), scoring weights/curve/normalization, heading/elevation tolerance degrees, correction algorithm, reveal policy, deadline, join policy, animation raw/adjusted display. Exact names and defaults subject to implementation ADR. Reject unknown incompatible schema versions with actionable error.

## Persistence and privacy

Use transactions for shot/event commit, dedupe command IDs, retain snapshots for replay. Version IndexedDB migrations and test upgrade/recovery. Export/import local history; handle quota, private browsing and storage eviction honestly. Bundle terrain and atmosphere assets with the static app; do not fetch elevation at shot time. Minimize physical coordinates, sensor logs, IP/identity metadata; never send them to public broker. Offer delete/export and opt-in sync. Future Postgres: normalized relations for identities/membership/games/shots; JSONB for validated versioned rule snapshots and model-specific payloads; foreign keys, unique constraints, indexes, RLS/least privilege, transactional revisions and bounded queries. No browser DB credentials. Do not trust client-supplied ranked scores. Do not store secrets in logs.

### Personal shot journal

Once this device accepts your launch or dig into its room log, it also writes
one compact `gopher-local-shot-v1:` record to browser local storage. This does not
wait for round reveal. It keeps the start and target coordinate snapshots,
submitted compass angle and pitch, launcher and power, and both as-aimed and
scored results (end, landing if any, distance, miss, status, and points).
Flight distance is ground track; dig distance is a straight chord. A shot
without an impact retains its last simulated point, not a fabricated landing.

This journal is separate from the tab-only multiplayer results archive.
Only shots fired from this browser are added. The journal is not uploaded,
shared, or synced; room and telemetry message formats are unchanged. It
survives normal reloads and browser restarts on the same site/profile, but
private browsing, blocked or full storage, and clearing site data can remove
it or prevent a write. It does not backfill old games.

### Player progress and earned gear

Lobby → **your rating** → **Shotbook** reads the immutable shot journal on this browser. New shots are
also written to IndexedDB; legacy localStorage entries still count, and the same journal key
from both stores counts once. Previous events missing the course ID remain in “Older shots”
rather than being incorrectly assigned to a game. The local lobby badge uses the same earned
rating as Shotbook even when offline or while background rating exchange is paused. The lobby
shows the provisional starting value of 700 only once it has found no local rating (or has
not received a peer rating).

V1 accuracy is a 0–1,000 unassisted rating, averaged over accepted shots, with a no-landing
shot receiving zero. Its credits use 45% landing miss, 30% angle control, and 25% range control.
The landing term awards half credit at 7% of the direct distance (floor 250 m); the angular
term at 15°; the range term at 20% of the intended route (floor 250 m). The flight uses the
engine’s short/long-route bearing; the dig uses 3D angle from the chord and measured chord
distance. Points earned in rooms, bonuses and input tolerance do not affect it. Range groups
break at 100, 1,000 and 5,000 km of direct distance. Game, range, hemisphere, continent, and
launch/dig use the same formula; adding rounds elsewhere cannot change a category average.
The overall rating is provisional below 20 shots; experience is always shown separately.

Multiplayer rating comparison runs automatically with no settings toggle. Its base summary has
the formula version, a random browser pseudonym, the rating, and shot count rounded down to
five (1 represents a profile with 1–4 shots). The existing room-level fallback sends over RTChat WebRTC to a current room peer,
and only in the lobby or after the match. Profiles are self-reported, with one recent record
per pseudonym, capped at 256 per browser and excluded after 28 days. From 20 sufficiently
experienced peer profiles the app gives a rough percentile for that sample, not an official
global rating. Category comparisons use only peers with a rating in that same category. The grid
shares bounded, rounded summaries for public game, range, shot type, hemisphere
and continent groups once the player has ten shots in the group; it does not
share private/custom target groups. Shotbook shows a peer average at three peers,
an estimated category percentile at eight peers with ten of your shots, and the
overall percentile at twenty peers with twenty of your shots. This is a sample,
not a global rank. No coordinates, display name, or shot history is sent. Offline play does not exchange
ratings. Verified identity and global calibration are not implemented.

**My Gopher** opens on **Goals**, a single tab for the avatar and rating, recent
accuracy, pinned goal shortcut, and full goal list. Each row opens its requirements
and wearable or playable character unlocks in place. The list uses a single baked atlas of the real wearable meshes, with existing portraits for playable unlocks. To regenerate it, call `renderGoalRewardAtlas()` from `/viewer/goalRewardAtlas.ts` on the Vite development server and save the returned WebP and layout to `public/rewards/goal-gear.webp` and `src/playerProgress/goalRewardLayout.json`.
**Wardrobe** previews earned gear on the production rig. Each goal and skill badge awards
one wearable piece; unlocks stay earned independently of later rating formulas. Equip
one piece per head, chest or paw slot, or leave it empty. Existing one-piece outfits
carry over. The outfit follows the rig in local aiming and replays and is saved in the
current browser, not synced across devices or shown to peers. Three special characters,
Frost Scout, Aurora Sage and Ember Ace, unlock from Above & Below, Full Passport and
Deadeye. They use the same animation rig and normal room costume rules; the character
ID, but not the underlying progress or outfit, travels with the room's character pick.

**Goals** are separate from ratings and wearable trophies. They come from accepted local
play, not menu clicks: first Trivia shot, five distinct Trivia matches, a shot in each of
the eight featured courses, a flight and dig, a multiplayer finish with another shooter,
and live voice with audible activity on a connected peer. Near-target challenges use the
unassisted landing miss relative to the start-to-target surface distance (five within 5%,
ten within 2%). These do not modify the score or category ratings. In older journals,
a known course can count for first play, but a missing match ID does not count toward
distinct games. Sound, identities, and match metadata are not saved by the voice badge;
it stores only a local yes/no flag. Multiplayer completion and pinned goals are local too.

**History** keeps played match summaries in this browser’s IndexedDB, with dates,
course names, scores and the real standings where those were saved. It does not sync
to peers. Older records with only the shot journal can show your saved rounds, but not
other players’ results. A replay opens a fresh solo room only when the archived seed
and settings reproduce the same target and origin sequence. Other players’ private
location origins and paths are not kept as replayable courses.

Tap a rating in the lobby or a score in local standings to open a profile. Your
own profile includes private History. Other players’ profiles contain only their
shared rating summaries and known achievement IDs from the current room’s WebRTC
connection. These profile frames are held in memory and are not forwarded into
the cross-room grid or telemetry archive. “Played together” compares the two
scores from locally recorded completed games where both stable player IDs took
a shot; it never downloads the other player’s match history.

**Leagues** in My Gopher → History infer recurring groups from completed matches
observed on this device. A group needs at least three qualifying games spanning at
least 12 hours and three recurring player IDs; names and room codes are not used
for matching. A game can count with at least 75% of the regulars present and at
least 60% of its shooters belonging to the core. The lobby and final-results
shortcuts require at least 75% overlap in both directions, or offer a direct
earlier game when a group is not established yet. Ambiguous league matches are
not guessed. A just-finished game can count but cannot be its own prior evidence.
Standings average each player's finishing percentile across games played, give
ties equal credit, and stay provisional below three games. Groups are private
and local; results this browser never observed (for example, a missed week) are
not imported from other players.

#### Cross-room mesh and optional archive

Each healthy online game entry automatically joins its deployment’s rating grid. Room
rating exchange, the cross-room grid, and the app-wide activity counter are supplemental:
they wait for a joined lobby, finished 3D startup, and three quiet seconds rather
than racing connection or asset downloads. They stop during aiming/replay, data saver,
slow or high-latency connections, hidden/offline tabs, or sustained rendering/main-thread
stalls; the cooldown is eight seconds after a detected stall. The authoritative room
transport, shot/scoring messages, voice, and local progress stay available.
Aggregates use one cached worker calculation per shot-journal revision. Rating
maintenance runs in idle callbacks, sends at most 24 rows and 7.5 KiB per batch, and skips
backed-up links. Cached ratings are retained when the grid disconnects.

The grid reuses the WebRTC ring transport, splits discovery across 16 cells, and lets two ordinary members
per occupied cell bridge to the other cells. The grid opens at most four links in each tier,
eight total; existing gameplay connections are separate. MQTT carries presence and
negotiation only. Any player with a rating can publish, including a provisional rating.
Grid messages also carry
coarse score details: best accuracy, average miss and range error rounded to 100 m, and mean
aiming angle error rounded to a degree. They do not include any individual shot or location.

Fresh updates are batched and forwarded across the connected grid. Repair shares a
bounded sample of 256 records. This is an eventually shared sample, not a
guarantee that an unbounded population fits in every browser; a cell remembers at most 128
discovered participants including itself, and coverage is unverified near or beyond that cap.
Self-reported ratings are not signed or cheat-proof and never affect match scoring.

When live, the telemetry collector joins like any other listener. It keeps the anonymous
rating, rounded shot count, and scoring aggregates it observes, by profile and day, in its local SQLite
database (up to 180 days or 300,000 daily observations per deployment). On restart
it can re-offer recent saved summaries using the same protocol as any other peer.
The local dashboard’s Ratings tab is what this collector heard, never the authoritative
ranking. Raw per-shot results and private shot history are not archived by this path.
The game and grid work without the collector.
