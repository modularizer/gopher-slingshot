/** Offline tests for the Street View lab's versioned invite format. */
import { deepEqual, equal, notEqual, rejects, throws } from "node:assert/strict";
import { test } from "node:test";
import {
  packetInfo,
  readPacket,
  makePacket,
} from "../apps/web/public/street-view-lab/credentials.mjs";

const sample = "synthetic-value-not-a-real-key";
const phrase = "Fixture only! Forest plum creek 74";

test("room invites use fresh random encryption and can be unlocked", async () => {
  const pack = await makePacket(sample, phrase, "bend-test");
  notEqual(pack, await makePacket(sample, phrase, "bend-test"));
  equal(pack.includes(sample), false);
  equal(pack.includes(phrase), false);
  deepEqual(packetInfo(pack), { room: "BEND-TEST" });
  equal(await readPacket(pack, phrase, "bend-test"), sample);
});

test("room mismatch, wrong passphrase, tampering, and oversized data are rejected", async () => {
  const pack = await makePacket(sample, phrase, "BEND-TEST");
  await rejects(readPacket(pack, "An entirely different passphrase", "BEND-TEST"));
  await rejects(readPacket(pack, phrase, "OTHER"));
  const index = pack.length - 8;
  const mutated = pack.slice(0, index) + (pack[index] === "A" ? "B" : "A") + pack.slice(index + 1);
  await rejects(readPacket(mutated, phrase, "BEND-TEST"));
  throws(() => packetInfo("sv1." + "a".repeat(1000)));
});
