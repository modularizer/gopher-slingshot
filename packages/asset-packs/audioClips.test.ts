/** audioClips game code and checks. */
import { expect, it } from "vitest";
import { parseAssetPack } from "./format";

const manifest = {
  formatVersion: 1,
  id: "clips",
  name: "Sound pack",
  version: "1.0.0",
  license: "CC0-1.0",
  files: [{ path: "audio/whistle.ogg", kind: "audio", bytes: 10, sha256: "a".repeat(64) }],
};
const whistle = { id: "whistle", name: "Whistle", sound: "audio/whistle.ogg" };
const parse = (patch: object) => parseAssetPack(JSON.stringify({ ...manifest, ...patch }));

it("loads an audio-only pack and retains explicit local scene triggers", () => {
  const clip = { ...whistle, phase: "landing" };
  expect(parse({ clips: [clip] }).clips).toEqual([clip]);
  expect(parse({ clips: [whistle] }).entries).toEqual([]);
});

it("rejects remote, undeclared and mistyped audio and rejects unknown, conflicting or dangling triggers", () => {
  const illegal = [
    { sound: "https://example.test/file.ogg" },
    { sound: "audio/other.ogg" },
    { sound: "audio/picture.png" },
    { phase: "other" },
    { phase: "lobby", gag: "fake" },
    { gag: "fake" },
  ];
  for (const input of illegal) expect(() => parse({ clips: [{ ...whistle, ...input }] })).toThrow();
  expect(() => parse({ clips: [whistle, whistle] })).toThrow(/Duplicate audio clip/);
});

it("lets clips point to a locally declared custom gag but never an item in another manifest", () => {
  const data = {
    files: [
      ...manifest.files,
      { path: "models/lucky.glb", kind: "model", bytes: 12, sha256: "b".repeat(64) },
    ],
    entries: [
      {
        id: "lucky",
        name: "Lucky acorn",
        kind: "gag-o-gram",
        model: "models/lucky.glb",
        transform: { mount: "head", position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
        phase: "landing",
        durationMs: 2000,
      },
    ],
  };
  expect(parse({ ...data, clips: [{ ...whistle, gag: "lucky" }] }).clips?.[0]?.gag).toBe("lucky");
  expect(() => parse({ ...data, clips: [{ ...whistle, gag: "other/lucky" }] })).toThrow();
});
