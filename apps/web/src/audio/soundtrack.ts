/** Sparse lobby music: no immediate repeats and no underscoring active rounds. */
export const lobbyTracks = ["music_poppa", "music_turntable"] as const;
export function nextTrack(previous: number | undefined, random: number): number {
  return previous === undefined ? Math.floor(random * lobbyTracks.length) : 1 - previous;
}
export function quietGapMs(random: number): number {
  return 45_000 + 45_000 * random;
}
