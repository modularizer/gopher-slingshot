/** Ratings tied only to a verified sender in the current room, never to their display name. */
import { useEffect, useSyncExternalStore, useState } from "react";
import type { RoomPeerProfile } from "./roomPeerProfiles";
import type { RatingSample } from "./peerRatings";
import { onShotHistoryChange } from "./historyDb";
import { readOwnRating, type PlayerRating } from "./ratingSummary";

type RoomRatings = ReadonlyMap<string, RatingSample>;
const empty: RoomRatings = new Map();
const rooms = new Map<string, RoomRatings>();
type RoomProfiles = ReadonlyMap<string, RoomPeerProfile>;
const emptyProfiles: RoomProfiles = new Map();
const profiles = new Map<string, RoomProfiles>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(code: string, value: RoomRatings): void {
  rooms.delete(code);
  if (value.size) rooms.set(code, value);
  for (const key of rooms.keys()) {
    if (rooms.size <= 8) break;
    rooms.delete(key);
  }
  for (const fn of listeners) fn();
}

/** The bound room channel may make a rating visible alongside an existing player ID. */
export function rememberRoomRating(code: string, playerId: string, sample: RatingSample): void {
  const next = new Map(rooms.get(code));
  next.set(playerId, sample);
  update(code, next);
}

/** Session-only profiles: no persistence or cross-room forwarding. */
export function rememberRoomPeerProfile(
  code: string,
  playerId: string,
  profile: RoomPeerProfile,
): void {
  const next = new Map(profiles.get(code));
  if (!next.has(playerId) && next.size >= 128) return;
  next.set(playerId, profile);
  profiles.delete(code);
  profiles.set(code, next);
  for (const key of profiles.keys()) {
    if (profiles.size <= 8) break;
    profiles.delete(key);
  }
  for (const fn of listeners) fn();
}

export function forgetRoomRatings(code: string): void {
  const removed = profiles.delete(code);
  if (removed || rooms.has(code)) update(code, empty);
}

/** Use the same entry for a peer's badge and profile. The detail packet can arrive first. */
export function displayedPeerRating(
  profiles: RoomProfiles,
  peers: RoomRatings,
  id: string,
): PlayerRating | undefined {
  const profile = profiles.get(id);
  if (profile && profile.rating !== null) return { rating: profile.rating, shots: profile.shots };
  return peers.get(id);
}

export function useRoomRatings(code: string, localId: string | undefined, phase: string) {
  const peers = useSyncExternalStore(
    subscribe,
    () => rooms.get(code) ?? empty,
    () => empty,
  );
  const publicProfiles = useSyncExternalStore(
    subscribe,
    () => profiles.get(code) ?? emptyProfiles,
    () => emptyProfiles,
  );
  const [own, setOwn] = useState<PlayerRating | null>();
  useEffect(() => {
    if (!localId || phase !== "lobby") return;
    let revision = 0;
    const refresh = () => {
      const current = ++revision;
      void readOwnRating()
        .then((value) => {
          if (current === revision) setOwn(value);
        })
        .catch(() => undefined);
    };
    const unsubscribe = onShotHistoryChange(refresh);
    refresh();
    return () => {
      ++revision;
      unsubscribe();
    };
  }, [code, localId, phase]);
  return { peers, own, profiles: publicProfiles };
}
