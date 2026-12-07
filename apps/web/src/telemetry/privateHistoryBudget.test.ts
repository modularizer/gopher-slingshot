/** Check that an unavailable collector neither throws nor grows the private work queue. */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  notePrivateFailure,
  privateGameScope,
  releasePrivateGame,
  sendPrivateHistoryEvent,
  startPrivateHistory,
} from "./privateHistory";
import { askOwner } from "../feedback/ownerRelay";

vi.mock("../feedback/ownerEnvelope", () => ({
  pinnedOwnerConfigured: true,
  ownerKey: () => Promise.resolve({ id: "test" }),
}));
vi.mock("../feedback/ownerRelay", () => ({ askOwner: vi.fn() }));
vi.mock("../telemetryConsent", () => ({
  telemetryEnabled: () => true,
  subscribeTelemetryConsent: () => () => undefined,
}));
vi.mock("./historyIdentity", () => ({
  privateInstallId: () => "local-test",
  privateHistoryProfile: () => ({}),
}));

const randomUUID = vi.fn(() => "stub-id");
const digest = vi.fn<(kind: string, value: Uint8Array) => Promise<ArrayBuffer>>();
let controller: AbortController;
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  digest.mockResolvedValue(new ArrayBuffer(32));
  randomUUID.mockReturnValue("stub-id");
  vi.stubGlobal("crypto", { randomUUID, subtle: { digest } });
  vi.stubGlobal("location", { origin: "https://example.test" });
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval, clearInterval }),
  );
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  controller = new AbortController();
});
afterEach(() => {
  controller.abort();
  releasePrivateGame();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("private history delivery budget", () => {
  it("drops excess batches before preparing any more hashes", async () => {
    digest.mockImplementation(() => new Promise(() => undefined));
    const flush = startPrivateHistory(controller.signal);
    expect(flush).toBeDefined();
    for (let n = 0; n < 9; n++) {
      privateGameScope(`game-${n.toString()}`, "solo");
      flush?.();
    }
    await vi.advanceTimersByTimeAsync(1);
    expect(digest).toHaveBeenCalledTimes(4);
    expect(askOwner).not.toHaveBeenCalled();
  });

  it("releases the delivery slot after an unsuccessful batch and does not retry", async () => {
    vi.mocked(askOwner).mockRejectedValue(new Error("collector disappeared"));
    const flush = startPrivateHistory(controller.signal);
    flush?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(askOwner).toHaveBeenCalledTimes(1);
    sendPrivateHistoryEvent("screen.home");
    flush?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(askOwner).toHaveBeenCalledTimes(2);
  });

  it("never lets unsupported UUID generation escape into gameplay", () => {
    startPrivateHistory(controller.signal);
    randomUUID.mockImplementation(() => {
      throw new Error("unavailable");
    });
    expect(() => {
      notePrivateFailure("permission.location.denied");
    }).not.toThrow();
    expect(() => {
      sendPrivateHistoryEvent("screen.home");
    }).not.toThrow();
  });
});
