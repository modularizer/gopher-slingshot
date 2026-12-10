/** Keep the role toggle in the same corner when the room is being watched. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { mountObserverStage } from "./gopher/observerStage";
import "./roomObserver.css";
import { WardrobeStageFrame } from "./gopher/WardrobeStageFrame";

export function RoomObserverSeat({
  control,
  stageSettings,
  onSettled,
}: {
  control: ReactNode;
  stageSettings?: ReactNode;
  onSettled?: ((full: boolean) => void) | undefined;
}): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    if (status !== "loading") onSettled?.(false);
  }, [status, onSettled]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    try {
      return mountObserverStage(element, setStatus);
    } catch {
      setStatus("unavailable");
      return;
    }
  }, []);

  return (
    <section className="wardrobe-inline room-observer-seat" aria-label="Observer seat">
      <WardrobeStageFrame preview={status} stageControl={control} stageSettings={stageSettings}>
        <canvas ref={canvas} aria-label="3D observer gopher wearing glasses" role="img" />
      </WardrobeStageFrame>
    </section>
  );
}
