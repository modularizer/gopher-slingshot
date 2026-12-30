# Multiplayer, pairing and trust

## Room lifecycle

Room has stable ID and memorable case-insensitive alias (e.g. GREEN-LLAMA); URL and join input resolve the same room. Separate room from games and rounds. Room may persist locally or in future server directory; a peer room is discoverable only while a host or directory is reachable. Do not promise permanent global discovery without infrastructure. Avoid collisions using high-entropy underlying IDs; friendly names are not credentials.

Players have stable guest IDs and display names; devices have separate IDs and roles (controller, display, standalone, spectator). A player may have multiple devices. Pair via QR with short-lived one-time secret, scoped to player and room, confirmed by host/player. Never place durable credentials in share URLs. Pairing must not create a duplicate player. Spectators receive only authorized public state.

Host starts a game when ready, snapshots rules, opens rounds. Join mid-round as spectator or next-round participant by default; leave/disconnect never blocks others. Freeze round eligibility; use configurable deadline, explicit skip/forfeit, idempotent submission and reconnect resume. Preserve completed shots. Distinguish host departure from ordinary departure. Host migration requires epoch/authority election, last committed snapshot and split-brain prevention; until proven, show explicit host loss and recovery/end state rather than fake continuity.

## Reveal

Blind mode: no other players' raw inputs, landing, trajectory or score delivered to unauthorized clients before reveal. Hide own landing if it would leak to colocated players; a launch-only animation is safe. Live mode: show committed shots as they arrive. Reveal policy belongs to authority, not CSS hiding. Round progression must not depend on animation completion. Spectators obey same reveal gate.

## Transport

First inspect PLAT css:// and Browserver runtime, plus RTChat's MQTT/STUN/WebRTC implementation. Reuse supported packages or extract a narrow adapter; do not import IDE UI or reinvent signaling. Public MQTT broker is for rendezvous/signaling, not trusted game state. WebRTC data channels carry commands/events; TURN may be required on restrictive networks. Provide visible connecting/reconnecting/failed states, retry/backoff, cancellation, bounded queues and payload sizes. Solo never initializes network. Test two real browser contexts and phone-to-desktop on separate networks, not just in-memory mocks.

The small online count on the landing page and in multiplayer lobbies is an estimate across rooms. It uses a separate, deployment-scoped topic on the RTChat MQTT broker, not a WebRTC room or a list of players. It publishes short-lived, anonymous browser presence only, without names, room codes or location. Tabs in one browser profile count once, and a disconnected browser ages out after two minutes. The count is hidden offline and never required to join or play.

## Protocol and security

Validate all inbound messages at runtime; version envelopes, authenticate peer identity and bind session/room/player/role. Use unpredictable IDs, authenticated pairing, replay protection, sequence/revision checks, deduplication and bounded resource use. Public broker metadata is observable; minimize topic/identity leakage, avoid coordinates and names, encrypt/authenticate sensitive signaling where supported. WebRTC encryption alone does not authenticate application identity. RTChat explicitly documents metadata exposure; do not inherit insecure defaults unquestioned. Never trust a client's score, claimed role or settings. A peer host can cheat; casual games must not be advertised as trusted ranked play. Ranked service needs server authority and clear limits on verifying physical sensors.

## Future public play

Public lobby directory, moderation, reporting, blocking, rate limits, abuse handling and privacy controls before stranger matchmaking. Daily challenge uses versioned target set, origin/rules and UTC window. Separate ranked categories by input/origin/model/tolerance; do not mix incomparable results. Optional server persistence and host recovery do not become mandatory for solo.

## Games and addresses

A game is where shots start, what they aim at and how many rounds, and the address is `<base>/<origins>/<destinations>/<rounds>/<difficulty>/<room>` (`games.ts`). `<base>` is the deployment's base path (`/gopher-slingshot/` on GitHub Pages) and every address is built from it; nothing is page-relative or root-absolute.

