/** Context restoration must not replay a shot or repeatedly recreate a broken stage. */
import { describe, expect, it, vi } from "vitest";
import { aimContextRecovery } from "./aimContextRecovery";

function lifecycle(recoverable: boolean) {
  const target = new EventTarget();
  const lost = vi.fn();
  const restored = vi.fn();
  const observe = aimContextRecovery(target as HTMLCanvasElement, recoverable, lost, restored);
  function loss(): Event {
    const event = new Event("webglcontextlost", { cancelable: true });
    target.dispatchEvent(event);
    return event;
  }
  function restore(): void {
    target.dispatchEvent(new Event("webglcontextrestored"));
  }
  return { observe, lost, restored, loss, restore };
}

describe("aim GPU recovery", () => {
  it("pauses and resumes the same aim canvas once, then stays on the fallback", () => {
    const stage = lifecycle(true);
    expect(stage.loss().defaultPrevented).toBe(true);
    expect(stage.observe.lost).toBe(true);
    expect(stage.lost).toHaveBeenLastCalledWith(false);
    stage.restore();
    expect(stage.observe.lost).toBe(false);
    expect(stage.restored).toHaveBeenCalledOnce();
    expect(stage.loss().defaultPrevented).toBe(false);
    expect(stage.lost).toHaveBeenLastCalledWith(true);
    stage.restore();
    expect(stage.restored).toHaveBeenCalledOnce();
    stage.observe.dispose();
    stage.loss();
    expect(stage.lost).toHaveBeenCalledTimes(2);
  });

  it("does not restart a lost cinematic or studio canvas", () => {
    const stage = lifecycle(false);
    expect(stage.loss().defaultPrevented).toBe(false);
    stage.restore();
    expect(stage.lost).toHaveBeenLastCalledWith(true);
    expect(stage.restored).not.toHaveBeenCalled();
  });
});
