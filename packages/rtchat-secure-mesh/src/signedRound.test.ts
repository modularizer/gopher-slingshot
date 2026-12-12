/** Run an authenticated full round through the four-way layout with byte-capped score batches. */
import { expect, it } from "vitest";
import { fourWayNeighbors, generateMeshIdentity, SecureMesh } from "./index";
import { bytes, decodeBatch, encodeBatch, meshLimits } from "./wire";

type Message = { from: string; wire: string };
type Player = {
  mesh: SecureMesh;
  peers: readonly number[];
  forward: string[];
  scores: Set<string>;
};

async function createRoom(size: number): Promise<Player[]> {
  const ids = Array.from({ length: size }, (_, index) => index.toString());
  const keys = await Promise.all(ids.map(() => generateMeshIdentity()));
  const roster = new Map(keys.map((key, index) => [index.toString(), key.publicKey]));
  return Promise.all(
    keys.map(async (key, seat) => {
      const self = seat.toString();
      const mesh = await SecureMesh.open({
        self,
        epoch: "full-round-test",
        roster,
        privateKey: key.privateKey,
        acceptance: "signed-origin",
      });
      const { downstream: peers } = fourWayNeighbors(size, seat);
      const event = await mesh.author("score:" + self);
      const first = peers[0];
      if (first === undefined) throw new Error("Missing test route");
      const wire = await mesh.sendAuthored(event, first.toString());
      return { mesh, peers, forward: [wire], scores: new Set([self]) };
    }),
  );
}

function buildInbox(players: readonly Player[]): Message[][] {
  const inbox: Message[][] = players.map(() => []);
  for (const player of players) {
    for (let start = 0; start < player.forward.length; start += 32) {
      const wire = encodeBatch(player.forward.slice(start, start + 32));
      expect(bytes.encode(wire).length).toBeLessThanOrEqual(meshLimits.batchBytes);
      for (const to of player.peers) inbox[to]?.push({ from: player.mesh.self, wire });
    }
  }
  return inbox;
}

async function receiveWave(player: Player, packets: readonly Message[]): Promise<void> {
  const next: string[] = [];
  for (const packet of packets) {
    for (const raw of decodeBatch(packet.wire)) {
      const result = await player.mesh.receive(raw, packet.from);
      if (result.status !== "accepted" || !result.route) continue;
      player.scores.add(result.route.proof.event.author);
      next.push(raw);
    }
  }
  player.forward = next;
}

it("converges on 100 signed scores in four routing waves, accepting every score once", async () => {
  const players = await createRoom(100);
  for (let stage = 0; stage < 4; stage++) {
    const inbox = buildInbox(players);
    await Promise.all(players.map((player, seat) => receiveWave(player, inbox[seat] ?? [])));
  }
  expect(players.map(({ scores }) => scores.size)).toEqual(Array<number>(100).fill(100));
}, 20_000);
