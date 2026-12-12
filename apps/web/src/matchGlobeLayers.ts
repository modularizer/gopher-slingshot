/** Organize the shared globe into context dots, full routes, and a replaceable selected route. */
import { Color, Group } from "three";
import { globeLandingDots } from "./globeLandingDots";
import { addShot, disposeMesh, globeShotColor, surface, targetCross } from "./matchGlobeArt";
import type { MatchGlobeShot } from "./matchGlobeScene";

export function globeLayers(
  root: Group,
  shots: readonly MatchGlobeShot[],
  {
    animated,
    sharedArchive,
    landingOverview,
  }: { animated: boolean; sharedArchive: boolean; landingOverview: boolean },
) {
  const records = [...shots];
  const dots = landingOverview ? globeLandingDots(root) : undefined;
  const overlay = new Group();
  root.add(overlay);
  const makeArt = (shot: MatchGlobeShot) => {
    if (dots && shot.landing && !shot.trajectory?.length)
      dots.add(surface(shot.landing), new Color(globeShotColor(shot)));
    return addShot(shot, root, sharedArchive || landingOverview);
  };
  const targetArt = (target: MatchGlobeShot["target"]): void => {
    targetCross(root, surface(target), new Color("#e2e9d9"));
  };
  const art = records.map(makeArt);
  if (landingOverview && !sharedArchive && records[0]) targetArt(records[0].target);
  dots?.commit();
  if (animated) {
    dots?.visible(false);
    for (const entry of art) entry.group.visible = false;
  }
  return {
    records,
    dots,
    art,
    makeArt,
    targetArt,
    clearPaths(): void {
      for (const child of [...overlay.children]) {
        child.traverse(disposeMesh);
        child.removeFromParent();
      }
    },
    addPaths(batch: readonly MatchGlobeShot[]): void {
      for (const shot of batch)
        if (shot.trajectory?.length) addShot({ ...shot, landing: null }, overlay, true);
    },
  };
}
