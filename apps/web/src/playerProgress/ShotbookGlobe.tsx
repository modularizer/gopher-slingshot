/** An untimed, rotatable view of the player's real saved shot, using the results renderer. */
import { useEffect, useRef, useState } from "react";
import { mountMatchGlobe } from "../matchGlobeScene";
import type { MeasuredShot } from "./measure";
import { shotbookRoute } from "./shotbookRoute";

export default function ShotbookGlobe({ shot }: { shot: MeasuredShot }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<ReturnType<typeof mountMatchGlobe>>(undefined);
  const [state, setState] = useState<"loading" | "route" | "landing" | "unavailable">("loading");
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const unavailable = () => {
      setState("unavailable");
    };
    try {
      const route = shotbookRoute(shot);
      if (!route) {
        unavailable();
        return;
      }
      const hasPath = (route.trajectory?.length ?? 0) > 1;
      mounted.current = mountMatchGlobe(element, [route], {
        landingOverview: !hasPath,
        portrait: true,
      });
      setState(hasPath ? "route" : "landing");
      element.addEventListener("webglcontextlost", unavailable);
    } catch {
      unavailable();
    }
    return () => {
      element.removeEventListener("webglcontextlost", unavailable);
      mounted.current?.dispose();
      mounted.current = undefined;
    };
  }, [shot]);

  return (
    <div className="shotbook-globe" data-shotbook-globe={state}>
      {state === "unavailable" && <span className="shotbook-globe-status">Globe unavailable</span>}
      <canvas
        ref={canvas}
        hidden={state === "unavailable"}
        aria-label={
          state === "route"
            ? "Your best shot route on a rotatable globe"
            : "Your saved landing and target on a rotatable globe"
        }
        title="Drag to rotate · Scroll or pinch to zoom"
        tabIndex={state === "route" || state === "landing" ? 0 : -1}
        onKeyDown={(event) => {
          if (mounted.current?.nudge(event.key)) event.preventDefault();
        }}
      />
    </div>
  );
}
