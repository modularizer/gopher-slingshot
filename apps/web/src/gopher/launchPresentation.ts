/** Near-camera choreography only. Geographic motion is rendered by the engine replay separately. */
import type { JourneyCameo, ReplayCameo } from "../sponsors/cameoSchedule";
import type { BullseyeGag } from "../bullseyeGag";
import type { GeoPoint } from "@gopher/engine";
import type { CinematicOptions } from "./cinematicFlight";
import type { SabotageKind } from "../roomSabotage";
import type { WildTerrain } from "./wildLandingTerrain";
import type { LaunchSceneId } from "./launchScenes";

export interface LaunchPresentation {
  launcher: string;
  /** Cosmetic next-turn prank, never an input to the shot simulator. */
  sabotage?: Exclude<SabotageKind, "goose-inspector"> | undefined;
  scenery?: LaunchSceneId;
  power: number;
  elevation: number;
  mode: "flight" | "tunnel";
  cinematic?: CinematicOptions;
  arrival?: GeoPoint;
  arrivalRadius?: number;
  arrivalHeading?: number;
  arrivalTerrain?: WildTerrain;
  /** Animation Studio can stage a rescue without a geographic or scored shot. */
  rescuePreview?: boolean;
  /** Local landing theater, independent of the authoritative shot score. */
  bullseye?: BullseyeGag | undefined;
  /** Review-branch prop gag, selected once per scheduled round. Never affects the shot. */
  cameo?: ReplayCameo | undefined;
  /** An eligible low-cost alternative if the first choice cannot play. */
  fallbackCameo?: ReplayCameo | undefined;
  builtInCameo?: "flight-pocket-map" | undefined;
  /** A separate mid-trip act which can play in front of a landing gag. */
  journeyCameo?: JourneyCameo | undefined;
}
export interface ExitPose {
  lift: number;
  distance: number;
  pitch: number;
}
export function exitPose(
  mode: LaunchPresentation["mode"],
  elapsed: number,
  elevation: number,
): ExitPose {
  const time = Math.max(0, elapsed);
  const pitch = (Math.max(-89, Math.min(89, elevation)) * Math.PI) / 180;
  const forward = 1.25 + Math.cos(pitch) * 5.4;
  if (mode === "tunnel") {
    // A small opening hop clears the same saddle before the forward, downward dig.
    const dive = Math.max(0, time - (0.07 + Math.abs(Math.sin(pitch)) * 0.065));
    const throatLift = 0.18 * (1 - Math.exp(-33 * time));
    const peel = (0.2 + Math.abs(Math.sin(pitch)) * 0.14) * (1 - Math.exp(-30 * time));
    return {
      lift: throatLift + Math.sin(pitch) * 5.2 * dive - 5.6 * dive * dive,
      distance: peel + forward * time + Math.cos(pitch) * 1.8 * time * time,
      pitch,
    };
  }
  const steepClearance = 0.065 * Math.sin(pitch) ** 3 * (1 - Math.exp(-28 * time));
  return {
    // A quick opening lift takes the feet away from the fork throat visible in the close-up.
    lift:
      steepClearance +
      0.14 * (1 - Math.exp(-22 * time)) +
      Math.sin(pitch) * (5.2 * time + 1.4 * time * time),
    distance:
      0.17 * Math.cos(pitch) ** 2 * (1 - Math.exp(-30 * time)) +
      1.2 * time +
      Math.cos(pitch) * (6.6 * time + 1.8 * time * time),
    pitch,
  };
}

/** Blend the seated pose only after the body has started to clear the physical saddle. */
export function airborneBlend(seconds: number): number {
  const progress = Math.max(0, Math.min(1, (seconds - 0.055) / 0.14));
  return progress * progress * (3 - 2 * progress);
}
