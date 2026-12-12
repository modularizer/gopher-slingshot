/** Validate public signaling packets before they reach WebRTC. No game data uses this wire. */
type Description = { type: "offer" | "answer"; sdp: string };
export type PresenceSignal = { kind: "hello" | "here" | "bye"; from: string };
export type LinkSignal =
  | { kind: "sdp"; from: string; attempt: string; description: Description }
  | { kind: "ice"; from: string; attempt: string; candidate: RTCIceCandidateInit };
export type MeshSignal = PresenceSignal | LinkSignal;

function id(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{12}$/u.test(value);
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value))
    return Object.fromEntries(Object.entries(value));
  return undefined;
}

const decoder = new TextDecoder();
function parse(packet: Uint8Array): Record<string, unknown> | undefined {
  if (packet.length > 32_768) return;
  try {
    const value: unknown = JSON.parse(decoder.decode(packet));
    return record(value);
  } catch {
    return;
  }
}

function description(value: unknown): Description | undefined {
  const d = record(value);
  if (!d) return;
  if (d.type !== "offer" && d.type !== "answer") return;
  if (typeof d.sdp === "string") return { type: d.type, sdp: d.sdp };
  return;
}

function candidate(value: unknown): RTCIceCandidateInit | undefined {
  const c = record(value);
  if (!c || typeof c.candidate !== "string" || c.candidate.length > 2_048) return;
  const sdpMid = typeof c.sdpMid === "string" ? c.sdpMid : null;
  const sdpMLineIndex = typeof c.sdpMLineIndex === "number" ? c.sdpMLineIndex : null;
  if (sdpMid === null && sdpMLineIndex === null) return;
  return { candidate: c.candidate, sdpMid, sdpMLineIndex };
}

function isPresence(kind: unknown): kind is PresenceSignal["kind"] {
  return kind === "hello" || kind === "here" || kind === "bye";
}

export function isLinkSignal(signal: MeshSignal): signal is LinkSignal {
  return signal.kind === "sdp" || signal.kind === "ice";
}

export function decodeMeshSignal(packet: Uint8Array): MeshSignal | undefined {
  const value = parse(packet);
  if (!value) return;
  const { from, kind, attempt } = value;
  if (!id(from)) return;
  if (isPresence(kind)) return { kind, from };
  if (!id(attempt)) return;
  if (kind === "sdp") {
    const d = description(value.description);
    if (d) return { kind, from, attempt, description: d };
  }
  if (kind === "ice") {
    const c = candidate(value.candidate);
    if (c) return { kind, from, attempt, candidate: c };
  }
  return;
}
