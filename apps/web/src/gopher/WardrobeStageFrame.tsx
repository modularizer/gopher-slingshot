/** Room status and role controls layered over either 3D wardrobe stage. */
import type { ReactNode } from "react";
import { SceneAudioToggle } from "../audio/SceneAudioToggle";
import { WardrobePoster } from "./WardrobePoster";
import "./turntable.css";

export function WardrobeStageFrame({
  children,
  stageControl,
  stageSettings,
  preview,
  posterIndex,
  onPosterSettled,
  claims,
}: {
  children: ReactNode;
  stageControl?: ReactNode;
  stageSettings?: ReactNode;
  preview: "loading" | "ready" | "unavailable";
  posterIndex?: number | undefined;
  onPosterSettled?: (() => void) | undefined;
  claims?: ReadonlyMap<string, string> | undefined;
}): React.JSX.Element {
  const hasPoster = posterIndex !== undefined;
  return (
    <div
      className="wardrobe-view"
      data-preview={preview}
      data-stage-control={stageControl ? true : undefined}
    >
      {children}
      {hasPoster && (
        <WardrobePoster index={posterIndex} claims={claims} onSettled={onPosterSettled} />
      )}
      {!hasPoster && preview !== "ready" && (
        <p
          className={stageControl ? "wardrobe-status wardrobe-audio-status" : "wardrobe-status"}
          role="status"
        >
          {preview === "loading" ? "Loading…" : "3D preview unavailable."}
        </p>
      )}
      {stageSettings && <div className="wardrobe-stage-settings">{stageSettings}</div>}
      {stageControl && (
        <>
          <div className="wardrobe-stage-control">{stageControl}</div>
          <SceneAudioToggle />
        </>
      )}
    </div>
  );
}
