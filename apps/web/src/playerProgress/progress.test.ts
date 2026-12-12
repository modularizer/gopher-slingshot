/** progress game code and checks. */
import { canUseCharacter } from "../gopher/specialCharacters";
/** Personal accuracy does not use assisted room scores; peer samples cannot rewrite the journal. */
import { aimAt } from "@gopher/engine";
import { Bone, Group } from "three";
import { attachReward } from "../gopher/rewardGear";
import { gearCatalog, earnedBadges, saveGear, equippedOutfit } from "./rewards";
import { afterEach, describe, expect, it, vi } from "vitest";
import { measureShot, type MeasuredShot } from "./measure";
import {
  decodeRating,
  encodeRating,
  ownRating,
  peerComparison,
  rememberPeerRating,
} from "./peerRatings";
import { readSnapshot, type MetricSnapshot } from "./readSnapshot";
import { confidence, playerProgress, shotQuality, shotRange } from "./summarize";
import { loadProgress } from "./progressSource";
import { localShotKeyPrefix } from "./historyDb";

const a = { latitudeDeg: 10, longitudeDeg: -100, heightMeters: 0 };
const b = { latitudeDeg: -25, longitudeDeg: 135, heightMeters: 0 };
const ideal = aimAt(a, b);
const snapshot: MetricSnapshot = {
  at: 100,
  origin: { point: a },
  target: { id: "uluru", point: b },
  shot: { mode: "tunnel", azimuthDeg: ideal.azimuthDeg, elevationDeg: ideal.elevationDeg },
  raw: { landing: b, distanceMeters: ideal.distanceMeters, missMeters: 0 },
};

function storage(rows = new Map<string, string>()) {
  vi.stubGlobal("localStorage", {
    length: rows.size,
    key: (index: number) => Array.from(rows.keys())[index],
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => {
      rows.set(key, value);
    },
    removeItem: (key: string) => {
      rows.delete(key);
    },
  });
  return rows;
}
afterEach(() => vi.unstubAllGlobals());

describe("personal performance", () => {
  it("keeps compass/pitch, range and geographic miss separate; accepts an exact 3D dig", () => {
    const hit = measureShot(snapshot);
    expect(hit.angleErrorDeg).toBeCloseTo(0, 4);
    expect(shotQuality(hit)).toBeCloseTo(1000, 4);
    const pitchMiss = measureShot({
      ...snapshot,
      shot: { ...snapshot.shot, elevationDeg: ideal.elevationDeg + 10 },
    });
    expect(pitchMiss.angleErrorDeg).toBeCloseTo(10, 4);
    expect(shotQuality(pitchMiss)).toBeLessThan(1000);
    expect(shotQuality({ ...hit, firedMeters: ideal.distanceMeters * 1.5 })).toBeLessThan(1000);
    expect(shotQuality({ ...hit, missMeters: 1e6 })).toBeLessThan(1000);
  });

  it("categorizes only authored continents and handles missed landings without inventing a distance", () => {
    const hit = measureShot(snapshot);
    const missed = measureShot({
      ...snapshot,
      raw: { ...snapshot.raw, landing: null, missMeters: null },
    });
    const result = playerProgress([hit, { ...missed, targetId: "custom-place" }]);
    expect(result).toMatchObject({
      rating: 500,
      all: { shots: 2, landed: 1, averageMissMeters: 0, closestMeters: 0 },
      hemisphere: { Southern: { shots: 2 }, Eastern: { shots: 2 } },
      continent: { Oceania: { shots: 1 }, Unclassified: { shots: 1 } },
      type: { Dig: { shots: 2 } },
    });
    expect([1, 100_000, 1_000_000, 5_000_000].map(shotRange)).toEqual([
      "Short",
      "Medium",
      "Medium-long",
      "Long",
    ]);
  });

  it("treats experience as confidence, not extra accuracy, and derives a recent trend", () => {
    const hit = measureShot(snapshot);
    const shots: MeasuredShot[] = Array.from({ length: 40 }, (_, at) => ({
      ...hit,
      at,
      missMeters: at < 20 ? 0 : null,
      firedMeters: at < 20 ? hit.firedMeters : null,
    }));
    expect(playerProgress(shots)).toMatchObject({
      rating: 500,
      recent: 0,
    });
    expect(playerProgress(shots).previous).toBeCloseTo(1000);
    expect(playerProgress([hit]).rating).toBe(
      playerProgress(Array.from({ length: 80 }, () => hit)).rating,
    );
    expect(confidence(80)).toBe(0.8);
  });

  it("rates each course independently and leaves older unlabeled shots in their own group", () => {
    const hit = measureShot(snapshot);
    const result = playerProgress([
      { ...hit, modeId: "trivia-mixed" },
      { ...hit, modeId: "trivia-nature", firedMeters: null },
      { ...hit, modeId: "wonders" },
      { ...hit, modeId: "beaches", missMeters: 100_000 },
      { ...hit, modeId: "stadiums", firedMeters: null },
      hit,
    ]);
    expect(result.game).toMatchObject({
      Trivia: { shots: 2, averageQuality: 500 },
      "World Wonders": { shots: 1, averageQuality: 1000 },
      "Baseball Stadiums": { shots: 1, averageQuality: 0 },
      "Older shots · game not saved": { shots: 1 },
    });
    expect(result.game.Beaches?.averageQuality).toBeLessThan(1000);
  });

  it("reads previous history without changing records or using a tolerance-adjusted landing", async () => {
    const { raw } = snapshot;
    const persisted = JSON.stringify({
      ...snapshot,
      scored: raw,
      raw: { ...raw, missMeters: 600_000 },
    });
    const rows = storage(
      new Map([
        [localShotKeyPrefix + "first", persisted],
        [localShotKeyPrefix + "broken", "{"],
      ]),
    );
    expect(await loadProgress()).toMatchObject({ all: { shots: 1, averageMissMeters: 600_000 } });
    expect(rows.get(localShotKeyPrefix + "first")).toBe(persisted);
    expect(readSnapshot({ ...snapshot, raw: { ...raw, missMeters: Infinity } })).toBeUndefined();
  });
});

