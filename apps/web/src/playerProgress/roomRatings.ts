/** Ratings tied only to a verified sender in the current room, never to their display name. */
import { useEffect, useSyncExternalStore, useState } from "react";
import type { RoomPeerProfile } from "./roomPeerProfiles";
import type { RatingSample } from "./peerRatings";
import { canRunSupplemental, onSupplementalBudget } from "../supplementalBudget";
import { readRatingSummary } from "./ratingSummary";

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
  const [own, setOwn] = useState<{ rating: number; shots: number }>();
  useEffect(() => {
    if (!localId || phase !== "lobby") return;
    let live = true;
    const unsubscribe = onSupplementalBudget((ready) => {
      if (!ready) return;
      void readRatingSummary().then((value) => {
        if (live && value && canRunSupplemental())
          setOwn(value.rating === null ? undefined : { rating: value.rating, shots: value.shots });
      });
    });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [code, localId, phase]);
  return { peers, own, profiles: publicProfiles };
}
