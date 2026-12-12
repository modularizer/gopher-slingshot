/** Verify origin and independent routes using real Web Crypto keys and application payloads. */
import { beforeAll, describe, expect, it } from "vitest";
import { generateMeshIdentity, meshLimits, SecureMesh, type MeshIdentity } from "./index";

const seats = ["origin", "left", "right", "bridge", "target"];
const identities = new Map<string, MeshIdentity>();
const roster = new Map<string, string>();
beforeAll(async () => {
  for (const seat of seats) {
    const key = await generateMeshIdentity();
    identities.set(seat, key);
    roster.set(seat, key.publicKey);
  }
});
function open(
  self: string,
  epoch = "room-session-1",
  pinned = roster,
  acceptance: "independent-paths" | "signed-origin" = "independent-paths",
) {
  const key = identities.get(self);
  if (!key) throw new Error("Missing test key");
  return SecureMesh.open({ self, epoch, roster: pinned, privateKey: key.privateKey, acceptance });
}

async function through(
  source: SecureMesh,
  relays: SecureMesh[],
  target: SecureMesh,
  authored: Awaited<ReturnType<SecureMesh["author"]>>,
) {
  const [first, ...rest] = relays;
  if (!first)
    return { packet: await source.sendAuthored(authored, target.self), from: source.self };
  let packet = await source.sendAuthored(authored, first.self);
  let previous = source;
  let current = first;
  for (const next of [...rest, target]) {
    const { route } = await current.receive(packet, previous.self);
    if (!route) throw new Error("Relay did not obtain a verified route");
    packet = await current.forward(route, next.self);
    previous = current;
    current = next;
  }
  return { packet, from: previous.self };
}
async function scenario() {
  return {
    source: await open("origin"),
    left: await open("left"),
    right: await open("right"),
    bridge: await open("bridge"),
    target: await open("target"),
  };
}

describe("signed score receipt", () => {
  it("accepts an authenticated direct source once, including concurrent arrivals", async () => {
    const { source, target } = await scenario();
    const event = await source.author("score:42");
    const packet = await source.sendAuthored(event, target.self);
    const results = await Promise.all([
      target.receive(packet, source.self),
      target.receive(packet, source.self),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual(["accepted", "replayed"]);
  });

  it("requires two node-disjoint relay paths", async () => {
    const { source, left, right, target } = await scenario();
    const event = await source.author("score:42");
    const a = await through(source, [left], target, event);
    const b = await through(source, [right], target, event);
    expect((await target.receive(a.packet, a.from)).status).toBe("pending");
    expect((await target.receive(a.packet, a.from)).status).toBe("replayed");
    expect((await target.receive(b.packet, b.from)).status).toBe("accepted");
  });

  it("doesn't treat different final neighbors with a shared relay as independent", async () => {
    const { source, left, right, bridge, target } = await scenario();
    const event = await source.author("score:42");
    const first = await through(source, [bridge, left], target, event);
    const alternateRight = await open("right");
    const alternateBridge = await open("bridge");
    const second = await through(source, [alternateBridge, alternateRight], target, event);
    expect((await target.receive(first.packet, left.self)).status).toBe("pending");
    expect((await target.receive(second.packet, right.self)).status).toBe("pending");
    const direct = await source.sendAuthored(event, target.self);
    expect((await target.receive(direct, source.self)).status).toBe("accepted");
  });

  it("rejects altered data, unpinned senders, wrong recipients and another epoch", async () => {
    const { source, left, target } = await scenario();
    const event = await source.author("score:42");
    const packet = await source.sendAuthored(event, target.self);
    const changedHop = packet.replace(event.event.signature, "0".repeat(128));
    expect((await target.receive(packet.replace("score:42", "score:99"), source.self)).status).toBe(
      "invalid",
    );
    expect((await target.receive(changedHop, source.self)).status).toBe("invalid");
    expect((await target.receive(packet, "unadmitted")).status).toBe("invalid");
    expect((await target.receive(packet, left.self)).status).toBe("invalid");
    expect((await left.receive(packet, source.self)).status).toBe("invalid");
    expect(
      (await (await open("target", "another-epoch")).receive(packet, source.self)).status,
    ).toBe("invalid");
  });

  it("flags an author signing different payloads in the same sequence", async () => {
    const { source, target } = await scenario();
    const other = await open(source.self);
    const good = await source.sendAuthored(await source.author("score:42"), target.self);
    const conflict = await other.sendAuthored(await other.author("score:43"), target.self);
    expect((await target.receive(good, source.self)).status).toBe("accepted");
    expect((await target.receive(conflict, source.self)).status).toBe("conflict");
  });

  it("allows a newly seen route to continue after local acceptance without double delivery", async () => {
    const { source, left, right, bridge, target } = await scenario();
    const event = await source.author("score:42");
    const paths = await Promise.all(
      [left, right, bridge].map((relay) => through(source, [relay], target, event)),
    );
    const states = [];
    for (const path of paths) states.push(await target.receive(path.packet, path.from));
    expect(states.map(({ status }) => status)).toEqual(["pending", "accepted", "duplicate"]);
    expect(states.at(-1)?.route).toBeDefined();
  });

  it("rejects aliased public keys, mismatched link transcripts, and oversized messages", async () => {
    const { source, target } = await scenario();
    const pub = identities.get("origin")?.publicKey;
    if (!pub) throw new Error("Missing test key");
    await expect(
      open("origin", "room-session-1", new Map([...roster, ["alias", pub]])),
    ).rejects.toThrow("one seat");
    const nonce = "10".repeat(32);
    const transcript = "20".repeat(32);
    const signed = await source.signLinkChallenge(target.self, nonce, transcript);
    await expect(target.verifyLinkChallenge(source.self, nonce, transcript, signed)).resolves.toBe(
      true,
    );
    await expect(
      target.verifyLinkChallenge(source.self, nonce, "30".repeat(32), signed),
    ).resolves.toBe(false);
    await expect(source.author("🌎".repeat(meshLimits.payloadBytes))).rejects.toThrow(RangeError);
    expect(
      (await target.receive("x".repeat(meshLimits.envelopeBytes + 1), source.self)).status,
    ).toBe("invalid");
  });
});

it("relays one signed origin record without growing the packet or downgrading strict peers", async () => {
  const source = await open("origin", "same-epoch", roster, "signed-origin");
  const relay = await open("left", "same-epoch", roster, "signed-origin");
  const target = await open("target", "same-epoch", roster, "signed-origin");
  const strict = await open("target", "same-epoch");
  const authored = await source.author("score:42");
  const sent = await source.sendAuthored(authored, relay.self);
  const { route } = await relay.receive(sent, source.self);
  if (!route) throw new Error("Missing signed origin");
  const forwarded = await relay.forward(route, target.self);
  expect(forwarded).toBe(sent);
  expect((await strict.receive(forwarded, relay.self)).status).toBe("invalid");
  expect((await target.receive(forwarded.replace("score:42", "score:55"), relay.self)).status).toBe(
    "invalid",
  );
  expect((await target.receive(forwarded, relay.self)).status).toBe("accepted");
  expect((await target.receive(forwarded, source.self)).status).toBe("replayed");
});
