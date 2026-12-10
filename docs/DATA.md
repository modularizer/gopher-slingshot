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