describe("peer comparison", () => {
  it("needs no setup, only exchanges four bounded fields and rejects invalid versions", () => {
    storage();
    expect(ownRating(null, 0)).toBeUndefined();
    expect(ownRating(555, 3)?.shots).toBe(1);
    const sample = ownRating(555, 31);
    if (!sample) throw new Error("Missing automatic sample");
    const privateDetails = { ...sample, target: "Uluru", latitude: -25 };
    const wire = encodeRating(privateDetails);
    expect(wire).not.toContain("Uluru");
    expect(decodeRating(wire)).toEqual({ ...sample, shots: 30 });
    expect(decodeRating(wire.replace('"v":1', '"v":2'))).toBeUndefined();
    expect(decodeRating(wire.replace('"rating":555', '"rating":8000'))).toBeUndefined();
  });

  it("keeps only one recent sample per profile and never changes the local rating", () => {
    storage();
    const now = 2_000_000_000_000;
    const rating = playerProgress([measureShot(snapshot)]).rating;
    for (let i = 0; i < 25; i++) {
      const profile = i.toString(16).padStart(32, "0");
      const score = { v: 1, profile, rating: 500, shots: 50 } as const;
      rememberPeerRating(score, now);
      rememberPeerRating({ ...score, shots: 20 }, now);
    }
    expect(peerComparison(rating, now)).toEqual({ sampleSize: 25, percentile: 100 });
    expect(playerProgress([measureShot(snapshot)]).rating).toBe(rating);
    expect(peerComparison(rating, now + 29 * 86_400_000)).toEqual({
      sampleSize: 0,
      percentile: null,
    });
  });
});

describe("badges and wearable rewards", () => {
  it("unlocks from measured accomplishments, refuses locked gear, and preserves previous unlocks", () => {
    storage();
    const perfect = { ...measureShot(snapshot), targetId: "tokyo", angleErrorDeg: 0 };
    expect(saveGear("distance-crown", true)).toBe(false);
    const unlocked = earnedBadges(playerProgress(Array.from({ length: 10 }, () => perfect)));
    expect([...unlocked]).toEqual(
      expect.arrayContaining(["trail-pin", "distance-crown", "jade-circlet"]),
    );
    expect(saveGear("distance-crown", true)).toBe(true);
    expect(equippedOutfit()).toEqual({ head: "distance-crown" });
    expect(earnedBadges(playerProgress([]))).toEqual(unlocked);
    expect(saveGear("distance-crown", false)).toBe(true);
    expect(equippedOutfit()).toEqual({});
  });

  it("migrates a legacy piece, keeps independent slots, and replaces only matching slots", () => {
    storage();
    localStorage.setItem(
      "gopher-earned-rewards-v1",
      JSON.stringify(["trail-pin", "radio", "precision", "both"]),
    );
    localStorage.setItem("gopher-equipped-reward-v1", "trail-pin");
    expect(equippedOutfit()).toEqual({ chest: "trail-pin" });
    expect(saveGear("radio", true)).toBe(true);
    expect(saveGear("both", true)).toBe(true);
    expect(saveGear("precision", true)).toBe(true);
    expect(equippedOutfit()).toEqual({ head: "radio", chest: "trail-pin", paw: "precision" });
    expect(saveGear("trail-pin", false)).toBe(true);
    expect(equippedOutfit()).toEqual({ head: "radio", paw: "precision" });
    expect(saveGear("bullseye", true)).toBe(false);
  });

  it("unlocks special character picks from earned play, without unlocking the others", () => {
    storage();
    expect(canUseCharacter("classic")).toBe(true);
    expect(canUseCharacter("frost-scout")).toBe(false);
    const known = measureShot(snapshot);
    earnedBadges(playerProgress([known, { ...known, mode: "flight" }]));
    expect(canUseCharacter("frost-scout")).toBe(true);
    expect(canUseCharacter("aurora-sage")).toBe(false);
    expect(canUseCharacter("ember-ace")).toBe(false);
  });

  it("attaches each wearable to the authored rig bones and releases its meshes on removal", () => {
    const gopher = new Group();
    for (const name of ["Head", "Chest", "ForearmL"]) {
      const bone = new Bone();
      bone.name = name;
      gopher.add(bone);
    }
    for (const { id } of gearCatalog) {
      const detach = attachReward(gopher, id);
      expect(gopher.getObjectByName(id)?.parent).toBeInstanceOf(Bone);
      detach();
      expect(gopher.getObjectByName(id)).toBeUndefined();
    }
  });
});
