# RTChat secure mesh add-on

This private workspace package has no Gopher or RTChat SDK dependency. It accepts opaque
payloads and uses standard Web Crypto. The directed RTChat adapter expects only the chat event,
listener removal, and directed send. Moving this directory does not move any game code.

## Trust and acceptance

1. The caller authenticates and pins the roster for a unique room epoch. A seat is bound to one
   public key, and one key cannot be used for multiple seats. Do not trust a roster from MQTT or
   accept a peer's claimed name as authentication. Use the link challenge helpers on both sides
   with fresh verifier nonces and a locally observed connection transcript (including the DTLS
   fingerprints). The caller is responsible for checking and consuming the nonce only once.
2. The author signs the exact payload, seat, sequence, and epoch using ECDSA P-256 with SHA-256.
   Every relay signs the prior proof and intended next seat. One direct delivery from the
   authenticated author is sufficient. Otherwise, two verified receipts must carry the same
   author-signed data and have no intermediate seat in common.
3. The app only applies a decision marked `accepted`. A pending route can be forwarded without
   applying it locally; otherwise the network can deadlock while waiting for a second proof.
   A later novel route can still be relayed after local acceptance. Exact replays, dominated
   paths, and loops don't trigger forwarding. A conflicting signed sequence is reported to
   the caller, including if discovered after the first result was already applied.
4. Both endpoints must use a new unique epoch or restore sequence and delivery state after a
   reload. This package keeps that state only in memory. Membership changes and reconnect
   recovery require an agreed roster/epoch transition. Admission, membership votes, round results
   receipts, and recomputing Gopher scores are not implemented here.

The proofs describe paths at the authenticated identity layer. They don't demonstrate diverse
ISPs or stop admitted colluding peers sharing messages out of band. There is no confidentiality
from relays, no claim of Byzantine consensus, and no availability guarantee across a partition.
This addon is not wired into the shipped Gopher game or upstream RTChat.

## Batching and limits

`send(seat, envelopes)` coalesces for up to **100 ms per neighbor by default**, not once per score and not
once per room. A send flushes at 32 records or the 16 KiB encoded packet limit; set `urgent` or
call `flush(seat)` to send earlier. The adapter uses bounded verification queues and the proof
engine caps paths and cached records. Backpressure can drop packets; actual deployment needs
reliable inventory-based repair rather than trusting a timeout or partial receipt.

```js
import { SecureMesh, attachRtchatMesh } from "@rtchat/secure-mesh";

const mesh = await SecureMesh.open({ self, epoch, roster, privateKey });
const port = attachRtchatMesh({
  client: rtchat,
  mesh,
  authenticatedSeat,
  authenticatedTarget,
  onDecision(result) {
    if (result.status === "accepted") apply(result.route.proof.event);
    if (result.route) scheduleForwarding(result.route);
  },
  onError: reportError,
});

const record = await mesh.author(encodedScore);
port.send(peerSeat, [await mesh.sendAuthored(record, peerSeat)]);
```

## Routing model

```sh
node --experimental-strip-types packages/rtchat-secure-mesh/model/batches.mjs
```

One score per player; up to six neighbors; synchronous stages. An output row counts one directed
batch per neighbor per stage (split at the actual byte/item caps). The first strategy sends to
all neighbors once, then forwards new witness paths to two fixed outgoing neighbors. The reference
strategy selects pairs with a graph snapshot; it is intentionally optimistic, not a distributed
router. Both use eight hops, carry the full signed records and do not include membership traffic,
repair, losses, or real network delay. The 10,000 case samples 96 authors. Only the reference's
projected count for that case estimates a whole round, by extrapolating per-slot occupancy.

| Devices | All-neighbors first, then two: sends/device | Confirmed (score × recipient) | Selected paths reference: sends/device |               Confirmed |
| ------: | ------------------------------------------: | ----------------------------: | -------------------------------------: | ----------------------: |
|     100 |                                        63.5 |                        97.11% |                                   24.6 |                  99.98% |
|   1,000 |                                        80.9 |                        19.99% |                                  101.2 |                  99.99% |
|  10,000 |                                           — |        0.37% of sampled pairs |                       ~1,014 projected | 99.99% of sampled pairs |

Do not read an incomplete row as a capacity result. Two outgoing neighbors is a plausible fast
path, but it needs missing-proof repair or a better path selector. An eight-hop limit and fixed
fanout of two cannot fully flood a room of 10,000 even without collisions. A real 10,000-device room
is outside this addon's 128-seat cap.

Checks: the Vitest contracts test the pinned sender, duplicate delivery, shared relays,
conflicting scores, relay after local acceptance, wrong epochs, oversized messages, batch
deadlines and adapter behavior. A local Chromium 131 run independently returned
`pending → invalid → accepted` for first path, tampered second path, and genuine second path.

## Structured signed-score rooms

