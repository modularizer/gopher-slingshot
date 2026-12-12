/** Only fixed counts and bounded elapsed duration go to the private telemetry collector. */
import { capturePrivateMeasurements, sendPrivateHistoryEvent } from "./privateHistory";

type Size = "2" | "3" | "4-5" | "6-10" | "11+";
export type CommsEvent =
  | "comms.message-sent"
  | "comms.photo-sent"
  | "comms.voice-invited"
  | "comms.voice-joined"
  | "comms.voice-group"
  | `comms.voice-size.${Size}`;
const maxAttendedMs = 6 * 60 * 60 * 1000;

export function noteChatSent(photo: boolean): void {
  sendPrivateHistoryEvent("comms.message-sent");
  if (photo) sendPrivateHistoryEvent("comms.photo-sent");
}

function sizeBucket(peak: number): Size {
  if (peak === 2) return "2";
  if (peak === 3) return "3";
  if (peak <= 5) return "4-5";
  return peak <= 10 ? "6-10" : "11+";
}

/** A visit is per browser participant; shared time includes only periods with peers present. */
export class VoiceUsage {
  private capture: ReturnType<typeof capturePrivateMeasurements>;
  private joinedAt: number | undefined;
  private peak = 0;

  invite(): void {
    sendPrivateHistoryEvent("comms.voice-invited");
  }

  join(): void {
    this.capture = capturePrivateMeasurements();
    sendPrivateHistoryEvent("comms.voice-joined");
  }

  observe(participants: number, at = performance.now()): void {
    if (!this.capture) return;
    if (participants < 2) {
      this.closeGroup(at);
      return;
    }
    if (this.joinedAt === undefined) {
      this.joinedAt = at;
      sendPrivateHistoryEvent("comms.voice-group");
    }
    this.peak = Math.max(this.peak, participants);
  }

  leave(at = performance.now()): void {
    this.closeGroup(at);
    this.capture = undefined;
  }

  private closeGroup(at: number): void {
    if (this.joinedAt === undefined) return;
    const elapsedMs = Math.max(
      0,
      Math.min(maxAttendedMs, Math.round((at - this.joinedAt) / 100) * 100),
    );
    this.capture?.("duration.comms.voice", { elapsedMs, visibleMs: 0 });
    sendPrivateHistoryEvent(`comms.voice-size.${sizeBucket(this.peak)}`);
    this.joinedAt = undefined;
    this.peak = 0;
  }
}
