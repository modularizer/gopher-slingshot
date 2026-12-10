/** Share the active RTChat room's directed data channel with its opt-in voice controller. */
import type { VoiceSignal } from "./voiceWire";

type Receive = (peer: string, signal: VoiceSignal) => void;
type Send = (peer: string, signal: VoiceSignal) => void;

export class VoicePort {
  readonly receivers = new Set<Receive>();
  private sender: Send | undefined;

  bind(send: Send): () => void {
    this.sender = send;
    return () => {
      if (this.sender === send) this.sender = undefined;
    };
  }

  send(peer: string, signal: VoiceSignal): void {
    try {
      this.sender?.(peer, signal);
    } catch {
      // The RTChat connection can disappear between rendering and sending.
    }
  }

  receive(peer: string, signal: VoiceSignal): void {
    for (const receive of this.receivers) receive(peer, signal);
  }
}

const ports = new Map<string, VoicePort>();
export function roomVoicePort(code: string, id: string): VoicePort {
  const key = code + ":" + id;
  const existing = ports.get(key);
  if (existing) return existing;
  const next = new VoicePort();
  ports.set(key, next);
  return next;
}
