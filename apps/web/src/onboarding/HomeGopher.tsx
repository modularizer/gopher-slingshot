/** A tiny animated first paint, then a real playable Jerry on the room chooser. */
import { useEffect, useRef, useState } from "react";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { costumes } from "../gopher/costumes";
import "./GuideWelcomeArt.css";
import "./HomeGopher.css";

const poster = import.meta.env.BASE_URL + "guide/welcome.webp";

export function HomeGopher({ active = true }: { active?: boolean }): React.JSX.Element {
  const host = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [pokes, setPokes] = useState(0);
  const [actor, setActor] = useState("classic");
  const name = costumes.find(({ id }) => id === actor)?.name ?? "Jerry";

  useEffect(() => {
    setReady(false);
    const button = host.current;
    const target = canvas.current;
    if (!active || !button || !target) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let serial = 0;
    let dispose: (() => void) | undefined;
    let inView = false;

    function sync(): void {
      const ticket = ++serial;
      dispose?.();
      dispose = undefined;
      setReady(false);
      setActor("classic");
      if (!inView || motion.matches || backgroundAssetPolicy() !== "full") return;
      void import("./GuideWelcomeStage").then(
        ({ mountGuideWelcome }) => {
          if (ticket !== serial || !target || !button) return;
          dispose = mountGuideWelcome(target, setReady, button, setActor);
        },
        () => undefined,
      );
    }

    const observe = new IntersectionObserver(([entry]) => {
      const visible = entry?.isIntersecting ?? false;
      if (visible === inView) return;
      inView = visible;
      sync();
    });
    observe.observe(button);
    motion.addEventListener("change", sync);
    return () => {
      serial++;
      observe.disconnect();
      motion.removeEventListener("change", sync);
      dispose?.();
    };
  }, [active]);

  return (
    <button
      type="button"
      ref={host}
      className="guide-welcome-art home-gopher"
      data-live={ready ? "true" : undefined}
      aria-label={`Play with ${name}`}
      onClick={() => {
        setPokes((value) => value + 1);
      }}
    >
      <img className="guide-welcome-poster" src={poster} alt="" width="480" height="220" />
      <canvas ref={canvas} className="guide-welcome-canvas" aria-hidden="true" />
      <span className="home-gopher-sheen" aria-hidden="true" />
      <span className="home-gopher-invite" aria-hidden="true">
        <span>✦</span> Tap {name}
      </span>
      {pokes > 0 && (
        <span className="home-gopher-poke" key={pokes} aria-hidden="true">
          ✦
        </span>
      )}
    </button>
  );
}
