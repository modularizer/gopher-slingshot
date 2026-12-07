/** Round scenery and readable headings never depend on the hidden target. */
import { defaultLaunchScene, launchScenes, type LaunchSceneId } from "./gopher/launchScenes";
import { wrapHeading } from "./controls";

const compass = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export function headingDisplay(heading: number) {
  const degrees = wrapHeading(Math.round(heading));
  const cardinal = compass[Math.round(degrees / 45) % compass.length] ?? "N";
  return { degrees, cardinal };
}

export function roundScenery(round: number): LaunchSceneId {
  return launchScenes[round % launchScenes.length]?.id ?? defaultLaunchScene;
}

/** A starting tier for the collection, not the particular hidden destination. */
export function startingLauncher(modeId: string | undefined): string {
  return modeId === "usa" || modeId === "stadiums" ? "continent" : "planet";
}
