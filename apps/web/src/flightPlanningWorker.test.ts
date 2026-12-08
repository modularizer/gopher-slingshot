/** A stalled flight worker is reclaimed without committing a late result. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  flightWorkerStartupMs,
  flightWorkerTimeout,
  flightWorkerWaitMs,
  requestFlightPlan,
} from "./flightPlanningWorker";
import type { RangeSearch, RangeResult } from "./flightRangePlanner";
import { launchers } from "./locations";

const launcher = launchers.find(({ id }) => id === "planet");
if (launcher === undefined) throw new Error("Missing planet launcher");
const search: RangeSearch = {
  origin: { latitudeDeg: 44, longitudeDeg: -121, heightMeters: 0 },
  launcher,
  heading: 90,
  meters: 2000000,
};
let spawned: StubWorker[];
class StubWorker extends EventTarget {
  readonly postMessage = vi.fn();
  readonly terminate = vi.fn();
  constructor() {
    super();
    spawned.push(this);
  }
}

beforeEach(() => {
  spawned = [];
  vi.useFakeTimers();
  vi.stubGlobal("Worker", StubWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("flight planning response deadline", () => {
  it("terminates a worker on timeout and a new attempt can complete", async () => {
    const failed = expect(requestFlightPlan(search, new AbortController().signal)).rejects.toBe(
      flightWorkerTimeout,
    );
    await vi.advanceTimersByTimeAsync(flightWorkerStartupMs);
    await failed;
    const late: RangeResult = {
      plan: { elevation: 30, power: 70, meters: search.meters },
    };
    spawned[0]?.dispatchEvent(new MessageEvent("message", { data: late }));
    expect(spawned[0]?.terminate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    const result: RangeResult = {
      plan: { elevation: 30, power: 70, meters: search.meters },
    };
    const retry = requestFlightPlan(search, new AbortController().signal);
    spawned[1]?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    spawned[1]?.dispatchEvent(new MessageEvent("message", { data: result }));
    await expect(retry).resolves.toBe(result);
    expect(spawned[1]?.terminate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives a cold download its own window and sends exactly one solver request", async () => {
    const result: RangeResult = {
      plan: { elevation: 30, power: 70, meters: search.meters },
    };
    const pending = requestFlightPlan(search, new AbortController().signal);
    const worker = spawned[0];
    expect(worker?.postMessage.mock.calls).toEqual([[{ kind: "wait-for-ready" }]]);
    await vi.advanceTimersByTimeAsync(16500);
    worker?.dispatchEvent(new MessageEvent("message", { data: result }));
    expect(worker?.terminate).not.toHaveBeenCalled();
    worker?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    worker?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    expect(worker?.postMessage.mock.calls).toEqual([[{ kind: "wait-for-ready" }], [search]]);
    await vi.advanceTimersByTimeAsync(11000);
    worker?.dispatchEvent(new MessageEvent("message", { data: result }));
    await expect(pending).resolves.toBe(result);
    expect(worker?.terminate).toHaveBeenCalledTimes(1);
  });

  it("keeps the compute deadline after duplicate readiness", async () => {
    const failed = expect(requestFlightPlan(search, new AbortController().signal)).rejects.toBe(
      flightWorkerTimeout,
    );
    const worker = spawned[0];
    worker?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    await vi.advanceTimersByTimeAsync(flightWorkerWaitMs - 1);
    worker?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    await vi.advanceTimersByTimeAsync(1);
    await failed;
    expect(worker?.postMessage).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the worker and timer on cancellation", async () => {
    const cancellation = new AbortController();
    const failed = expect(requestFlightPlan(search, cancellation.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    cancellation.abort();
    spawned[0]?.dispatchEvent(new MessageEvent("message", { data: { kind: "ready" } }));
    await failed;
    expect(spawned[0]?.postMessage).toHaveBeenCalledTimes(1);
    expect(spawned[0]?.terminate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
