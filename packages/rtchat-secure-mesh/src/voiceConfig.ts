/** Room-pinned configuration for the RTChat voice overlay. */
import { chooseVoiceRoutes } from "./voiceRoutes";

export interface VoiceMeshOptions {
  epoch: string;
  self: string;
  orderedSeats: readonly string[];
  publicKeys: ReadonlyMap<string, string>;
  privateKey: CryptoKey;
  /** A pinned participant (typically room creator), not an audio relay server. */
  floorOwner: string;
  /** Caller supplies only authenticated, existing RTChat links; never opens new links. */
  peer(seat: string): RTCPeerConnection | undefined;
  maxSpeakers?: number;
  /** Relay fanout across the call (3 by default; does not cap a speaker's own shortcuts). */
  maxAudioFanout?: number;
  /** Own audio destinations in small calls, default 8. Zero disables shortcuts. */
  maxDirectAudioFanout?: number;
  /** Prefer direct connections below or at this joined-voice count, default 9. */
  directCallMaxParticipants?: number;
  /** Pinned joined seats for this call epoch. Defaults to the whole supplied room roster. */
  voiceParticipants?: ReadonlySet<string>;
  onAudio(seat: string, opus: Uint8Array<ArrayBuffer>, sequence: number, via: string): void;
  onFloor?(speakers: readonly string[]): void;
  onError?(error: unknown): void;
  /** Optional agreed topology restriction; every client must receive the same edge set. */
  linkAvailable?: (a: string, b: string) => boolean;
}
function checkVoiceRoster(config: VoiceMeshOptions): void {
  const seats = config.orderedSeats;
  if (
    new Set(seats).size !== seats.length ||
    !seats.includes(config.self) ||
    !seats.includes(config.floorOwner)
  )
    throw new RangeError("Invalid voice roster");
  if (config.publicKeys.size !== seats.length || seats.some((seat) => !config.publicKeys.has(seat)))
    throw new RangeError("Voice roster requires matching pinned keys");
}

function voiceSeats(config: VoiceMeshOptions): string[] {
  const participants = config.voiceParticipants;
  const seats = config.orderedSeats.filter((seat) => !participants || participants.has(seat));
  if (participants && seats.length !== participants.size)
    throw new RangeError("Voice participants must be on the pinned room roster");
  if (!seats.includes(config.self) || !seats.includes(config.floorOwner))
    throw new RangeError("Local seat and floor owner must have joined voice");
  return seats;
}

export function resolveVoiceConfig(config: VoiceMeshOptions) {
  checkVoiceRoster(config);
  const room = [...config.orderedSeats];
  const seats = voiceSeats(config);
  const max = config.maxSpeakers ?? 3;
  if (!Number.isSafeInteger(max) || max < 1 || max > 16)
    throw new RangeError("Voice supports a speaker limit between 1 and 16");
  const routes = chooseVoiceRoutes(
    room.length,
    seats.map((seat) => room.indexOf(seat)),
    {
      maxRelay: config.maxAudioFanout ?? 3,
      maxDirect: config.maxDirectAudioFanout ?? 8,
      directCallMax: config.directCallMaxParticipants ?? 9,
      eligible: (a, b) => {
        const from = room[a],
          to = room[b];
        return from !== undefined && to !== undefined && (config.linkAvailable?.(from, to) ?? true);
      },
    },
  );
  return { seats, max, routes };
}
