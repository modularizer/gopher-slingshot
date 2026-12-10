/** The hardware gate operates on coarse, permission-free capability information only. */
import { describe, expect, it } from "vitest";
import { summarizeVoiceDevices } from "./voiceDevices";

describe("voice hardware availability", () => {
  it("does not infer a microphone from audio playback", () => {
    expect(summarizeVoiceDevices([{ kind: "audiooutput", label: "" }], true)).toEqual({
      mic: false,
      playback: true,
    });
  });
  it("treats an exposed microphone without an output as non-callable", () => {
    expect(
      summarizeVoiceDevices([{ kind: "audioinput", label: "Microphone" }], true, true),
    ).toEqual({
      mic: true,
      playback: false,
    });
  });
  it("falls back to system output when the browser does not expose the output list", () => {
    expect(summarizeVoiceDevices([{ kind: "audioinput", label: "" }], true, true)).toEqual({
      mic: true,
      playback: true,
    });
  });
});
