/** Keep a background preview solver coalesced and independent of the rendering loop. */
import { useEffect, useRef, useState } from "react";
import type { AimTrajectory, FlightPlannerRequest } from "./aimTrajectory";
import type { RangeSearch } from "./flightRangePlanner";

interface Request {
  search: RangeSearch;
  basis: string;
  key: string;
}
interface Preview {
  requested: Request;
  guide?: AimTrajectory | undefined;
}

export function aimRequestKey(search: RangeSearch | undefined): string | undefined {
  return requestFor(search)?.key;
}

function requestFor(search: RangeSearch | undefined): Request | undefined {
  if (!search) return;
  const { origin, launcher, heading, meters } = search;
  const basis = [
    origin.latitudeDeg,
    origin.longitudeDeg,
    origin.heightMeters,
    launcher.maxSpeed,
    launcher.range,
    launcher.ballisticCoefficient,
  ].join("/");
  return { search, basis, key: [basis, heading, meters].join("/") };
}

function comparable(a: Request, b: Request): boolean {
  const delta = ((a.search.heading - b.search.heading) * Math.PI) / 180;
  const closeHeading = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < Math.PI / 90;
  const closeDistance = Math.abs(a.search.meters - b.search.meters) <= b.search.meters * 0.08;
  return a.basis === b.basis && closeHeading && closeDistance;
}

export function useAimTrajectory(search: RangeSearch | undefined): AimTrajectory | undefined {
  const request = requestFor(search);
  const latest = useRef(request);
  const [preview, setPreview] = useState<Preview>();
  latest.current = request;

  useEffect(() => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./flightRange.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      return;
    }
    let pending: Request | undefined;
    let sent = "";
    const tick = (): void => {
      const next = latest.current;
      if (!next || pending || next.key === sent) return;
      pending = next;
      sent = next.key;
      const message: FlightPlannerRequest = { ...next.search, wantGuide: true };
      worker.postMessage(message);
    };
    worker.onmessage = (event: MessageEvent<{ guide?: AimTrajectory }>) => {
      if (!pending) return;
      const { guide } = event.data;
      setPreview({ requested: pending, guide: guide && { ...guide, key: pending.key } });
      pending = undefined;
    };
    worker.onerror = () => {
      pending = undefined;
    };
    const schedule = window.setInterval(tick, 85);
    return () => {
      window.clearInterval(schedule);
      worker.terminate();
    };
  }, []);

  // While the finger moves, use only recent solved geometry for nearby inputs.
  // Once it settles, the exact matching result replaces it without moving the camera.
  if (!request || !preview || !comparable(preview.requested, request)) return undefined;
  return preview.guide;
}
