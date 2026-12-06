/** A one-tap local master mute in scenes with background music. */
import { useSyncExternalStore } from "react";
import { toggleMasterMute } from "./gameAudio";
import { masterMuted, subscribeMasterMute } from "./masterMutePreference";
import "./audio.css";

export function SceneAudioToggle(): React.JSX.Element {
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted);
  return (
    <button
      className="scene-audio-toggle"
      type="button"
      aria-label="Mute game audio"
      aria-pressed={muted}
      title={muted ? "Unmute game audio" : "Mute game audio"}
      onClick={toggleMasterMute}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          {muted ? (
            <path d="m16 9 5 6m0-6-5 6" />
          ) : (
            <>
              <path d="M15 9a4 4 0 0 1 0 6" />
              <path d="M18 6a8 8 0 0 1 0 12" />
            </>
          )}
        </g>
      </svg>
    </button>
  );
}
