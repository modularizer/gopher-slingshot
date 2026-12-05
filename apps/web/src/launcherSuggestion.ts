/** Offer an adjacent launcher and keep the requested miles when changing tiers. */
import { launchers } from "./locations";
import { requestedRange } from "./rangeIntent";

/** Slingshots under this fraction of the target distance are hidden as hopelessly short. */
export const minRangeShare = 0.1;
/** Slingshots beyond this multiple of the target distance are hidden as absurdly long. */
export const maxRangeMultiple = 20;

/** Slingshots worth offering for a target; the one in hand always stays listed. */
export function launchersForTarget(targetMeters: number | undefined, currentId: string) {
  if (targetMeters === undefined || !(targetMeters > 0)) return launchers;
  return launchers.filter(
    ({ id, range }) =>
      id === currentId ||
      (range >= targetMeters * minRangeShare && range <= targetMeters * maxRangeMultiple),
  );
}

/** The biggest slingshot whose range is not over 20x the target; the smallest if all are. */
export function bestLauncherFor(targetMeters: number) {
  const fits = launchers.filter(({ range }) => range <= targetMeters * maxRangeMultiple);
  return fits[fits.length - 1] ?? launchers[0];
}

export function nextLauncher(id: string, step: -1 | 1, targetMeters?: number) {
  const list = launchersForTarget(targetMeters, id);
  const index = list.findIndex((launcher) => launcher.id === id);
  return index < 0 ? undefined : list[index + step];
}

export function transferredPull(range: number, pull: number, targetRange: number): number {
  const distance = requestedRange(range, pull);
  const targetMaximum = requestedRange(targetRange, 100);
  if (distance >= targetMaximum) return 100;
  return (distance / targetMaximum) * 100;
}

export function pullAfterLauncherSwitch(currentId: string, nextId: string, pull: number): number {
  const current = launchers.find(({ id }) => id === currentId);
  const next = launchers.find(({ id }) => id === nextId);
  return current && next ? transferredPull(current.range, pull, next.range) : pull;
}
