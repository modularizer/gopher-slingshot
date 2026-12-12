/** gameplaySettings game code and checks. */
import { expect, it } from "vitest";
import { parseAssetPack } from "./format";
import { mergeGameplaySettings, parseGameplaySettings } from "./gameplaySettings";

it("validates settings-only packs and merges nested settings by option", () => {
  const encoded = JSON.stringify({
    formatVersion: 1,
    id: "challenge",
    name: "Challenge",
    license: "CC0-1.0",
    version: "1.0.0",
    settings: {
      rounds: 8,
      difficulty: "expert",
      turnSeconds: 30,
      resultDelays: { globeSeconds: 10 },
      placeDisplay: { target: "name" },
    },
  });
  const asset = parseAssetPack(encoded);
  expect(
    mergeGameplaySettings(asset.settings, {
      rounds: 5,
      resultDelays: { podiumSeconds: 5 },
      placeDisplay: { origin: "full" },
    }),
  ).toEqual({
    rounds: 5,
    difficulty: "expert",
    turnSeconds: 30,
    resultDelays: { globeSeconds: 10, podiumSeconds: 5 },
    placeDisplay: { target: "name", origin: "full" },
  });
});

it("refuses arbitrary security, transport and scoring values rather than coercing them", () => {
  const illegal = [
    { acceptPacksAutomatically: true },
    { peerCount: 1000 },
    { scoreMultiplier: 10 },
    { turnSeconds: 7 },
    { rounds: "3" },
    { resultDelays: { podiumSeconds: 0 } },
    JSON.parse('{"__proto__":{"turnSeconds":15}}') as Record<string, unknown>,
  ];
  for (const value of illegal) expect(() => parseGameplaySettings(value)).toThrow();
});
