/** Compute a reference launch with the game's terrain-aware range solver, off the UI thread. */
import { useEffect, useMemo, useState } from "react";
import {
  bearingDegrees,
  surfaceDistanceMeters,
  type AimError,
  type GeoPoint,
} from "@gopher/engine";
import { requestFlightPlan } from "./flightPlanningWorker";
import type { RangeSearch } from "./flightRangePlanner";
import { launchers } from "./locations";

export interface IdealLaunch {
  heading: number;
  meters: number;
  elevation?: number;
  alternateLauncher?: string;
  pending: boolean;
}

export function idealLaunchSearch(
  origin: GeoPoint,
  target: GeoPoint,
  launcherId: string,
  reference: AimError["reference"],
) {
  const meters = reference?.distanceMeters ?? surfaceDistanceMeters(origin, target);
  const heading = reference?.heading ?? bearingDegrees(origin, target);
  const launcher = launcherForRange(launcherId, meters);
  return {
    origin,
    launcher,
    heading,
    meters,
    alternateLauncher: launcher.id === launcherId ? undefined : launcher.name,
  };
}

function launcherForRange(launcherId: string, meters: number) {
  const fired = launchers.find(({ id }) => id === launcherId);
  if (fired && fired.range >= meters) return fired;
  return (
    launchers.find(({ range }) => range >= meters) ??
    launchers.reduce((best, option) => (option.range > best.range ? option : best))
  );
}

export function useIdealLaunch(
  origin: GeoPoint,
  target: GeoPoint,
  launcherId: string | undefined,
  reference: AimError["reference"],
): IdealLaunch | undefined {
  const search = useMemo(
    () => launcherId && idealLaunchSearch(origin, target, launcherId, reference),
    [origin, target, launcherId, reference],
  );
  const [resolved, setResolved] = useState<{ search: typeof search; elevation?: number }>();
  useEffect(() => {
    if (!search || search.meters < 1) return;
    const abort = new AbortController();
    const query: RangeSearch = { ...search, launcher: search.launcher };
    void requestFlightPlan(query, abort.signal).then(
      ({ plan }) => {
        if (!abort.signal.aborted)
          setResolved({ search, ...(plan && { elevation: plan.elevation }) });
      },
      () => {
        if (!abort.signal.aborted) setResolved({ search });
      },
    );
    return () => {
      abort.abort();
    };
  }, [search]);
  if (!search) return;
  const { heading, meters, alternateLauncher } = search;
  return {
    heading,
    meters,
    pending: meters >= 1 && resolved?.search !== search,
    ...(resolved?.search === search &&
      resolved.elevation !== undefined && {
        elevation: resolved.elevation,
        ...(alternateLauncher && { alternateLauncher }),
      }),
  };
}
