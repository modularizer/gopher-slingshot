/** Video export chooses browser-supported formats without involving the game network. */
import { describe, expect, it } from "vitest";
import { replayFormat } from "./recordReplayCanvas";
import { activeReplayExport, showReplayExport, subscribeReplayExport } from "./replayExportPort";
import type { ReplayExportRequest } from "./replayExportPort";

describe("local replay video export", () => {
  it("prefers compatible MP4, falls back to WebM, and leaves default selection to the browser", () => {
    expect(replayFormat(() => true)).toBe("video/mp4;codecs=avc1.42001E");
    expect(replayFormat((type) => type === "video/webm")).toBe("video/webm");
    expect(replayFormat(() => false)).toBeUndefined();
  });

  it("retains an export independently of the live round and clears it when the player closes", () => {
    const observed: (ReplayExportRequest | null)[] = [];
    const stop = subscribeReplayExport(() => {
      observed.push(activeReplayExport());
    });
    const request: ReplayExportRequest = {
      shot: { mode: "flight", launcher: "classic", power: 0.4, elevation: 0.35 },
      origin: { latitudeDeg: 0, longitudeDeg: 0, heightMeters: 0 },
      round: 2,
    };
    showReplayExport(request);
    showReplayExport(null);
    stop();
    expect(observed).toEqual([request, null]);
  });
});
