/** Room status and role controls layered over either 3D wardrobe stage. */
import type { ReactNode } from "react";
import "./turntable.css";

export function WardrobeStageFrame({
  children,
  stageControl,
  preview,
}: {
  children: ReactNode;
  stageControl?: ReactNode;
  preview: "loading" | "ready" | "unavailable";
}): React.JSX.Element {
  return (
    <div
      className="wardrobe-view"
      data-preview={preview}
      data-stage-control={stageControl ? true : undefined}
    >
      {children}
      {preview !== "ready" && (
        <p className="wardrobe-status" role="status">
          {preview === "loading" ? "Loading…" : "3D preview unavailable."}
        </p>
      )}
      {stageControl && <div className="wardrobe-stage-control">{stageControl}</div>}
    </div>
  );
}
