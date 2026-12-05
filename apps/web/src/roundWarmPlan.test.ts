/** A lobby warms known launch scenery in order without sampling destinations or making a shot. */
import { describe, expect, it } from "vitest";
import { createRoom, startRoom } from "./room";
import { roundWarmPlan, runWarmPlan, type RoundWarmStep } from "./roundWarmPlan";

describe("round asset warmup", () => {
  const lobby = { ...createRoom("WARM", "host", "Ada"), rounds: 3 };
  it("walks lobby fallbacks in play order without guessing random future origins", () => {
    expect(roundWarmPlan(lobby).slice(0, 3)).toEqual([
      { scene: "street", origin: lobby.originId },
      { scene: "forest" },
      { scene: "empire" },
    ]);
    expect(roundWarmPlan({ ...lobby, rounds: 1 })).toHaveLength(1);
  });

  it("uses the authoritative shared or personal origin when available", () => {
    const started = startRoom(lobby, 7, 0);
    expect(started.phase).toBe("aim");
    expect(roundWarmPlan({ ...started, round: 1 }).map(({ origin }) => origin)).toEqual(
      started.roundOriginIds?.slice(1),
    );
    expect(
      roundWarmPlan({ ...lobby, allowPlayerOrigins: true }, "photo-shibuya-crossing").map(
        ({ origin }) => origin,
      ),
    ).toEqual(Array<string>(3).fill("photo-shibuya-crossing"));
  });

  it("awaits earlier rounds, retains shared photo priority, and stops obsolete requests", async () => {
    const controller = new AbortController();
    const seen: RoundWarmStep[] = [];
    const plan: RoundWarmStep[] = [
      { scene: "street", origin: "same" },
      { scene: "forest", origin: "same" },
      { scene: "empire", origin: "later" },
    ];
    await runWarmPlan(plan, controller.signal, async (step) => {
      await Promise.resolve();
      seen.push(step);
      if (step.scene === "forest") controller.abort();
    });
    expect(seen).toEqual([
      { scene: "street", origin: "same" },
      { scene: "forest", origin: "same" },
    ]);
  });
});
