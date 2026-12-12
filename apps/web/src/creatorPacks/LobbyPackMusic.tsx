/** Play a selected course pack's lobby soundtrack after local consent, not on receipt. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLobbyMusic } from "../audio/AudioUi";
import { audioPrefs } from "../audio/gameAudio";
import { subscribeAudioStatus } from "../audio/audioStatusEvents";
import { masterMuted, subscribeMasterMute } from "../audio/masterMutePreference";
import type { RoomState } from "../room";
import { packEnabled, savedPacks, watchPackLibrary } from "./library";
import { IsolatedAudio } from "./PackAudio";
import { readPackFile, type LoadedPack } from "./readPack";

interface ResolvedMusic {
  key: string;
  loaded: LoadedPack;
  path: string;
}

function musicEnabled(): boolean {
  return audioPrefs().music;
}

function visible(): boolean {
  return !document.hidden;
}

function subscribeVisibility(change: () => void): () => void {
  document.addEventListener("visibilitychange", change);
  return () => {
    document.removeEventListener("visibilitychange", change);
  };
}

function acceptedCourse(state: RoomState, localId?: string) {
  if (state.phase !== "lobby" || !localId || state.courseReceipts?.[localId] !== true) return;
  return state.courseRequirement;
}

function useResolvedMusic(key?: string, hash?: string, packId?: string) {
  const [resolved, setResolved] = useState<ResolvedMusic>();
  useEffect(() => {
    if (!key || !hash || !packId) return;
    let revision = 0;
    const resolvedKey = key;
    function refresh(): void {
      const check = ++revision;
      void (async () => {
        const file = (await savedPacks()).find(
          (item) => item.hash === hash && packEnabled(item),
        )?.file;
        const bundle = file ? await readPackFile(file) : undefined;
        const loaded =
          bundle?.fingerprint === hash
            ? bundle?.members.find(({ pack }) => pack.id === packId)
            : undefined;
        const clip = loaded?.pack.clips?.find(({ phase }) => phase === "lobby");
        return loaded && clip ? { key: resolvedKey, loaded, path: clip.sound } : undefined;
      })().then(
        (candidate) => {
          if (revision === check) setResolved(candidate);
        },
        () => {
          if (revision === check) setResolved(undefined);
        },
      );
    }
    refresh();
    const unwatch = watchPackLibrary(refresh);
    return () => {
      ++revision;
      unwatch();
    };
  }, [key, hash, packId]);
  return resolved?.key === key ? resolved : undefined;
}

export function LobbyPackMusic({ state, localId }: { state: RoomState; localId?: string }) {
  const requirement = acceptedCourse(state, localId);
  const key = requirement
    ? state.code + "/" + requirement.hash + "/" + requirement.packId
    : undefined;
  const [playing, setPlaying] = useState("");
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted);
  const music = useSyncExternalStore(subscribeAudioStatus, musicEnabled);
  const shown = useSyncExternalStore(subscribeVisibility, visible);
  const enabledKey = music && !muted && shown ? key : undefined;
  const selected = useResolvedMusic(enabledKey, requirement?.hash, requirement?.packId);
  // Keep the bundled soundtrack until the isolated player actually starts.
  useLobbyMusic("lobby", !selected || selected.key !== playing);
  useEffect(() => {
    if (!selected) setPlaying("");
  }, [selected]);
  return selected ? (
    <IsolatedAudio
      key={selected.key}
      loaded={selected.loaded}
      path={selected.path}
      music={(active) => {
        setPlaying(active ? selected.key : "");
      }}
    />
  ) : null;
}
