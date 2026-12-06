/** Modal map for studying the round's geography without changing the current aim. */
import { surfaceDistanceMeters, type GeoPoint } from "@gopher/engine";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { JSX } from "react";
import { bearingDegrees } from "./bearing";
import { createAimGlobe } from "./aimGlobeRenderer";
import type { Place } from "./places/place";
import { displayRange } from "./rangeIntent";
import "./aimGlobeDialog.css";

interface AimGlobeProps {
  origin: Place;
  target: Place;
  onClose: () => void;
  allowReveal: boolean;
}

function coordinates(point: GeoPoint): string {
  const format = (value: number, positive: string, negative: string): string =>
    `${Math.abs(value).toFixed(2)}° ${value < 0 ? negative : positive}`;
  return `${format(point.latitudeDeg, "N", "S")}, ${format(point.longitudeDeg, "E", "W")}`;
}

function RouteInfo({ origin, target }: { origin: GeoPoint; target: GeoPoint }): JSX.Element {
  const distance = surfaceDistanceMeters(origin, target);
  if (distance < 1) return <>Launch and target are at the same location</>;
  const heading = Math.round(bearingDegrees(origin, target)) % 360;
  return (
    <>
      <span className="aim-globe-dots" aria-hidden="true" />
      {heading}° initial bearing · {displayRange(distance)}
    </>
  );
}

function useRouteReveal(
  allowReveal: boolean,
  origin: GeoPoint,
  target: GeoPoint,
): readonly [boolean, () => void] {
  const [revealed, setRevealed] = useState<{ origin: GeoPoint; target: GeoPoint }>();
  const visible = allowReveal && revealed?.origin === origin && revealed.target === target;
  // Revoking permission or changing locations clears the choice. A hint must be opted into again.
  if (revealed && !visible) setRevealed(undefined);
  return [
    visible,
    () => {
      if (allowReveal) setRevealed(visible ? undefined : { origin, target });
    },
  ];
}

interface RevealFooterProps {
  origin: GeoPoint;
  target: GeoPoint;
  visible: boolean;
  onToggle: () => void;
}

function RevealFooter({ origin, target, visible, onToggle }: RevealFooterProps): JSX.Element {
  return (
    <footer className="aim-globe-footer">
      <button
        type="button"
        className="secondary aim-globe-reveal"
        onClick={onToggle}
        aria-expanded={visible}
      >
        {visible ? "Hide optimal path" : "Reveal optimal path"}
      </button>
      <span className="aim-globe-route-info" role="status">
        {visible && <RouteInfo origin={origin} target={target} />}
      </span>
    </footer>
  );
}

export default function AimGlobeDialog({
  origin,
  target,
  onClose,
  allowReveal,
}: AimGlobeProps): JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const originLabel = useRef<HTMLSpanElement>(null);
  const targetLabel = useRef<HTMLSpanElement>(null);
  const scene = useRef<ReturnType<typeof createAimGlobe>>(null);
  const titleId = useId();
  const instructionsId = useId();
  const [routeVisible, toggleRoute] = useRouteReveal(allowReveal, origin.point, target.point);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, []);

  useEffect(() => {
    const viewport = canvas.current;
    const start = originLabel.current;
    const end = targetLabel.current;
    if (!viewport || !start || !end) return;
    let active = true;
    const onUnavailable = (): void => {
      if (!active) return;
      viewport.dataset.ready = "false";
      setUnavailable(true);
    };
    try {
      scene.current = createAimGlobe(
        viewport,
        { origin: start, target: end },
        origin.point,
        target.point,
      );
      viewport.dataset.ready = "true";
    } catch {
      queueMicrotask(onUnavailable);
    }
    viewport.addEventListener("webglcontextlost", onUnavailable);
    return () => {
      active = false;
      viewport.removeEventListener("webglcontextlost", onUnavailable);
      scene.current?.dispose();
      scene.current = null;
      delete viewport.dataset.ready;
    };
  }, [origin.point, target.point]);

  useLayoutEffect(() => {
    scene.current?.reveal(routeVisible);
    return () => {
      scene.current?.reveal(false);
    };
  }, [routeVisible]);

  return (
    <dialog
      ref={dialog}
      className="aim-globe-dialog"
      data-route-visible={routeVisible}
      data-allow-reveal={allowReveal}
      aria-labelledby={titleId}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
    >
      <header className="aim-globe-header">
        <div>
          <h2 id={titleId}>Aiming globe</h2>
          {!unavailable && <p id={instructionsId}>Drag to rotate · Pinch or scroll to zoom</p>}
        </div>
        <button
          className="aim-globe-close secondary"
          aria-label="Close aiming globe"
          type="button"
          onClick={() => dialog.current?.close()}
          autoFocus
        >
          ×
        </button>
      </header>
      <div className="aim-globe-viewport">
        <canvas
          tabIndex={unavailable ? -1 : 0}
          ref={canvas}
          aria-hidden={unavailable || undefined}
          aria-label="Interactive Earth. Arrow keys rotate; plus and minus zoom."
          aria-describedby={!unavailable ? instructionsId : undefined}
        />
        <span ref={originLabel} className="aim-globe-pin is-origin" aria-hidden="true" hidden>
          Launch
        </span>
        <span ref={targetLabel} className="aim-globe-pin is-target" aria-hidden="true" hidden>
          Target
        </span>
        {unavailable && (
          <p className="aim-globe-unavailable">
            3D isn’t available on this device. You can still see the locations below.
          </p>
        )}
      </div>
      <div className="aim-globe-places">
        {(
          [
            ["origin", "Launch from", origin],
            ["target", "Target", target],
          ] as const
        ).map(([kind, label, place]) => (
          <div className={`aim-globe-place is-${kind}`} key={kind}>
            {unavailable ? (
              <div>
                <small>{label}</small>
                <strong>{place.name}</strong>
                <span>{coordinates(place.point)}</span>
              </div>
            ) : (
              <button
                type="button"
                className="secondary"
                onClick={() => scene.current?.focus(kind)}
                title={`Center globe on ${place.name}`}
              >
                <small>{label}</small>
                <strong>{place.name}</strong>
              </button>
            )}
          </div>
        ))}
      </div>
      {allowReveal && (
        <RevealFooter
          origin={origin.point}
          target={target.point}
          visible={routeVisible}
          onToggle={toggleRoute}
        />
      )}
    </dialog>
  );
}
