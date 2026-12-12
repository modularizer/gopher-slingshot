/** Show the real local challenger path on the same textured globe as room results. */
import { useEffect, useRef, useState } from "react";
import { mountMatchGlobe, type MatchGlobeShot } from "../matchGlobeScene";
import "../matchGlobe.css";

export default function ChallengeGlobe({
  shot,
}: {
  shot: MatchGlobeShot;
}): React.JSX.Element | null {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountMatchGlobe>>(undefined);
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    try {
      scene.current = mountMatchGlobe(element, [shot], { compactResults: true });
    } catch {
      setAvailable(false);
    }
    return () => {
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [shot]);
  if (!available) return null;
  return (
    <div className="match-globe-viewport challenge-globe">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Your shot on the globe. Drag or use the arrow keys to rotate."
        onKeyDown={(event) => {
          if (scene.current?.nudge(event.key)) event.preventDefault();
        }}
      />
    </div>
  );
}
