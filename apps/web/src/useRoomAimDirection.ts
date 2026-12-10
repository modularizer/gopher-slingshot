/** Keep camera direction, shot direction, and local/paired loft policy in one place. */
import { useEffect, useRef, useState } from "react";
import { aimMotionHandoff } from "./aimMotionHandoff";
import { launchElevationFromTilt } from "./rangeIntent";
import {
  aimAfterPull,
  aimAfterTilt,
  aimForRound,
  type AimDirection,
  type LoadedAim,
} from "./loadedAim";
import type { RoomState } from "./room";
import { restrictElevation } from "./roomControls";
import type { RoomAimResume } from "./roomAimResume";
import { useDeviceAim } from "./useDeviceAim";

type Round = Pick<RoomState, "phase" | "round" | "shotMode"> | null;

function useLoadedAim(initial: RoomAimResume, state: Round) {
  const round = state?.phase === "aim" ? state.round : undefined;
  const phase = state?.phase;
  const [loaded, setLoaded] = useState<LoadedAim | undefined>(() =>
    initial.locked && initial.power > 0
      ? { heading: initial.heading, elevation: initial.elevation, round: initial.round }
      : undefined,
  );
  useEffect(() => {
    if (phase && phase !== "aim") setLoaded(undefined);
  }, [phase]);
  return {
    anchor: aimForRound(loaded, round),
    followTilt: (reading: number): void => {
      setLoaded((previous) => aimAfterTilt(previous, round, reading));
    },
    clear: (): void => {
      setLoaded(undefined);
    },
    commit: (direction: AimDirection, power: number): void => {
      if (round !== undefined)
        setLoaded((previous) => aimAfterPull(previous, round, direction, power));
    },
  };
}

function automaticLoftFor(
  phoneMode: boolean,
  locked: boolean,
  tracking: boolean,
  paired: boolean,
): boolean {
  return paired || (phoneMode && (locked || tracking));
}

function phoneCameraHeading(
  phase: RoomState["phase"] | undefined,
  anchor: LoadedAim | undefined,
  aim: ReturnType<typeof useDeviceAim>,
  heading: number,
): number | undefined {
  if (!aim.enabled || aim.manual) return undefined;
  return anchor || phase === "reveal" || phase === "complete" ? heading : undefined;
}

/** Sensor and paired controls preserve automatic loft; manual aiming supplies a preferred pitch. */
export function useRoomAimDirection(initial: RoomAimResume, state: Round, phoneMode: boolean) {
  const [heading, setHeading] = useState(initial.heading);
  const [elevation, setElevation] = useState(() =>
    restrictElevation(state?.shotMode, initial.elevation),
  );
  const [paired, setPaired] = useState(false);
  const { anchor, clear, commit, followTilt } = useLoadedAim(initial, state);
  const handingOver = useRef<ReturnType<typeof aimMotionHandoff> | undefined>(undefined);
  const active = useRef(state);
  active.current = state;
  const aim = useDeviceAim(
    (reading) => {
      if (handingOver.current && !handingOver.current(reading)) return;
      handingOver.current = undefined;
      followTilt(restrictElevation(active.current?.shotMode, reading.elevation));
      setHeading(reading.heading);
      setElevation((previous) => launchElevationFromTilt(previous, reading.elevation));
    },
    false,
    state?.phase === "aim",
    phoneMode,
  );

  function takeManualControl(): void {
    handingOver.current = undefined;
    clear();
    // A drag during a sensor outage is not an opt-out. Keep listening so phone aim resumes.
    setPaired(false);
  }

  const shotElevation = restrictElevation(state?.shotMode, anchor?.elevation ?? elevation);
  return {
    aim,
    heading: anchor?.heading ?? heading,
    elevation: shotElevation,
    automaticLoft: automaticLoftFor(phoneMode, Boolean(anchor), aim.tracking, paired),
    phoneCameraHeading: phoneCameraHeading(state?.phase, anchor, aim, heading),
    locked: Boolean(anchor),
    commitPull: (power: number): void => {
      if (aim.enabled && !aim.manual) commit({ heading, elevation: shotElevation }, power);
    },
    startPhone: (power: number, choose: () => void): void => {
      if (phoneMode) {
        void aim.enable();
        return;
      }
      const shot = {
        heading: anchor?.heading ?? heading,
        elevation: shotElevation,
      };
      void aim.enable(false, () => {
        if (active.current?.phase !== "aim" || active.current.round !== state?.round) return false;
        commit(shot, power);
        handingOver.current = aimMotionHandoff();
        choose();
        return true;
      });
    },
    turnOff: (): void => {
      if (anchor) {
        setHeading(anchor.heading);
        setElevation(anchor.elevation);
      }
      handingOver.current = undefined;
      clear();
      aim.turnOff();
    },
    onHeading: (value: number): void => {
      takeManualControl();
      setHeading(value);
    },
    onElevation: (value: number): void => {
      takeManualControl();
      setElevation(restrictElevation(state?.shotMode, value));
    },
    receive: (direction: AimDirection): void => {
      takeManualControl();
      aim.disable();
      setPaired(true);
      setHeading(direction.heading);
      setElevation(restrictElevation(state?.shotMode, direction.elevation));
    },
  };
}
