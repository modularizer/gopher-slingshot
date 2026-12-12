# Global leaderboard over RTChat

The leaderboard package does not replace Gopher's current room or enable a new public
game mode. The room's new reproducible seed can become part of a global match
manifest, but separate groups need the **same agreed manifest**. They must not
derive a global match independently from their own local join times.

## Data flow

1. Agree on a manifest: global game ID, seed/configuration, shared round start,
   scoring version, cutoff and forfeit rule, and an authenticated roster with
   unique ordinal seats. Allocate fixed contiguous ranges to leaf score shards.
2. Shards collect their own signed scores and close only after every seat has a
   resolved outcome (a score or an explicit no-score). A timed-out or unreachable
   shard is not a forfeit by itself. No player chooses their own ordinal.
3. Each branch aggregates only two disjoint intervals. It passes up a histogram,
   coverage counts, and three exact scores plus their ordinals. Three entries
   per child are sufficient for the exact global podium with a deterministic
   tie-breaker. A missing child is represented as unresolved, not zero players.
4. The root snapshot flows down the same bounded tree. The default 150 ms
   non-resetting window batches updates at each relay; a reconnect can resend the
   latest snapshot for that link without replaying every score. The adapter
   rejects assignments with more than ten permitted RTChat peers. It **does not
   provision, authenticate, or replace connections**; the caller must enforce
   the limit across the game, voice, local shard, and results topology.
5. Rank is a range computed from the number of scores in higher buckets, the
   player's own bucket, and unresolved seats. It is exact for the confirmed
   podium and in certain histogram cases. The midpoint is a display estimate,
   not a statistical confidence interval. No representative sample is assumed.

## What makes a winner final

The root is a collector, not a game server or score authority. A complete-looking
summary can be forged by a dishonest operator. A confirmed winner requires
the exact closed snapshot and the agreed roster/cutoff. The supplied certificate
helper verifies a configured quorum of pre-pinned independent P-256 auditor keys
against the same manifest digest and snapshot. The app still needs to assign
auditors, ensure they validate the source shards, and deliver their certificates.
Signatures do not stop collusion, prove honest computation, or stop Sybil
enrollment. If evidence is missing or partitioned, the app must stay provisional.

## Scale and verification

Per relay, stored result data is a constant number of bounded histograms.
A final pass crosses each used tree edge once in each direction if no
retransmissions are needed. Work still grows with the population, and phased
progressive snapshots and link repair add traffic. For 100-player shards,
1 million seats fit in a 14-level padded aggregation tree; 100 million seats
fit in 20 levels. Those are topology counts, not a latency promise or capacity
test. You must still distribute enrollment and signaling, provide relay
replacement/independent paths, budget TURN, and test churn on real networks.
Avoid broadcasting every join/leave to the whole match.

The core tests exercise generated scores and separately model declared
coverage up to 100 million seats. The browser harness tests the production
RTChat adapter with preassigned placements and fixture scores supplied at the
leaves. It does not test the Gopher UI, distributed admission, auditing, or
live game scoring under that load.

Run the harness with the same dependencies as the score stress lab (Playwright, node-turn,
Aedes, ws, mqtt and Chromium):

```sh
MESH_TEST_DEPS=/path/to/test-deps CHROME_BIN=/path/to/chromium MESH_PLAYERS=200 \
  node scripts/stress-leaderboard-rtc.mjs
```

## Gopher presentation

Gopher's `MatchAudienceContext` is the boundary for the global feed. Supply the population
with its exact/estimated flag and only the public board snapshots for the current match ID and
round. The lobby keeps the locally known roster and shows its scope beside the total. Global
results render the podium and the local player's score and rank range, without a misleading
“All standings” action. A complete local roster is scrollable through 100 members. The UI
does not treat a complete-looking relay snapshot as a certified result.
