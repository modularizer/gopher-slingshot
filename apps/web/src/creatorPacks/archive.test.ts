/** Untrusted wire payloads never select external paths or bypass pack limits. */
import { describe, expect, it } from "vitest";
import { makePackFile, unpackPackFile } from "./archive";
import {
  decodePackFrame,
  encodePackFrame,
  packChunk,
  packWirePrefix,
  roomPackLimit,
} from "./roomWire";

const hash = "9".repeat(64);
const token = "a".repeat(24);
describe("pack envelope", () => {
  it("round-trips an asset and a manifest without altering their bytes", async () => {
    const a = new Blob([Uint8Array.of(0, 255, 12, 17)]);
    const b = new Blob(['{"formatVersion":1}\n']);
    const file = makePackFile(
      new Map([
        ["gopher-pack.json", b],
        ["packs/cats/models/coat.glb", a],
      ]),
    );
    const unpacked = await unpackPackFile(file);
    expect(await unpacked.get("gopher-pack.json")?.text()).toEqual(await b.text());
    expect(await unpacked.get("packs/cats/models/coat.glb")?.arrayBuffer()).toEqual(
      await a.arrayBuffer(),
    );
  });
  it("rejects traversal, URLs, and extra bytes", async () => {
    for (const path of ["../coat.glb", "https://example.org/coat.glb"]) {
      expect(() => makePackFile(new Map([[path, new Blob(["x"])]]))).toThrow(/unsafe path/i);
    }
    const valid = makePackFile(new Map([["gopher-pack.json", new Blob(["{}"])]]));
    await expect(unpackPackFile(new Blob([valid, "x"]))).rejects.toThrow(/unexpected/i);
  });
});

describe("pack sync wire", () => {
  it("accepts only valid bounded offers, pulls and chunks", () => {
    const pull = { t: "pull", token, at: packChunk } as const;
    expect(decodePackFrame(encodePackFrame(pull))).toEqual(pull);
    for (const frame of [
      { t: "pull", token, at: 1 },
      {
        t: "offer",
        token,
        hash,
        label: "Pack",
        purpose: "pack",
        source: { bytes: roomPackLimit + 1 },
      },
      { t: "part", token, at: 0, data: "fetch(" },
      { t: "part", token, at: 0, data: "a".repeat(18_001) },
    ]) {
      expect(decodePackFrame(packWirePrefix + JSON.stringify(frame))).toBeUndefined();
    }
  });
});
