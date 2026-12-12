/** Vacation is an alternate cosmetic action, never a launch or a shot-state edit. */
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import type VacationSceneModule from "./gopher/VacationScene";
import { ShotFireButton } from "./ShotIntentControls";
import "./vacationPrank.css";

type SceneProps = Parameters<typeof VacationSceneModule>[0];
const VacationScene = lazy<ComponentType<SceneProps>>(() =>
  import("./gopher/VacationScene").catch((error: unknown) => {
    console.debug("Optional vacation scene unavailable", error);
    return { default: () => null };
  }),
);

type FireProps = Parameters<typeof ShotFireButton>[0];
const punchline = "Out of office. Your shot is still loaded.";

export function VacationPrank({
  eligible,
  costumeId,
  ...fire
}: FireProps & { eligible: boolean; costumeId?: string | undefined }): React.JSX.Element | null {
  const [played, setPlayed] = useState(false);
  const [showing, setShowing] = useState(false);
  const [settled, setSettled] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const restoreKeyboardFocus = useRef(false);
  useEffect(() => {
    if (!showing) return;
    if (restoreKeyboardFocus.current) {
      area.current?.parentElement
        ?.querySelector<HTMLButtonElement>("button:not(.round-aim-compass-control)")
        ?.focus();
      restoreKeyboardFocus.current = false;
    }
    const timer = window.setTimeout(
      () => {
        setShowing(false);
      },
      settled ? 6250 : 10000,
    );
    const hide = (event: PointerEvent): void => {
      if (event.target instanceof Node && !area.current?.parentElement?.contains(event.target))
        setShowing(false);
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setShowing(false);
    };
    window.addEventListener("pointerdown", hide);
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", hide);
      window.removeEventListener("keydown", key);
    };
  }, [settled, showing]);
  const available = eligible && !fire.digging && !fire.planning && fire.power > 0;
  if (!available) return <ShotFireButton {...fire} />;
  return (
    <>
      {!played && (
        <button
          type="button"
          className="vacation-decoy"
          onClick={(event) => {
            restoreKeyboardFocus.current = event.detail === 0;
            setPlayed(true);
            setShowing(true);
          }}
        >
          Vacation
        </button>
      )}
      <ShotFireButton {...fire} compact={!played} />
      {showing && (
        <div className="vacation-vignette" role="status" ref={area}>
          <Suspense fallback={null}>
            <VacationScene costumeId={costumeId} onSettle={setSettled} />
          </Suspense>
          <p>{punchline}</p>
        </div>
      )}
    </>
  );
}
