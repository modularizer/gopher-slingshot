/** Voice only admits bounded audio signals on the dedicated RTChat envelope. */
import { describe, expect, it } from "vitest";
import { decodeVoice, encodeVoice, voicePeerId } from "./voiceWire";

const from = "1".repeat(24);
const to = "2".repeat(24);
const call = "3".repeat(24);
const sdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n";

describe("voice signaling", () => {
  it("keeps voice data distinct from gameplay and verifies sender IDs", () => {
    expect(decodeVoice(encodeVoice({ kind: "join", from }))).toEqual({ kind: "join", from });
    expect(decodeVoice('GS2:{"kind":"events"}')).toBeUndefined();
    expect(voicePeerId("GS0123456789ab")).toBe("0123456789ab");
    expect(voicePeerId("GS0123456789ab(2)")).toBeUndefined();
  });

  it("allows only audio offers within the signaling budget", () => {
    const offer = { kind: "offer" as const, from, to, call, sdp };
    expect(decodeVoice(encodeVoice(offer))).toEqual(offer);
    expect(
      decodeVoice(encodeVoice({ ...offer, sdp: sdp + "m=video 9 UDP/TLS/RTP/SAVPF 111\r\n" })),
    ).toBeUndefined();
    expect(decodeVoice(encodeVoice({ ...offer, sdp: sdp + "x".repeat(22_000) }))).toBeUndefined();
    expect(decodeVoice(encodeVoice({ ...offer, to: "invalid" }))).toBeUndefined();
  });

  it("only permits ICE for the one audio media line", () => {
    const msg = {
      kind: "ice" as const,
      from,
      to,
      call,
      ice: { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0, usernameFragment: null },
    };
    expect(decodeVoice(encodeVoice(msg))).toEqual(msg);
    expect(
      decodeVoice(encodeVoice({ ...msg, ice: { ...msg.ice, sdpMLineIndex: 1 } })),
    ).toBeUndefined();
  });
});
