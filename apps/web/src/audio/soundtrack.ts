/** The looping landing cue and the lobby’s original alternating soundtrack. */
export type MusicZone = "home" | "lobby";
export const lobbyTracks = ["music_poppa", "music_turntable"] as const;
export function nextTrack(previous: number | undefined, random: number): number {
  return previous === undefined ? Math.floor(random * lobbyTracks.length) : 1 - previous;
}
export function quietGapMs(random: number): number {
  return 8_000 + 8_000 * random;
}

export const sunoCameo = "music_loading_suno";

export type NavigationTrack = (typeof lobbyTracks)[number] | typeof sunoCameo;

export function createNavigationPlaylist() {
  let landingUnavailable = false;
  let lastRegular: number | undefined;
  return {
    next(zone: MusicZone, random: number): NavigationTrack {
      if (zone === "home" && !landingUnavailable) return sunoCameo;
      return lobbyTracks[nextTrack(lastRegular, random)] ?? lobbyTracks[0];
    },
    start(track: NavigationTrack): void {
      if (track !== sunoCameo) lastRegular = lobbyTracks.indexOf(track);
    },
    skip(track: NavigationTrack): void {
      if (track === sunoCameo) landingUnavailable = true;
    },
  };
}
