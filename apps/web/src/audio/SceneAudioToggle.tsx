/** A one-tap local master mute in scenes with background music. */
import { useSyncExternalStore } from "react";
import { sceneAudioNeedsUnlock, toggleMasterMute, unlockAudio } from "./gameAudio";
import { subscribeAudioStatus } from "./audioStatusEvents";
import { masterMuted, subscribeMasterMute } from "./masterMutePreference";
import "./audio.css";

export function SceneAudioToggle(): React.JSX.Element {
  const muted = useSyncExternalStore(subscribeMasterMute, masterMuted);
  const awaitingTap = useSyncExternalStore(subscribeAudioStatus, sceneAudioNeedsUnlock);
  const label = awaitingTap ? "Enable game audio" : "Mute game audio";
  return (
    <button
      className="scene-audio-toggle"
      type="button"
      data-scene-audio-toggle
      data-awaiting-tap={awaitingTap || undefined}
      aria-label={label}
      aria-pressed={awaitingTap ? undefined : muted}
      title={muted ? "Unmute game audio" : label}
      onClick={() => {
        if (awaitingTap) unlockAudio();
        else toggleMasterMute();
      }}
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
      {awaitingTap && (
        <svg
          className="scene-audio-wave"
          viewBox="0 0 24 8"
          width="23"
          height="8"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M1 4h4l2-2 2 4 3-5 3 6 2-3h6"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}
