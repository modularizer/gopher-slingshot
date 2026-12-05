/** The selectable visual launch dioramas, independent of geographic origin and shot physics. */
export const launchScenes = [
  { id: "street", label: "Residential Park" },
  { id: "forest", label: "Pine forest" },
  { id: "empire", label: "Empire State Building" },
  { id: "summit", label: "Mountain summit" },
] as const;

export type LaunchSceneId = (typeof launchScenes)[number]["id"];

/** Default for new viewers and for older saved values, including the retired Practice Field. */
export const defaultLaunchScene: LaunchSceneId = "street";

export function launchScene(value: string | null): LaunchSceneId {
  return launchScenes.find(({ id }) => id === value)?.id ?? defaultLaunchScene;
}
