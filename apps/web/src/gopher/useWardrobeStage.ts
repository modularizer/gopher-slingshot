/** Postpone turntable WebGL until the lightweight poster has painted. */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { TurntableView } from "./turntableScene";

/** Let the static poster paint before measuring or downloading the WebGL stage. */
export function useWardrobeStage({
  enabled,
  canvas,
  index,
  claims,
  onSettled,
  select,
  status,
  onLever,
}: {
  enabled: boolean;
  canvas: RefObject<HTMLCanvasElement | null>;
  index: number;
  claims: ReadonlyMap<string, string> | undefined;
  onSettled: ((full: boolean) => void) | undefined;
  select: (index: number) => void;
  status: (next: "loading" | "ready" | "unavailable") => void;
  onLever: RefObject<() => void>;
}) {
  const [posterSettled, setPosterSettled] = useState(false);
  const latest = useRef({ index, claims, onSettled, status });
  latest.current = { index, claims, onSettled, status };
  const view = useRef<TurntableView | undefined>(undefined);
  useEffect(() => {
    if (!enabled || posterSettled) return;
    // A failed/missing SVG load must not trap the picker on its static fallback.
    const timer = window.setTimeout(() => {
      setPosterSettled(true);
    }, 3_000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, posterSettled]);

  useEffect(() => {
    if (!enabled || !posterSettled) return;
    const element = canvas.current;
    if (!element) return;
    let active = true;
    let start = requestAnimationFrame(() => {
      start = requestAnimationFrame(openStage);
    });
    function openStage(): void {
      if (!element) return;
      void import("./turntableScene")
        .then(({ mountTurntable }) => {
          if (!active) return;
          const { index: openingIndex, claims: openingClaims } = latest.current;
          const stage = mountTurntable(element, openingIndex, {
            select,
            status(next) {
              latest.current.status(next);
            },
            settled: (full) => latest.current.onSettled?.(full),
            spinRandomly: () => {
              onLever.current();
            },
          });
          view.current = stage;
          stage.setClaims(openingClaims);
        })
        .catch((error: unknown) => {
          if (!active) return;
          console.warn("3D costume turntable unavailable", error);
          latest.current.status("unavailable");
          latest.current.onSettled?.(false);
        });
    }
    return () => {
      active = false;
      cancelAnimationFrame(start);
      view.current?.dispose();
      view.current = undefined;
    };
  }, [canvas, enabled, onLever, posterSettled, select]);
  return {
    view,
    posterDidSettle: () => {
      setPosterSettled(true);
    },
  };
}
