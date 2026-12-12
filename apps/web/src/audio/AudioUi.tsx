/** Playback preferences and gopher-only subtitles, independent of room rules. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { audioPrefs, installAudio, lobbyMusic, setAudioPref, subscribeCaption } from "./gameAudio";
import { subscribeMusicCredit, sunoCreditPlaying } from "./musicCredit";
import { SceneAudioToggle } from "./SceneAudioToggle";
import { masterMuted, subscribeMasterMute } from "./masterMutePreference";
import type { MusicZone } from "./soundtrack";
import "./audio.css";

export function useLobbyMusic(zone: MusicZone, enabled = true): void {
  useEffect(() => (enabled ? lobbyMusic(zone) : undefined), [enabled, zone]);
}

export function AudioUi(): React.JSX.Element {
  const [caption, setCaption] = useState("");
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted, masterMuted);
  const credit = useSyncExternalStore(subscribeMusicCredit, sunoCreditPlaying);
  useEffect(installAudio, []);
  useEffect(() => subscribeCaption(setCaption), []);
  return (
    <>
      <div className="gopher-caption" aria-live="polite">
        {caption}
      </div>
      {muted && <SceneAudioToggle className="game-muted-fallback" />}
      {credit && <span className="navigation-music-credit">Music by Suno</span>}
    </>
  );
}

export function AudioSettings(): React.JSX.Element {
  const [prefs, setPrefs] = useState(audioPrefs);
  return (
    <fieldset className="audio-settings">
      <legend>Sound</legend>
      {(["music", "effects", "subtitles"] as const).map((kind) => (
        <label key={kind}>
          <input
            type="checkbox"
            checked={prefs[kind]}
            onChange={(event) => {
              setAudioPref(kind, event.currentTarget.checked);
              setPrefs(audioPrefs());
            }}
          />
          {{ music: "Music", effects: "Sound effects", subtitles: "Gopher subtitles" }[kind]}
        </label>
      ))}
    </fieldset>
  );
}