`fourWayNeighbors(count, slot)` computes up to four incoming and four outgoing roles in
constant space. Reuse a connection when the same neighbor has both roles. The slot order is
pinned for a round; unplugging a link does not renumber players. `intactFourWayRoute` finds
a no-loss route, not a live membership or routing oracle.

For score traffic, `ScoreRound.open` uses the opt-in **signed-origin** profile. Peers verify the
shooter once and relay one unchanged signed record, without adding a hop signature at every
relay. It accepts only distinct roster members bound to the same ordered roster and round.
The default `SecureMesh` acceptance policy still requires an authenticated direct hop or two
disjoint signed paths; packets from the one-copy profile cannot downgrade it. The strict
proof profile supports 128 seats and the signed-origin profile supports 1,024 pinned seats.
Those are validation limits, not measured game capacities.

The round runtime collects scores and signed receipts for the exact ordered score set.
`catchUp` asks connected neighbors for missing score or receipt pages only. A page gets one
request and, on timeout, one different neighbor; the caller can restart the bounded repair
window after links change. `status.synced` is not inferred from a timer. If a device that never
submitted is still in the expected scorer set, the round will report incomplete until the
application resolves the missing shot. Supply the same locally authorized slot order and
expected scorer set to every participant. Admission, the decision to close a round with
absent players, and integrating the protocol into Gopher's play UI remain application work.

The optional egress budget caps released-packet bytes per second, burst size, queue size, and
queue age. Packets that miss the budget are reported to the caller for inventory-based repair.
The application can adjust the rate and pass a channel backlog check without changing layout.
The score coalescing deadline defaults to 100 ms and is adjustable via `batchWindowMs`;
rate-limited packets can wait longer.
The default batch count is 32, configurable up to 128 subject to the same 16 KiB encoded cap.

The reproducible four-way model uses the actual batch encoder and counts sends from each
directed neighbor wave. It does not substitute for WebRTC:

```sh
node --experimental-strip-types packages/rtchat-secure-mesh/model/four-way.mjs
```

The RTChat stress harness runs the actual `ScoreRound`, the vendored RTChat SDK and native
Chromium data channels. It uses local broker and TURN infrastructure, not an in-memory link
substitute. The harness shares a provisioned test roster across the clients and does not
exercise production admission or real-world link authentication, latency, or device limits.

```sh
DEPS=$(mktemp -d)
npm install --prefix "$DEPS" aedes@0.51.3 ws@8 node-turn@0.0.6 mqtt@5 playwright@1.58.2
MESH_PLAYERS=200 MESH_TEST_DEPS="$DEPS" CHROME_BIN=/path/to/chromium \
  node --experimental-strip-types scripts/stress-score-room.mjs
```

Set `MESH_STRESS_CHURN=1` to cut a subset of links during submission and restore them with the
same seats. `MESH_EXTERNAL_TURN=1` accepts a separately running localhost TURN relay on
`MESH_TURN_PORT`, with the test credentials configured in the fixture. Never reuse them outside
this loopback test.

### Measured local WebRTC results

With Chromium 131, the vendored RTChat build, localhost MQTT, and coturn, 200 distinct score-
round instances and RTChat clients ran across eight Chromium pages. They formed 788 working peer links;
none exceeded eight links. The disconnected client lost all its links before submitting, then
rejoined as the same seat. All 200 clients received all 200 signed scores and all 200 matching
receipts in **11.247 seconds** from the start of the round, including the link cut and reconnect.
The time excludes opening the connections. The MQTT broker saw 3,918 packets, none carrying
score batches. This is a local test with one disconnected client, not a 200-device internet
load test or a validation of the 1,024-seat ceiling.

To reproduce the successful scenario with a loopback-only coturn relay configured on port 39897:

```sh
MESH_EXTERNAL_TURN=1 MESH_DIRECTED_SIGNALING=1 MESH_STRESS_CHURN=1 \
  MESH_CHURN_EVERY=200 MESH_PLAYERS=200 MESH_DIAL_WAVE=75 MESH_NODES_PER_PAGE=25 \
  MESH_SCORE_TIMEOUT_MS=80000 MESH_TURN_PORT=39897 MESH_TEST_DEPS="$DEPS" \
  CHROME_BIN=/path/to/chromium node --experimental-strip-types scripts/stress-score-room.mjs
```

Earlier runs opening all connections together left clients isolated. A subsequent coturn run
got every score to every client but timed out on full receipts. A separate run cutting about
a dozen clients did not converge. These are not production availability results. The harness
logs per-author missing-score and missing-receipt counts on a round failure.

## Voice on the same peer mesh

`RtchatVoiceMesh` uses the authenticated WebRTC connections that RTChat already opened.
It adds no peer connections. By default, calls with up to nine joined participants send
directly to existing neighbors and use the relay tree only for branches that still need the
audio. Larger calls use the shared relay tree for every speaker. In direct-first mode a
shortcut replaces the old route rather than duplicating it. Relays stay within their
shared neighbor budget; the separate direct budget is for each speaker's own audio only.

