/** On-screen credit appears only while the Suno cue is playing. */
const listeners = new Set<() => void>();
let playing = false;

export function subscribeMusicCredit(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const sunoCreditPlaying = (): boolean => playing;

export function setSunoCredit(value: boolean): void {
  if (value === playing) return;
  playing = value;
  for (const listener of listeners) listener();
}
