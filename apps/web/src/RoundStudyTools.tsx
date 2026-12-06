/** The aiming tools allowed by the room’s difficulty; neither changes the current shot. */
import type { ComponentProps } from "react";
import { AimGlobeControl } from "./AimGlobeControl";
import { CompassMenu } from "./CompassToggle";
import type { CompassMode } from "./compassPolicy";
import type { RoundAimProps } from "./RoundAim";

export function RoundStudyTools({
  props,
  compassMode,
  menu,
  onCalibrating,
  onChoose,
}: {
  props: RoundAimProps;
  compassMode: CompassMode;
  menu: Pick<ComponentProps<typeof CompassMenu>, "calibrator" | "phone" | "onAdjust">;
  onCalibrating: (open: boolean) => void;
  onChoose: (mode: CompassMode) => void;
}): React.JSX.Element | null {
  if (props.preparing) return null;
  return (
    <>
      {props.aimGlobe !== "off" && (
        <AimGlobeControl
          origin={props.origin}
          target={props.target}
          allowReveal={props.aimGlobe === "reveal"}
        />
      )}
      {props.compassRules.heading && (
        <CompassMenu
          rules={props.compassRules}
          mode={compassMode}
          {...menu}
          onCalibrating={onCalibrating}
          onChoose={onChoose}
        />
      )}
    </>
  );
}
