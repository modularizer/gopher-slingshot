/** A local replay request survives round transitions without blocking the multiplayer room. */
import type { GeoPoint } from "@gopher/engine";
import type { LaunchPresentation } from "../gopher/launchPresentation";
import type { RoomReviewProps } from "../RoomResults";

export interface ReplayExportRequest {
  shot: LaunchPresentation;
  origin: GeoPoint;
  costume?: string | undefined;
  round: number;
}

let active: ReplayExportRequest | null = null;
const subscribers = new Set<() => void>();
export const activeReplayExport = (): ReplayExportRequest | null => active;
export const subscribeReplayExport = (fn: () => void): (() => void) => {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
};

export function showReplayExport(request: ReplayExportRequest | null): void {
  active = request;
  for (const fn of subscribers) fn();
}

export function replayRequest(
  props: RoomReviewProps,
  film: LaunchPresentation | undefined,
): ReplayExportRequest | undefined {
  if (!film) return;
  return {
    shot: film,
    origin: props.revealed?.adjusted.start ?? props.origin.point,
    costume: props.me?.costumeId,
    round: props.state.round + 1,
  };
}
