/** geography game code and checks. */
import { describe, expect, it } from "vitest";
import { assetPackHash, inspectPackBundle, manifestName, parseAssetPack } from "./format";
import { materializeCourse, resolveGeography } from "./geoContent";

const pack = (id: string) => ({
  id,
  formatVersion: 1,
  version: "1.0.0",
  name: id,
  license: "CC0-1.0",
});
const oslo = { id: "oslo", name: "Oslo", country: "Norway", latitude: 59.91, longitude: 10.75 };
const clue = {
  id: "prize",
  question: "Which city hosts the Peace Prize ceremony?",
  answer: "cities/oslo",
};
const quiz = {
  id: "one",
  name: "One-question course",
  kind: "trivia",
  targets: ["questions/prize"],
};
const data = (input: unknown) => new TextEncoder().encode(JSON.stringify(input)).buffer;
const include = async (id: string, bytes: ArrayBuffer) => ({
  path: `packs/${id}/${manifestName}`,
  sha256: await assetPackHash(bytes),
});

describe("plain-data geography packs", () => {
  it("resolves fully qualified references across verified subpacks", async () => {
    const cities = data({ ...pack("cities"), geography: { cities: [oslo] } });
    const questions = data({ ...pack("questions"), geography: { trivia: [clue] } });
    const members = new Map([
      [
        manifestName,
        data({
          ...pack("atlantic"),
          packs: [await include("cities", cities), await include("questions", questions)],
          geography: { courses: [quiz] },
        }),
      ],
      [`packs/cities/${manifestName}`, cities],
      [`packs/questions/${manifestName}`, questions],
    ]);
    const bundle = await inspectPackBundle((path) => {
      const bytes = members.get(path);
      if (!bytes) throw new Error("missing member");
      return Promise.resolve(bytes);
    });
    const entry = bundle[0]?.pack.geography?.courses[0];
    if (!entry) throw new Error("missing course");
    expect(
      materializeCourse(resolveGeography(bundle.map(({ pack }) => pack)), "atlantic", entry),
    ).toEqual({
      targets: [{ lat: 59.91, lng: 10.75, country: "Norway", name: "Oslo", clue: clue.question }],
    });
  });

  it("rejects out-of-range positions and action-like fields", () => {
    const parse = (city: object) =>
      parseAssetPack(
        JSON.stringify({
          ...pack("bad"),
          geography: { cities: [city] },
        }),
      );
    expect(() => parse({ ...oslo, latitude: 91 })).toThrow(/out of range/);
    expect(() => parse({ ...oslo, iconUrl: "https://example.test/file" })).toThrow(
      /Unknown geography field/,
    );
  });

  it("does not recognize a quiz without its answer city", async () => {
    await expect(
      inspectPackBundle(() =>
        Promise.resolve(
          data({
            ...pack("questions"),
            geography: { trivia: [clue] },
          }),
        ),
      ),
    ).rejects.toThrow(/Unknown trivia answer city/);
  });
});
