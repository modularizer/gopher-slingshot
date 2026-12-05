/** Full straight-line digging distance from the engine’s raw chord preview. */
import { useMemo } from "react";
import type { GeoPoint } from "@gopher/engine";
import { previewAim, type PreviewLauncher } from "./aimPreview";
import { displayRange } from "./rangeIntent";

interface Props {
  origin: GeoPoint;
  launcher: PreviewLauncher;
  heading: number;
  elevation: number;
}

export function RangePreview(props: Props): React.JSX.Element {
  const preview = useMemo(
    () =>
      previewAim(
        props.origin,
        props.launcher,
        props.heading,
        props.elevation,
        100,
        undefined,
        true,
      ),
    [props.origin, props.launcher, props.heading, props.elevation],
  );
  const landed = preview.status === "landed";
  return (
    <dl className="range-preview" aria-label="Predicted tunnel length">
      <dt>{landed ? "Tunnel length" : "No ground intersection"}</dt>
      <dd className="range-value">
        {landed ? displayRange(preview.travelMeters) : "Aim down farther"}
      </dd>
      <dd className="range-detail">
        {landed ? "Straight through Earth to the surface" : "This line does not enter Earth"}
      </dd>
    </dl>
  );
}
