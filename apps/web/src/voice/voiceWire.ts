/** Call signaling carried only over the room's existing RTChat data channels. */
const prefix = "GSV1:";
const sdpLimit = 18_000;
const tokenPattern = /^[a-f0-9]{24}$/u;
export const voicePeerId = (sender: string): string | undefined =>
  /^GS([a-z0-9]{12})$/u.exec(sender)?.[1];

export type VoiceSignal =
  | { kind: "join"; from: string }
  | { kind: "leave"; from: string }
  | { kind: "invite"; from: string; call: string }
  | { kind: "devices"; from: string; mic: boolean; playback: boolean }
  | { kind: "decline"; from: string; call: string }
  | { kind: "offer" | "answer"; from: string; to: string; call: string; sdp: string }
  | { kind: "ice"; from: string; to: string; call: string; ice: RTCIceCandidateInit };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function token(value: unknown): value is string {
  return typeof value === "string" && tokenPattern.test(value);
}
function optionalText(value: unknown, max: number): value is string | null | undefined {
  return value == null || (typeof value === "string" && value.length <= max);
}
function audioMLine(value: unknown): value is 0 | null | undefined {
  return value == null || value === 0;
}
function iceValue(value: unknown): RTCIceCandidateInit | undefined {
  if (!record(value) || typeof value.candidate !== "string" || value.candidate.length > 1024)
    return undefined;
  const { sdpMid, sdpMLineIndex, usernameFragment } = value;
  if (!optionalText(sdpMid, 30) || !optionalText(usernameFragment, 64)) return undefined;
  if (!audioMLine(sdpMLineIndex)) return undefined;
  return {
    candidate: value.candidate,
    sdpMid: sdpMid ?? null,
    sdpMLineIndex: sdpMLineIndex ?? null,
    usernameFragment: usernameFragment ?? null,
  };
}
function audioSdp(sdp: unknown): sdp is string {
  return (
    typeof sdp === "string" &&
    sdp.length <= sdpLimit &&
    /^v=0\r?\n/u.test(sdp) &&
    sdp.split(/^m=/mu).length === 2 &&
    /^m=audio /mu.test(sdp)
  );
}
export function encodeVoice(value: VoiceSignal): string {
  return prefix + JSON.stringify(value);
}
function payload(x: unknown): VoiceSignal | undefined {
  if (!record(x) || !token(x.from)) return undefined;
  if (x.kind === "join" || x.kind === "leave") return { kind: x.kind, from: x.from };
  if (x.kind === "devices") return devicePayload(x.from, x.mic, x.playback);
  if (!token(x.call)) return undefined;
  if (x.kind === "invite" || x.kind === "decline")
    return { kind: x.kind, from: x.from, call: x.call };
  if (!token(x.to)) return undefined;
  return mediaPayload(x, { from: x.from, to: x.to, call: x.call });
}
function devicePayload(from: string, mic: unknown, playback: unknown): VoiceSignal | undefined {
  return typeof mic === "boolean" && typeof playback === "boolean"
    ? { kind: "devices", from, mic, playback }
    : undefined;
}
function mediaPayload(
  x: Record<string, unknown>,
  via: { from: string; to: string; call: string },
): VoiceSignal | undefined {
  if ((x.kind === "offer" || x.kind === "answer") && audioSdp(x.sdp))
    return { kind: x.kind, ...via, sdp: x.sdp };
  if (x.kind !== "ice") return undefined;
  const ice = iceValue(x.ice);
  return ice && { kind: "ice", ...via, ice };
}
export function decodeVoice(input: unknown): VoiceSignal | undefined {
  if (typeof input !== "string" || input.length > 22_000 || !input.startsWith(prefix))
    return undefined;
  try {
    return payload(JSON.parse(input.slice(prefix.length)));
  } catch {
    return undefined;
  }
}
export function voiceToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
