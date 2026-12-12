# Experimental bounded peer rooms

Open a room whose code starts with `MESH-`, for example `/MESH-SIGNAL-TEST` relative to the game
homepage, on a build that contains this experiment. All participants must use the same build.
Normal rooms and offline mode are unchanged. Neither a game server nor a privileged forwarding
peer is needed.

- **Target: up to six room-data links per browser.** Each peer computes the same three
  independently ranked rings from discovered IDs and takes its predecessor and successor in each.
  Duplicate edges count once. Seven or fewer devices use all available neighbors.
- **Only discovery and setup use MQTT.** Presence is room-scoped and offers, answers, and ICE
  candidates go to directed inboxes. Game events are relayed directly over WebRTC, deduped by the
  existing event ID and folded by the existing room reducer. Inventory exchanges repair missing
  events; replies go only to the requesting neighbor. An open link does not need the broker to keep
  forwarding. Joining and repairing links still need discovery/signaling, and restrictive networks
  may require a TURN relay.
- **Existing game rules still apply.** The experiment does not raise the 20 shooter / 32 roster
  limits, add score authority, or authenticate players against an identity service. Voice is
  disabled in these rooms so it cannot silently recreate a full audio mesh.

## Validation and scale limits

The graph fixture checks symmetric links, a six-link ceiling, reachability with a peer missing,
and a re-formed mesh after one quarter of the peers disappear. It runs at 10, 100, and 1,000 IDs.
One fixed 100-ID topology used 294 links rather than 4,950 and a maximum path of five hops.
This is a graph check, not a claim that 100 players can use the current product.

Each peer still stores every player's score. Link count grows linearly, but getting N scores to
N players entails at least N × (N−1) score deliveries. Membership heartbeats are room-wide; they
do not scale just because the WebRTC graph is bounded. The discovery prototype is capped at 128
IDs. Before increasing the roster, use bounded membership sampling instead of room-wide
heartbeats, and replace full inventories with paged checkpoints and compact per-neighbor repair.
The global online counter is outside this experiment.

A partition cannot show a complete scoreboard until it reconnects. Keep separate follow-ups for
clock agreement across hops, reconnects with asymmetric ICE reachability, mobile battery and
background behavior, and a 100-client test on separate networks. This is not a production rollout.

## Reproduce the browser check

From the repository root after installing the project dependencies:

```sh
DEPS=$(mktemp -d)
npm install --prefix "$DEPS" aedes@0.51.3 ws@8 node-turn@0.0.6 mqtt@5 playwright@1.58.2
MESH_TEST_DEPS="$DEPS" CHROME_BIN=/path/to/chromium node scripts/smoke-score-mesh.mjs
```

The test uses isolated browser sessions, real data channels, and a localhost broker and TURN
relay. It scores a round, suppresses one shooter's eager messages until the other shots arrive,
checks that all ten browsers converge on the same ten scores, then disconnects two participants
and checks that the remaining clients still receive updates. The broker must see signaling only.
Set `MESH_OVERHEAD=1` to additionally compare 100 sends against one send of the same payload
on an established link. Browser transport counters are not a packet capture.

In local Chromium 131 with TURN, the 10-browser run converged on all ten scores using 3–5
open links per device at the measurement point. The deliberately missed shot was repaired,
and updates still arrived after two devices disconnected. MQTT carried no game events.
The two-browser benchmark sent 5,000 application bytes in each trial: 100 small sends used
11,700 reported sender transport bytes and 100 packets; one send used 5,325 bytes and five
packets. The receiver handled 100 events vs. one. This is one local TURN-path measurement,
not a mobile bandwidth or latency guarantee.
