/** Room status and role controls layered over either 3D wardrobe stage. */
import type { ReactNode } from "react";
import { WardrobePoster, useCompactWardrobe } from "./WardrobePoster";
import "./turntable.css";

export function WardrobeStageFrame({
  children,
  stageControl,
  preview,
  posterIndex,
  claims,
}: {
  children: ReactNode;
  stageControl?: ReactNode;
  preview: "loading" | "ready" | "unavailable";
  posterIndex?: number | undefined;
  claims?: ReadonlyMap<string, string> | undefined;
}): React.JSX.Element {
  const compact = useCompactWardrobe();
  const hasPoster = compact && posterIndex !== undefined;
  return (
    <div
      className="wardrobe-view"
      data-preview={preview}
      data-stage-control={stageControl ? true : undefined}
    >
      {children}
      {hasPoster && <WardrobePoster index={posterIndex} claims={claims} />}
      {!hasPoster && preview !== "ready" && (
        <p className="wardrobe-status" role="status">
          {preview === "loading" ? "Loading…" : "3D preview unavailable."}
        </p>
      )}
      {stageControl && <div className="wardrobe-stage-control">{stageControl}</div>}
    </div>
  );
}
