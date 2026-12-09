/** Shared framing and native/CSS fullscreen for round globe and trajectory views. */
import { useEffect, useRef, useState } from "react";

export function useRoundViewFullscreen(onExpanded?: (expanded: boolean) => void) {
  const frame = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    onExpanded?.(full);
  }, [full, onExpanded]);
  useEffect(() => {
    if (!full) return;
    const node = frame.current;
    const close = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setFull(false);
    };
    const changed = (): void => {
      if (!document.fullscreenElement) setFull(false);
    };
    window.addEventListener("keydown", close);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      window.removeEventListener("keydown", close);
      document.removeEventListener("fullscreenchange", changed);
      if (node && document.fullscreenElement === node)
        void document.exitFullscreen().catch(() => undefined);
    };
  }, [full]);
  return {
    frame,
    full,
    toggle: (): void => {
      if (full) {
        setFull(false);
        return;
      }
      setFull(true);
      if (document.fullscreenEnabled)
        void frame.current?.requestFullscreen().catch(() => undefined);
    },
  };
}

export function RoundExpandButton({
  full,
  label,
  onClick,
}: {
  full: boolean;
  label: string;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      className="secondary round-expand-button"
      type="button"
      aria-expanded={full}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <path
          d={
            full ? "M8 3v5H3m14 0h-5V3m0 14v-5h5m-14 0h5v5" : "M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"
          }
        />
      </svg>
    </button>
  );
}
