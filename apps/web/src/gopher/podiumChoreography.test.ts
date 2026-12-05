/** Podium rivalry depends on actual rank changes, not every score update. */
import { describe, expect, it } from "vitest";
import { podiumCast, podiumFrame, podiumSeconds, type PodiumEntrant } from "./podiumChoreography";

const one = { id: "one", name: "Milo", place: 1, score: 60 };
const two = { id: "two", name: "Hazel", place: 2, score: 40 };

describe("podium choreography", () => {
  it("makes a new leader climb and the old leader tumble before settling", () => {
    const leaders: PodiumEntrant[] = [
      { ...two, place: 1, score: 80 },
      { ...one, place: 2 },
    ];
    const cast = podiumCast([one, two], leaders);
    const former = cast.find(({ person }) => person.id === one.id);
    const winner = cast.find(({ person }) => person.id === two.id);
    if (!former || !winner) throw new Error("Two contenders should be onstage");
    expect(former.bumped).toBe(true);
    expect(winner.bumped).toBe(false);
    expect(podiumFrame(winner, former.start).clip).toBe("Dig");
    expect(podiumFrame(former, former.start + 0.1).clip).toBe("Tumble");
    expect(podiumFrame(former, podiumSeconds)).toMatchObject({
      clip: "Idle",
      x: -1.28,
    });
    expect(podiumFrame(winner, 0, true)).toMatchObject({
      clip: "Idle",
      x: 0,
      y: 1.09,
    });
  });

  it("does not shove between equally ranked or unchanged positions", () => {
    expect(podiumCast([one, two], [one, { ...two, score: 41 }]).some(({ bumped }) => bumped)).toBe(
      false,
    );
    expect(
      podiumCast([one, two], [{ ...two, place: 1, score: 60 }, one]).some(({ bumped }) => bumped),
    ).toBe(false);
  });
});
