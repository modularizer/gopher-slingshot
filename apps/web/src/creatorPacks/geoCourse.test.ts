/** geoCourse game code and checks. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parseAssetPack } from "../../../../packages/asset-packs/format";
import { customPlaceIds, resolveCustomPlace } from "../customPlaces";
import { getTriviaQuestion } from "../places/triviaClues";
import { triviaAnswerFact } from "../triviaAnswerDetails";
import { createRoom } from "../room";
import { readRoomRules } from "../roomRuleQuery";
import { settingsEvents } from "../roomSettingsEvents";
import { courseConfiguration, courseGame, packCourseRoom, presetSoloAddress } from "./geoCourse";

it("builds a real custom trivia game with the clue, answer coordinates, and reveal fact", () => {
  const json = readFileSync(
    new URL("../../public/asset-packs/geography-starter/gopher-pack.json", import.meta.url),
    "utf8",
  );
  const pack = parseAssetPack(json);
  const question = pack.geography?.trivia[0];
  if (!question) throw new Error("Missing starter question");
  question.fact = "A practical note about the prize.";
  const game = courseGame(
    [
      {
        pack,
        asset: () => {
          throw new Error("Geography must not load an asset");
        },
      },
    ],
    pack.id,
    "atlantic-quiz",
  );
  if (!game?.targets) throw new Error("Missing game target");
  const targetId = customPlaceIds(game.targets)[0];
  if (!targetId) throw new Error("Missing target ID");
  const answer = resolveCustomPlace(targetId);
  if (!answer) throw new Error("Missing answer coordinates");
  expect(game.rounds).toBe(2);
  expect(answer).toMatchObject({
    name: "Oslo",
    point: { latitudeDeg: 59.9139, longitudeDeg: 10.7522 },
  });
  expect(getTriviaQuestion("cu:" + game.targets, targetId)).toBe(question.question);
  expect(triviaAnswerFact(answer)).toBe(question.fact);
});

it("applies selected bundle presets through normal room settings events and the solo link", () => {
  const json = readFileSync(
    new URL("../../public/asset-packs/geography-starter/gopher-pack.json", import.meta.url),
    "utf8",
  );
  const pack = parseAssetPack(json);
  const current = createRoom("ROOM", "host", "Host");
  const initial = {
    ...current,
    shotMode: "dig" as const,
    placeDisplay: { target: "name" as const, origin: "full" as const },
    resultDelays: { globeSeconds: 15 as const, podiumSeconds: 5 as const },
  };
  const configuration = courseConfiguration(
    [
      {
        pack,
        asset: () => {
          throw Error("No asset lookup needed");
        },
      },
    ],
    pack.id,
    "atlantic-quiz",
  );
  if (!configuration) throw Error("Missing trivia course");
  const configured = packCourseRoom(initial, configuration);
  expect(configured).toMatchObject({
    difficulty: "hard",
    shotMode: "both",
    rounds: 2,
    compassAllowed: false,
    blind: false,
    turnSeconds: 30,
    placeDisplay: { target: "name", origin: "name" },
    resultDelays: { globeSeconds: 1, podiumSeconds: 5 },
  });
  expect(settingsEvents(initial, configured)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: "config", blind: false, shotMode: "both" }),
      { kind: "turn-limit", seconds: 30 },
      { kind: "result-delays", delays: { globeSeconds: 1, podiumSeconds: 5 } },
    ]),
  );
  const link = new URL(presetSoloAddress("/", configuration, 20), "https://example.test");
  expect(link.searchParams.get("difficulty")).toBe("hard~nocompass");
  expect(link.searchParams.get("solo")).toBe("1");
  expect(readRoomRules(link.searchParams)).toEqual({
    blind: false,
    turnSeconds: 30,
    placeDisplay: { target: "full", origin: "name" },
    resultDelays: { globeSeconds: 1, podiumSeconds: "auto" },
  });
});
