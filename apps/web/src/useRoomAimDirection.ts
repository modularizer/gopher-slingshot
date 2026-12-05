/** Keep camera direction, shot direction, and local/paired loft policy in one place. */
import { useState } from "react";
import { launchElevationFromTilt } from "./rangeIntent";
import { useDeviceAim } from "./useDeviceAim";

interface AimDirection {
  heading: number;
  elevation: number;
}

/** Sensor and paired controls preserve automatic loft; manual aiming supplies a preferred pitch. */
export function useRoomAimDirection(initial: AimDirection) {
  const [heading, setHeading] = useState(initial.heading);
  const [elevation, setElevation] = useState(initial.elevation);
  const [paired, setPaired] = useState(false);
  const aim = useDeviceAim((reading) => {
    setHeading(reading.heading);
    setElevation((previous) => launchElevationFromTilt(previous, reading.elevation));
  }, false);

  function takeManualControl(): void {
    aim.disable();
    setPaired(false);
  }

  return {
    aim,
    heading,
    elevation,
    automaticLoft: aim.tracking || paired,
    onHeading: (value: number): void => {
      takeManualControl();
      setHeading(value);
    },
    onElevation: (value: number): void => {
      takeManualControl();
      setElevation(value);
    },
    receive: (direction: AimDirection): void => {
      aim.disable();
      setPaired(true);
      setHeading(direction.heading);
      setElevation(direction.elevation);
    },
  };
}