- **Origins:** `me` (each player's own location), `cities` (shared spots: the room's launch origin in round one, then a different place from the same collection the targets come from in each later round, never on top of that round's target), `each` (see below), or a custom blob. Origins and destinations are one set of places (`locations.ts`).
- **Destinations:** a bundled collection, or a custom blob; for `each`, exactly one place (`/each/nyc/ROOM`). Collections (`locations.ts`, data in `places/`): `world` (landmarks, US landmarks, ancient sites, castles, towers, bridges), `wonders`, `cities`, `usa`, `stadiums` (baseball), `football`, `soccer`, `capitols` (US state capitols), `parliaments`, `capitals` (city centres), `mountains`, `lakes`, `beaches`, `vacations`, `libraries` (university), `parks` (national), `themeparks`, `ancient`, `castles`, `towers` and `bridges`. A place has one id and one catalog, and a collection may reuse another's places by id. Coordinates are written from public knowledge and are not individually surveyed; treat them as good to a few hundred metres, which is ample for a target, and fix any that are visibly wrong.
- **Rounds:** 1 to 10. Three segments mean origins, destinations, room, so an all-digit room code still works. `each` games take their round count from the shared locations.
- **Difficulty:** `easy` (default), `medium`, `hard`, or `expert`. This one setting determines whether the player can use the map compass, the aiming globe, and its route reveal; it does not affect scoring. Older links still resolve: `nc` becomes Expert, `hc` Hard, and `mc`/`hmc` Easy. Rounds and difficulty are optional between the destinations and room code.
- **Defaults:** `/<room>` redirects (an in-page address rewrite; static hosting has no server redirects) to `/me/world/5/easy/<room>`, then to the room's real game once the host's settings arrive. The landing page offers Swipe to play, and `/me/usa` makes a fresh room on that game.
- **Course seeds:** the targets and later launch spots of a match come from a 32-bit seed (`seededRandom.ts`: a seeded shuffle of the collection, with places too close to the shared origin dropped). The host picks a random seed when the match starts and every peer receives it in the `start` event, so all replay the same course; the room records it as `matchSeed`. `?seed=<1-8 hex digits>` on a room address makes the host's first match use that seed (the address drops it once used; rematches are random). The room's invite panel has a **Course** button that copies a link to the current match's exact course: `<base>/<origins>/<destinations>?rounds=5&difficulty=easy&seed=1a2b3c4d`. A fresh room's address has no room segment, so its rounds and difficulty ride in the query, and every opener gets an independent room. A course is reproducible only for the same catalog build and the same shared launch origin; adding or moving a place changes which course a seed names. `each` games are not seeded.
- **Solo:** `?solo=1` (or `/solo`) on any room address makes a room that never opens MQTT signalling or WebRTC and never offers phone pairing, invites or room codes; the room is an event log folded locally, so everything else is unchanged. A solo room cannot be a public room (`invalid`). The Build a room dialog has a **Just me (offline)** choice and an optional course seed field. The network-disabled browser proof for invariant 1 is still to be run; the unit test `roomConnection.test.ts` proves `PeerRoom.connect` is never called.
- **Daily challenges:** `/daily` (the same as `/daily-1`) to `/daily-999` open a fresh room for that day's challenge. The day is the UTC date (`?date=YYYY-MM-DD` opens another day) and the challenge is fixed by `dailyChallenge.ts`: shared city-spot origins, five rounds, a collection taken from a day-seeded shuffle of the pool (so numbers 1 to 21 of a day differ) and a course seed hashed from the date and number. Everyone gets the same course with no server. There are no scores, leaderboards or eligibility yet, and the host can still change the game in the lobby before starting, so these are shared courses rather than ranked ones. Add `?solo=1` to play one offline.
- **Place display:** two room settings, set in the lobby and carried as a `place-display` event (`placeDisplay.ts`; every peer folds the same value, and it only changes in the lobby). The destination shows `full` (name with city, state or country; the default), `name` (name only) or `pano` (no name or place, a picture of the destination instead). The launch origin shows `full` (default) or `name`. Defaults are exactly the previous behaviour. In `pano` mode the aim screen shows a destination view about the size of the corner launch view (`DestinationView.tsx`), with the name still hidden after a shot is fired and revealed with the results. The picture is a panorama of the spot (bundled, saved, or a live Mapillary lookup where that is enabled), else an aerial tile, else, when neither can load (for example offline), the name itself, so a round is never stuck. Only the current round's destination, a public catalog place, is looked up, and only when this setting is on. The settings are not part of the address.
- **Recaps:** the final standings have a **Copy recap link** button (**Copy daily recap link** when the match was exactly that day's daily course). The link is `<base>/recap?v=1&n=<name>&t=<tolerance>&k=<places checksum>&s=<rounds>[&d=<date>&c=<number>]`, where each round is `target_origin_launcher_azimuth_elevation_power` joined by `~` (`recapLink.ts`). Only raw measurements and bundled place ids travel; the recap page recomputes every score with the same scorer rooms use (`shotScoring.ts`), so a link cannot claim a result its shots do not produce. A daily claim is checked against that day's course and shown as an ordinary game if it does not match; a checksum of the places' coordinates warns when the catalog has since changed. A match that started from a measured, device or custom position cannot be shared (the page would reveal a precise location). Names are cleaned to one short printable line. The page is static, works with no server, and is lazy loaded with the terrain data it needs.
- **Public rooms:** the game is part of the identity. `/me/usa/5/PUBLIC-2-4` and `/me/stadiums/5/PUBLIC-2-4` are different rooms (the peer room code gets a short hash of the game; the address never shows it). A bare `/public-2-5` is the default game's room. A full lobby hands everyone to a private room that plays the same game. For other rooms the game path is not part of the identity.
- **Custom places:** a segment may be a base64url blob of up to ten `{name, city, state, country, lat, lng}` (`customPlaces.ts`). Each place has a self-describing id (`cp:<blob>`, like the `geo:` origins), so every peer resolves it identically with no registry; a set is `cs:<blob>` (origins) or `cu:<blob>` (modeId). Everything decoded is validated for count, length and coordinate range. Custom origins rotate in the order given, never on top of the target.
- **Everyone's locations (`each`):** every player shares where they are with the room, rounded to about 110 m and only while such a game is set up. The match has one round per shared location (at most ten), all aimed at the one destination; everyone shoots from that player's place. Shooting from your own location shows the camera behind the scene when one is available, otherwise a nearby panorama; from anyone else's, always a panorama. A game is derived from existing room settings, plus a `location` event and a per-player `locationId`.

- **Build a room:** the lobby and the public-rooms page have a **Build a room…** dialog (`RoomBuilder.tsx`) that picks origins, destination, rounds and compass, shows the resulting address, and opens a fresh room there or copies the link. It has no custom-place editor yet; custom blobs are written into the address by hand.

Evidence: unit tests only (routing, base path, redirect defaults, public identity, custom blobs, each-location plans). Not yet exercised in two real browsers or on a phone.

## Joining a running game

An invitation discovers and synchronizes the existing room log before enrolling, so joining
cannot create a competing room or rewrite an existing match. A player who joins before any shot
in an untimed, non-trivia standard round can launch immediately. After a shot, during a timed
or clue round, or on a fixed creator course, the newcomer watches until the next shared round
and becomes an active player automatically. The current course, deadlines and recorded scores
do not change; newcomers begin with zero points, without synthetic earlier shots. Explicit
spectators stay spectators. A player arriving during the final reveal or after a completed
match owns a seat for the next match, without being counted as a finisher. They can start
a rematch with the existing players and receive a new active round.

Once shots have been revealed, any active player can tap **Next round** to advance everyone
immediately, without waiting for the other players' replays or confirmation. The shared aim
lead-in remains synchronized. **Finish game** behaves the same way on the final round.
An active score appeal still pauses advancement; auto-advance after the existing review
countdown remains available. A spectator cannot initiate this action.

## Shared shot starts

At the start of each supported multiplayer round, one accepted room event opens aiming on a
shared clock after a 1.2-second lead-in. Both screens prepare their scenes during this interval,
and the full configured shot timer starts when aiming opens. Trivia uses the end of the room's
clue playback plus its two-second replay window as the opening; **Skip narration** only stops
the local voice and waits for that same opening. A shared question replay extends the deadline for
everyone. The event log refuses shots timestamped before the opening, and paired controllers use
the same gate. Solo and older peers retain their prior behavior. The clock uses directly observed
peer timing; end-to-end alignment is bounded by network latency and client rendering.

## Optional voice

Players and observers can start a voice invitation in the lobby. The button only appears when
another room member reports a microphone and audio playback. The game checks device availability
without permission prompts and shares only those two capability flags with the room. The tray starts collapsed, voice
disconnected, and the mic off on each room entry. Invitees can join muted, explicitly join unmuted,
or dismiss. If nobody accepts, the invite closes; while at least one person remains connected,
the collapsed voice button shows activity and other room members may join later.

Tap your own avatar to mute or unmute the mic, or a remote avatar to silence only that player.
The ellipsis shows additional players in the same row. **Quiet shots** temporarily silences both
incoming and outgoing voice while aiming, firing, and watching the flight replay; the previous
sound and mic settings restore for standings, the lobby, and final results. Hanging up or leaving
the room releases the device and closes its calls. Voice never requests the camera and is not
recorded.

The separate audio WebRTC connections negotiate through the room's directed RTChat data channels,
not public MQTT messages. A peer must be in the roster and opt in before negotiating; speaking
indicators are calculated locally from received audio. The media uses the configured ICE servers;
networks that block peer-to-peer may need TURN. The game remains playable without voice.

## Replay gags and Trivia answer reveals

The existing landing and rescue draws keep their original slots and terrain rules. Replays get
a separate mid-journey gag slot on roughly four out of five rounds. A ready mid-flight or
underground act can play before a landing gag, without changing the scored route or landing
location. The broomstick chase is an airborne act. The dinosaur pickup and touchdown are one
paired act and can only start when the shot ends on land and no other landing gag is scheduled.
The ordinary pickup then follows in the same published landing scene, with the same photo or
biome-matched panorama and a textured, modeled terrain fallback. Dinosaur models are fetched
on demand, never on startup. Reduced motion skips gags,
and optional assets never block a replay if they aren't ready.

Trivia answers stay hidden until the room has revealed the round. After the player's replay,
one answer card shows the place, an attributed photograph, globe pin, coordinates, and a fact for the clue. Photos load only after reveal and never block play. Narration
reads the answer and its fact and follows master mute. Shot paths and scores come afterward.
The room's results countdown still waits for the review to finish.

## Shared score appeals

When every active player supports the shared courtroom, filing an appeal starts the same hearing
on all clients viewing the round. Each appellant sees their own costumed gopher before the
judge; other viewers see the earliest open hearing and can file their own. A filed appeal cancels the old countdown and blocks skip votes, even when the courtroom plays only for its appellant. In solo games, picking evidence also pauses the countdown. When the last hearing ends, the selected podium
countdown starts fresh. Everyone who played sees Continue or Appeal again; the room’s event log
accepts the first of those choices. Continuing moves the game on; replay reserves the next
hearing for that player, with a 12-second evidence-picking timeout. Auto holds are 18 seconds for two players,
22 for three or more, and 10 for solo. Explicit lobby settings are unchanged. A withdrawn or
abandoned appeal pays nothing; abandoned cases expire after 75 seconds so a closed tab cannot
stall the room. Older clients that do not have this fix can still apply their legacy timing; update every player before testing the guarantee in a mixed-release room.

A cookie exhibit wins one official round and match point; a glitch claim is denied and pays
nothing. Cookie appeals have no 5,000-point cap and never change the measured shot or accuracy. The room sync uses the existing RTChat event
log; viewing or replaying an animation does not send a verdict or award points.

## Room text chat

The chat bubble beside voice opens room chat. On phones it fills the usable viewport and keeps the
composer above the keyboard. Own messages sit on the right; other messages sit on the left. Each
message has a round roster portrait and a relative age based on the local send or receipt time, not
a delivery receipt. The headset button
opens the same opt-in room voice flow from the chat header. Chat works in the lobby, live game and
results; phase changes close it and keep the draft. Unread messages stay in the dock, with no pop-ups
or sounds. Mute hides a person's text and suppresses their unread badge on your device.

Versioned plain-text frames go only to connected members of the standard RTChat room over its
existing WebRTC chat channel. They are not game events, go to neither MQTT nor telemetry, and are
not stored or replayed for late arrivals. The receiver validates the frame's size and attributes
it to the direct connection, not a name or ID inside the payload. Each client keeps at most 80
messages and accepts one message per sender per 900 ms. This is session-local moderation, not a
reporting or identity-verification service. Experimental score-only mesh rooms and offline/solo
play don't offer chat.

JPEG and PNG photos are shown as small previews before sending. The sender's browser scales them to
no more than 640 pixels on either side and re-encodes them as JPEG, excluding the original file's
name and metadata. The payload is capped at 48 KB of JPEG bytes and paced across the active room's
WebRTC links. There is no remote image URL or storage, and late joiners don't receive earlier photos.
The room keeps a bounded recent transcript with at most 12 photos. Reactions are limited to the
three built-in choices and refer only to messages participants have already received.

The private telemetry overview reports counts of outgoing messages, photos, voice invites and voice
joins, plus time spent with other voice participants and observed peak group sizes. A group visit is
per reporting browser, not a globally unique call. No message, caption, filename, image, reaction
choice, or audio is sent to telemetry.

## One-shot challenges

The share icon beside **Replay** opens an explanation, **Copy link**, **Share**, and a scannable QR code.
The dialog stays open if the room moves to the next round.

A shot's link opens the 3D character intro, then takes the visitor to aiming without creating
a room. It offers a short inline guide and requests motion permission
only when the visitor chooses phone aiming. Drag aiming needs no permissions. The visitor gets
one shot under the shared scoring rule, its replay, a comparison against the shared benchmark,
and a link to create a fresh lobby. The challenge needs neither an account nor signaling.

The URL contains only public catalog place IDs, the display name, a bounded reference score,
scoring rules and shot mode. It contains no GPS coordinates, private targets, bearings, or
player IDs. Private places are replaced with public locations and the comparison discloses
the substitution. Shared scores are casual benchmarks, not signed or ranked results.

A shared challenge can also carry a built-in trivia clue without naming its answer in the URL.
It gives the usual answer reveal only after the replay. A fixed-start challenge reuses its
public start; a “From here” link instead offers a local permission request or a public
starting point. Neither choice puts a precise position in the shared link.

**Share result** appends the latest name, score, and character to the link's history, which
keeps every earlier result in that branch. There is no server to merge two separately shared
branches. Links carry up to 256 scores; the app never silently evicts a result. The intro
randomly picks a character not already in the branch when one is available and lets the
player open the wardrobe to change it before starting. The intro shows the selected costume
on the real 3D game rig; it uses the replay assets and releases the scene for the chooser or aim.

## Voluntary lobby migration

Changing rooms from a multiplayer lobby with other members asks whether to invite
those players or go alone. The room chooser can hold the previous lobby connection
briefly while a new destination is selected. Solo rooms and lobbies with only
one member never show the migration prompt.

Invitations are transient, bounded direct room messages, not synced history or
public broker posts. The receiver checks the transport sender against its
existing room roster, the source room, explicit recipients, and a short expiry.
Only an ordinary same-origin multiplayer room link is accepted; controller
tokens, external URLs, and solo links are rejected. Acknowledgements are bound
to the invitation and each recipient. A player chooses independently whether to
stay or migrate; accepting navigates immediately, without waiting for others.
The progress flock adds each accepting player as its acknowledgement arrives.
Declining does not navigate, remove, or re-prompt that player. The old room
continues with its non-migrating members.

Migration uses the existing direct WebRTC room path, so a disconnected member
cannot be promised delivery. Bounded experimental mesh rooms only deliver this
direct invitation to reached neighbors. The five-second silent flock film and
transparent flying-gopher sprite are loaded locally on demand; reduced-motion
players retain a still image and the accepted name list.
