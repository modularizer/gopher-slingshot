/** Always-visible shortcuts to the adjacent smaller (bottom left) and bigger (bottom right) launchers. */
import { useEffect, useRef, useState } from "react";
import { launchersForTarget, nextLauncher } from "./launcherSuggestion";

interface Props {
  launcherId: string;
  /** Current pull, 0–100 percent of the launcher's range. */
  power: number;
  /** Surface distance from the origin to the target, in meters. */
  targetMeters?: number | undefined;
  /** True while the rider is being pulled. */
  holding: boolean;
  onChange: (id: string) => void;
}

function Nudge({ side, props }: { side: -1 | 1; props: Props }): React.JSX.Element | null {
  const next = nextLauncher(props.launcherId, side, props.targetMeters);
  if (!next) return null;
  return (
    <button
      type="button"
      className="launcher-nudge"
      data-side={side < 0 ? "smaller" : "bigger"}
      aria-label={`Switch to ${side < 0 ? "smaller" : "bigger"} slingshot: ${next.name}`}
      onClick={() => {
        props.onChange(next.id);
      }}
    >
      <img src={import.meta.env.BASE_URL + next.asset} alt="" draggable={false} />
    </button>
  );
}

/** Pull below this percent suggests a smaller slingshot; above `bigAbove`, a bigger one. */
const smallBelow = 20;
const bigAbove = 80;

/**
 * Shown only while the pull is held at the extremes, beside the slingshot it proposes. The
 * stage keeps pointer capture during a drag, so the switch happens on releasing over the button.
 */
function Suggestion({ props }: { props: Props }): React.JSX.Element | null {
  const side =
    !props.holding || props.power <= 0
      ? 0
      : props.power < smallBelow
        ? -1
        : props.power > bigAbove
          ? 1
          : 0;
  const next = side === 0 ? undefined : nextLauncher(props.launcherId, side, props.targetMeters);
  const button = useRef<HTMLDivElement>(null);
  const [hot, setHot] = useState(false);
  const { onChange } = props;
  const nextId = next?.id;
  useEffect(() => {
    if (!nextId) return;
    const over = (event: PointerEvent): boolean => {
      const rect = button.current?.getBoundingClientRect();
      return (
        rect !== undefined &&
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
      );
    };
    const move = (event: PointerEvent): void => {
      setHot(over(event));
    };
    const up = (event: PointerEvent): void => {
      if (over(event)) onChange(nextId);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setHot(false);
    };
  }, [nextId, onChange]);
  if (!next) return null;
  return (
    <div
      ref={button}
      className="launcher-suggestion"
      data-side={side < 0 ? "smaller" : "bigger"}
      data-hot={hot}
      role="status"
    >
      {side < 0 ? "Use smaller slingshot?" : "Use bigger slingshot?"}
    </div>
  );
}

/** Wide screens only (CSS): every slingshot and its range along the bottom edge. */
function Quiver({ props }: { props: Props }): React.JSX.Element {
  return (
    <nav className="launcher-quiver" aria-label="Slingshots">
      {launchersForTarget(props.targetMeters, props.launcherId).map((launcher) => (
        <button
          key={launcher.id}
          type="button"
          className="launcher-quiver-item"
          aria-label={`${launcher.name}, ${launcher.rangeLabel}`}
          aria-pressed={launcher.id === props.launcherId}
          onClick={() => {
            props.onChange(launcher.id);
          }}
        >
          <img src={import.meta.env.BASE_URL + launcher.asset} alt="" draggable={false} />
          {launcher.id === props.launcherId && <strong>{launcher.name}</strong>}
          <small>{launcher.rangeLabel}</small>
        </button>
      ))}
    </nav>
  );
}

export function LauncherNudge(props: Props): React.JSX.Element {
  return (
    <>
      <Quiver props={props} />
      <Suggestion props={props} />
      <Nudge side={-1} props={props} />
      <Nudge side={1} props={props} />
    </>
  );
}