| Setting                      | Default | Meaning                                                                                                                                                                         |
| ---------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxSpeakers`                | 3       | Maximum simultaneous microphone grants.                                                                                                                                         |
| `maxAudioFanout`             | 3       | Neighbor cap for the relay tree. An incoming frame can use at most one fewer outgoing relay link.                                                                               |
| `directCallMaxParticipants`  | 9       | Maximum number of joined voice participants eligible for direct-first routing. Zero disables it.                                                                                |
| `maxDirectAudioFanout`       | 8       | Up to this many existing neighbors can receive the speaker's own audio directly in direct-first mode. Zero disables shortcuts. When enabled, must be at least the relay fanout. |
| `BrowserVoiceOutput` cushion | 60 ms   | Local playback buffer, independent of the score batching window.                                                                                                                |

Each peer starts muted. An opted-in user requests the floor with `requestSpeak(true)`
and releases it with `requestSpeak(false)`. A pinned participant (normally the room
creator) grants up to the limit in request-arrival order. The room creator coordinates
permission only and does not serve as an audio hub. Signed, expiring floor snapshots use
an ordered reliable channel. The Opus frames use their own unordered, non-retransmitting
channel on the same connection. Frames are sent individually and dropped under
backpressure; a slow listener does not delay the other branches. WebRTC protects each
hop, and the speaker signs each frame. Relays are admitted room peers, not opaque
end-to-end-encrypted forwarding nodes.

Provide the same ordered room roster, call epoch, limits, floor owner, optional
`voiceParticipants` set, and agreed `linkAvailable` snapshot to every participant.
The cutoff counts the joined set, not the room size. If omitted, every supplied
seat is treated as joined. Only joined seats can listen or relay; the floor owner must
be one of them. A disconnected joined subset fails setup rather than routing through
people who did not join. The snapshot decides which direct links can be used for this
epoch; a missing link is covered by a relay at setup, not repaired by opening a new
peer connection. `peer(seat)` must return the existing authenticated
RTChat `RTCPeerConnection` for that seat. Reserve negotiated data-channel IDs 42 and 43.
When enabling browser playback, resume a 48 kHz `AudioContext` from the Join gesture,
wire `onAudio` to `BrowserVoiceOutput.receive` and `onFloor` to `setSpeakers`.
`captureVoice` is a separate, opt-in microphone action and will not transmit without
a current grant. Use the codec support check before allowing participation in this
version. The default pipeline uses 20 ms mono Opus frames via
[WebCodecs](https://www.w3.org/TR/webcodecs-opus-codec-registration/) and
[WebRTC data channels](https://www.w3.org/TR/webrtc/).

A tight fanout or a disconnected admitted graph may not yield a complete tree; room
setup rejects that configuration rather than silently omitting people or raising the
cap. The addon reattaches channels when RTChat re-establishes the same links. A broken
tree edge can interrupt a branch until it reconnects. A floor-owner disconnect eventually
expires the grants; automatic election/rerouting and mid-call admission are not supplied.
Use a fresh agreed epoch to change the floor owner, roster, or tree. Control and replay
expiry use wall clocks, so clients must have reasonably aligned clocks. Existing Gopher
game/voice UI is not wired to this add-on yet.

Run the real RTChat stress harness with `MESH_STRESS_VOICE=1` instead of
`MESH_STRESS_CHURN=1` to enable voice alongside score submission. The test uses real
browser media streams generated from test tones and checks decoded output via Web Audio;
it does not require a hardware microphone. Four clients ask to speak, only three can
send, and the fourth gets a grant after one mutes. The harness also checks every listener
received each active speaker and that all score receipts still converge. Set
`MESH_AUDIO_FANOUT` to test a different forwarding cap, and
`MESH_AUDIO_DIRECT_CUTOFF` / `MESH_AUDIO_DIRECT_FANOUT` to vary the small-call policy.
The harness reports actual direct and relayed speaker-to-listener pairs.

The 200-client single-host run formed 788 RTChat links and received voice across all
597 speaker-to-listener pairs. The waiting fourth speaker took the first free grant.
With a nominal 50 Opus frames per second, the measured arrival rate across listener
streams was 30 fps median (25 minimum) before submissions and 5 fps median (2 minimum)
while all clients submitted a score. The score receipts converged in 10.3 seconds.
This passes connectivity and floor enforcement, not smooth audio under load.

Small-call policy checks using actual RTChat clients, Chromium and loopback TURN:
five clients delivered 10 of 12 speaker-to-listener streams directly and relayed the
remaining two. In a ten-client room the default tree delivered 9 of 27 directly;
raising the cutoff to 10 on the same topology delivered 17 of 27 directly. All
listeners received every granted speaker in each run, including while clients submitted
scores. These are single-host functional checks, not WAN audio-quality measurements.
