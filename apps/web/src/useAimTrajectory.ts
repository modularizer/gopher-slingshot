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
  const { origin, launcher, heading, meters, preferredElevation } = search;
  const basis = [
    origin.latitudeDeg,
    origin.longitudeDeg,
    origin.heightMeters,
    launcher.maxSpeed,
    launcher.range,
    launcher.ballisticCoefficient,
  ].join("/");
  return { search, basis, key: [basis, heading, meters, preferredElevation].join("/") };
}

function comparable(a: Request, b: Request): boolean {
  const delta = ((a.search.heading - b.search.heading) * Math.PI) / 180;
  const closeHeading = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < Math.PI / 90;
  const closeDistance = Math.abs(a.search.meters - b.search.meters) <= b.search.meters * 0.08;
  const from = a.search.preferredElevation;
  const to = b.search.preferredElevation;
  const closeElevation =
    from === to || (from !== undefined && to !== undefined && Math.abs(from - to) < 1);
  return a.basis === b.basis && closeHeading && closeDistance && closeElevation;
}

export function useAimTrajectory(search: RangeSearch | undefined): AimTrajectory | undefined {
  const request = requestFor(search);
  const latest = useRef(request);
  const [preview, setPreview] = useState<Preview>();
  latest.current = request;

  const wake = useRef<(() => void) | undefined>(undefined);
  // Nothing runs while there is nothing to solve (digging, zero pull): the worker is created on
  // the first real request, and a timer exists only between a change and its throttled send.
  useEffect(() => {
    let worker: Worker | undefined;
    let broken = false;
    let pending: Request | undefined;
    let sent = "";
    let timer: number | undefined;
    const open = (): Worker | undefined => {
      if (worker || broken) return worker;
      try {
        worker = new Worker(new URL("./flightRange.worker.ts", import.meta.url), {
          type: "module",
        });
      } catch {
        broken = true;
        return undefined;
      }
      worker.onmessage = (event: MessageEvent<{ guide?: AimTrajectory }>) => {
        if (!pending) return;
        const { guide } = event.data;
        setPreview({ requested: pending, guide: guide && { ...guide, key: pending.key } });
        pending = undefined;
        schedule();
      };
      worker.onerror = () => {
        pending = undefined;
      };
      return worker;
    };
    const tick = (): void => {
      timer = undefined;
      const next = latest.current;
      if (!next || pending || next.key === sent) return;
      const channel = open();
      if (!channel) return;
      pending = next;
      sent = next.key;
      const message: FlightPlannerRequest = { ...next.search, wantGuide: true };
      channel.postMessage(message);
    };
    function schedule(): void {
      timer ??= window.setTimeout(tick, 85);
    }
    wake.current = schedule;
    schedule();
    return () => {
      wake.current = undefined;
      window.clearTimeout(timer);
      worker?.terminate();
    };
  }, []);
  const requestKey = request?.key;
  useEffect(() => {
    wake.current?.();
  }, [requestKey]);

  // While the finger moves, use only recent solved geometry for nearby inputs.
  // Once it settles, the exact matching result replaces it without moving the camera.
  if (!request || !preview || !comparable(preview.requested, request)) return undefined;
  return preview.guide;
}
