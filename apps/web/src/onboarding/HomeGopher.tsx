/** A tiny animated first paint, then a real playable Jerry on the room chooser. */
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { playCue } from "../audio/gameAudio";
import { SceneAudioToggle } from "../audio/SceneAudioToggle";
import { backgroundAssetPolicy } from "../backgroundAssetPolicy";
import { standardCostumes as costumes } from "../gopher/costumes";
import { homeCostumeIndex, swipeCostume, type CostumeDirection } from "./homeCostumeNavigation";
import "./GuideWelcomeArt.css";
import "./HomeGopher.css";

const poster = import.meta.env.BASE_URL + "guide/welcome.webp";

export function HomeGopher({ active = true }: { active?: boolean }): React.JSX.Element {
  const host = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [pokes, setPokes] = useState(0);
  const [actor, setActor] = useState(0);
  const browseLive = useRef<((direction: CostumeDirection) => void) | undefined>(undefined);
  const earlySteps = useRef(0);
  const pointer = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  const swallowClick = useRef(0);
  const costume = costumes[actor] ?? costumes[0];
  const name = costume?.name ?? "Jerry";
  const portrait = costumePortrait(ready, actor);

  function browse(by: CostumeDirection): void {
    if (!active) return;
    if (browseLive.current) {
      browseLive.current(by);
      return;
    }
    earlySteps.current = (earlySteps.current + by) % costumes.length;
    setActor((previous) => homeCostumeIndex(previous, by));
  }

  function startSwipe(event: PointerEvent<HTMLButtonElement>): void {
    if (!event.isPrimary || event.pointerType === "mouse") return;
    swallowClick.current = 0;
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function finishSwipe(event: PointerEvent<HTMLButtonElement>): void {
    const from = pointer.current;
    if (!from || from.id !== event.pointerId) return;
    pointer.current = undefined;
    const by = swipeCostume(event.clientX - from.x, event.clientY - from.y);
    if (by === undefined) return;
    swallowClick.current = performance.now() + 450;
    browse(by);
  }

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
      browseLive.current = undefined;
      if (!inView || motion.matches || backgroundAssetPolicy() !== "full") return;
      void import("./GuideWelcomeStage").then(
        ({ mountGuideWelcome }) => {
          if (ticket !== serial || !target || !button) return;
          dispose = mountGuideWelcome(
            target,
            setReady,
            button,
            (id) => {
              setActor(
                Math.max(
                  0,
                  costumes.findIndex((item) => item.id === id),
                ),
              );
            },
            (step) => {
              browseLive.current = step;
              setActor(0);
              const steps = earlySteps.current;
              earlySteps.current = 0;
              for (let i = 0; i < Math.abs(steps); i++) step(steps < 0 ? -1 : 1);
            },
          );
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
      browseLive.current = undefined;
      observe.disconnect();
      motion.removeEventListener("change", sync);
      dispose?.();
    };
  }, [active]);

  return (
    <div className="home-gopher-stage">
      <button
        type="button"
        ref={host}
        className="guide-welcome-art home-gopher"
        data-live={ready ? "true" : undefined}
        aria-label={`Play with ${name}`}
        onPointerDown={startSwipe}
        onPointerUp={finishSwipe}
        onPointerCancel={() => {
          pointer.current = undefined;
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          browse(event.key === "ArrowLeft" ? -1 : 1);
        }}
        onClickCapture={(event) => {
          if (event.detail === 0 || swallowClick.current <= performance.now()) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={() => {
          playCue(pokes % 3 === 0 ? "home_greet" : pokes % 3 === 1 ? "trick_jump" : "trick_roll", {
            profile: actor,
            gain: 0.45,
          });
          setPokes((value) => value + 1);
        }}
      >
        <img
          className={portrait ? "guide-welcome-poster home-costume-poster" : "guide-welcome-poster"}
          src={portrait ?? poster}
          alt=""
          width="480"
          height="220"
        />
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
      <CostumeArrows browse={browse} />
      {active && <SceneAudioToggle />}
    </div>
  );
}

function costumePortrait(ready: boolean, index: number): string | undefined {
  const costume = costumes[index];
  return !ready && index !== 0 && costume ? import.meta.env.BASE_URL + costume.src : undefined;
}

function CostumeArrows({ browse }: { browse: (by: CostumeDirection) => void }): React.JSX.Element {
  return (
    <>
      <button
        type="button"
        className="home-costume-arrow home-costume-previous"
        aria-label="Previous character"
        onClick={() => {
          browse(-1);
        }}
      >
        ‹
      </button>
      <button
        type="button"
        className="home-costume-arrow home-costume-next"
        aria-label="Next character"
        onClick={() => {
          browse(1);
        }}
      >
        ›
      </button>
    </>
  );
}
