/** Connect a previously built turntable to the selected wardrobe without remounting WebGL. */
import { useEffect, useRef, type RefObject } from "react";
import type { TurntableView } from "./turntableScene";
import { takeWardrobe } from "./wardrobeDock";
import { focusableCostume } from "./wardrobeSpotlight";

export function useWardrobeStage({
  enabled,
  phoneMotion,
  host,
  index,
  occupied,
  claims,
  description,
  onSettled,
  select,
  status,
  onLever,
}: {
  enabled: boolean;
  phoneMotion: boolean | undefined;
  host: RefObject<HTMLDivElement | null>;
  index: number;
  occupied: ReadonlySet<string> | undefined;
  claims: ReadonlyMap<string, string> | undefined;
  description: string;
  onSettled: ((full: boolean) => void) | undefined;
  select: (index: number) => void;
  status: (next: "loading" | "ready" | "unavailable") => void;
  onLever: RefObject<() => void>;
}) {
  const latest = useRef({ index, claims, onSettled, status, phoneMotion, occupied });
  latest.current = { index, claims, onSettled, status, phoneMotion, occupied };
  const view = useRef<TurntableView | undefined>(undefined);
  useEffect(() => {
    const element = host.current;
    if (!enabled || !element) return;
    let active = true;
    let dispose: (() => void) | undefined;
    latest.current.status("loading");
    void takeWardrobe(latest.current.index)
      .then((dock) => {
        if (!active) {
          dock.dispose();
          return;
        }
        const { index: openingIndex, claims: openingClaims } = latest.current;
        const canvas = dock.canvas;
        canvas.tabIndex = 0;
        canvas.setAttribute("aria-label", "Rotating character turntable");
        canvas.setAttribute("aria-keyshortcuts", "R");
        canvas.setAttribute("aria-describedby", description);
        dock.stage.setPhoneMotion(latest.current.phoneMotion ?? true);
        dock.attach(element, openingIndex, {
          select,
          canFocus: (i) => focusableCostume(i, latest.current.occupied),
          status(next) {
            latest.current.status(next);
          },
          settled(full) {
            latest.current.onSettled?.(full);
          },
          spinRandomly() {
            onLever.current();
          },
        });
        view.current = dock.stage;
        dispose = () => {
          dock.dispose();
        };
        dock.stage.setClaims(openingClaims);
      })
      .catch((error: unknown) => {
        if (active) {
          console.debug("3D costume turntable unavailable", error);
          latest.current.status("unavailable");
          latest.current.onSettled?.(false);
        }
      });
    return () => {
      active = false;
      dispose?.();
      view.current = undefined;
    };
  }, [description, enabled, host, onLever, select]);
  useEffect(() => {
    view.current?.setPhoneMotion(phoneMotion ?? true);
  }, [phoneMotion]);
  return view;
}
