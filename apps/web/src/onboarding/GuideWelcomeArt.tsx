/** Lightweight illustrated welcome, enhanced by a real rig where animation is welcome. */
import { useEffect, useRef, useState } from "react";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import "./GuideWelcomeArt.css";

const poster = import.meta.env.BASE_URL + "guide/welcome.webp";

function allowLiveWelcome(motion: MediaQueryList): boolean {
  return (
    !motion.matches &&
    backgroundAssetPolicy() === "full" &&
    typeof WebGL2RenderingContext !== "undefined"
  );
}

/** Show an actual stage render immediately, then swap only after the first live paint. */
export function GuideWelcomeArt(): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const target = canvas.current;
    const still = image.current;
    if (!target || !still) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let generation = 0;
    let dispose: (() => void) | undefined;
    let frame = 0;
    let visible = false;
    let imageSettled = still.complete;

    function stop(): void {
      generation++;
      cancelAnimationFrame(frame);
      dispose?.();
      dispose = undefined;
    }

    function schedule(): void {
      stop();
      setReady(false);
      if (!target || !visible || !imageSettled || !allowLiveWelcome(motion)) return;
      const token = generation;
      // Let the browser paint the unloaded image frame before importing Three or a rig.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          void import("./GuideWelcomeStage").then(
            ({ mountGuideWelcome }) => {
              if (generation === token) dispose = mountGuideWelcome(target, setReady);
            },
            () => {
              if (generation === token) setReady(false);
            },
          );
        });
      });
    }

    function settled(): void {
      imageSettled = true;
      schedule();
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (visible || !entry?.isIntersecting) return;
      visible = true;
      observer.disconnect();
      schedule();
    });
    observer.observe(target);
    still.addEventListener("load", settled, { once: true });
    still.addEventListener("error", settled, { once: true });
    motion.addEventListener("change", schedule);
    return () => {
      stop();
      observer.disconnect();
      still.removeEventListener("load", settled);
      still.removeEventListener("error", settled);
      motion.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <div className="guide-welcome-art" data-live={ready ? "true" : undefined} aria-hidden="true">
      <img
        ref={image}
        className="guide-welcome-poster"
        src={poster}
        alt=""
        width="480"
        height="220"
      />
      <canvas ref={canvas} className="guide-welcome-canvas" />
    </div>
  );
}
