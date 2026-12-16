/** The aiming rules captured in playable challenge links. */
import { defaultCompassRules } from "../compassPolicy";
import { difficultyRules } from "../roomDifficulty";
import type { ShotChallenge } from "./shotChallenge";

function challengeAids(course: NonNullable<ShotChallenge["game"]>) {
  const rules = difficultyRules(course.difficulty);
  const compass = course.compassAllowed;
  const compassRules =
    compass === undefined ? rules.compass : { heading: compass, map: compass && rules.compass.map };
  const globe = compass === false && rules.globe === "reveal" ? "explore" : rules.globe;
  return { compassRules, globe } as const;
}

/** Derive the room’s aiming aids without changing the single-shot defaults. */
export function challengeAimSettings(challenge: ShotChallenge) {
  const course = challenge.game;
  const { compassRules, globe } = course
    ? challengeAids(course)
    : { compassRules: defaultCompassRules, globe: "off" as const };
  return {
    triviaQuestion: challenge.trivia?.question,
    rounds: course?.rounds.length ?? 1,
    shotMode: course?.mode ?? challenge.mode,
    compassRules,
    aimGlobe: challenge.trivia ? ("off" as const) : globe,
  };
}
