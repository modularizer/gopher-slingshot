/** Lazy attach lobby cameos only after genuinely idle, visible wardrobe time. */
import type { GopherModel } from "../../gopher/gopherModel";
import { createLobbyCadence, lobbyGagSeconds, type LobbyGag } from "./lobbyCadence";
import type { mountLobbyProp } from "./lobbyProps";

function loadProps() {
  return import("./lobbyProps");
}

export function idleLobbyCameos(
  wake: () => void,
  visible: () => boolean,
  canvas: HTMLCanvasElement,
) {
  if (typeof document === "undefined") return undefined;
  const cadence = createLobbyCadence();
  const held = new Set<number>();
  let active:
    | {
        model: GopherModel;
        start: number;
        gag: LobbyGag;
        rival?: GopherModel;
        prop: ReturnType<typeof mountLobbyProp>;
      }
    | undefined;
  let anchor: GopherModel | undefined;
  let assets: Awaited<ReturnType<typeof loadProps>> | undefined;
  let timer: number | undefined;
  let pending = false;
  let disposed = false;
  let began = false;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function clear(): void {
    window.clearTimeout(timer);
    timer = undefined;
    active?.prop.dispose();
    active = undefined;
    delete canvas.dataset.lobbyCameo;
  }

  function interrupt(): void {
    const repaint = active !== undefined;
    clear();
    anchor = undefined;
    if (began) cadence.quiet(performance.now());
    if (repaint || (began && visible())) wake();
  }

  function pointerStart(event: PointerEvent): void {
    held.add(event.pointerId);
    interrupt();
  }
  function pointerEnd(event: PointerEvent): void {
    held.delete(event.pointerId);
    if (began && visible()) wake();
  }
  function visibility(): void {
    held.clear();
    interrupt();
  }

  window.addEventListener("pointerdown", pointerStart, true);
  window.addEventListener("pointerup", pointerEnd, true);
  window.addEventListener("pointercancel", pointerEnd, true);
  window.addEventListener("keydown", interrupt, true);
  window.addEventListener("wheel", interrupt, { capture: true, passive: true });
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", interrupt);

  function ready(): boolean {
    return (
      !disposed &&
      !document.hidden &&
      !motion.matches &&
      held.size === 0 &&
      visible() &&
      !document.querySelector("dialog[open]")
    );
  }

  function render(now: number, model: GopherModel): boolean {
    if (!active || active.model !== model) return false;
    const elapsed = (now - active.start) / 1000;
    if (elapsed < lobbyGagSeconds[active.gag]) {
      active.prop.draw(elapsed);
      return true;
    }
    clear();
    cadence.quiet(now);
    return true;
  }

  function preload(): void {
    if (pending || assets) return;
    pending = true;
    void loadProps()
      .then((module) => {
        assets = module;
      })
      .catch(() => {
        cadence.quiet(performance.now());
      })
      .finally(() => {
        pending = false;
        if (ready()) wake();
      });
  }

  function schedule(now: number, model: GopherModel, rival: GopherModel | undefined): void {
    if (timer !== undefined || pending) return;
    const wait = cadence.wait(now);
    if (wait > 0) {
      timer = window.setTimeout(() => {
        timer = undefined;
        if (ready()) wake();
      }, wait);
      return;
    }
    if (!assets) {
      preload();
      return;
    }
    const gag = cadence.claim(now, rival !== undefined);
    if (!gag) return;
    active = {
      model,
      start: now,
      gag,
      ...(rival ? { rival } : {}),
      prop: assets.mountLobbyProp(model, gag, rival),
    };
    canvas.dataset.lobbyCameo = gag;
  }

  function match(model: GopherModel, rival: GopherModel | undefined): void {
    if ((anchor && anchor !== model) || (active?.rival && active.rival !== rival)) interrupt();
    anchor = model;
  }

  return {
    frame(now: number, model: GopherModel | undefined, rival?: GopherModel): boolean {
      if (!model || !ready()) {
        const redraw = active !== undefined;
        if (anchor || active || timer !== undefined) interrupt();
        return redraw;
      }
      match(model, rival);
      began = true;
      cadence.meet(now);
      if (render(now, model)) return true;
      schedule(now, model, rival);
      return render(now, model);
    },
    dispose(): void {
      disposed = true;
      clear();
      window.removeEventListener("pointerdown", pointerStart, true);
      window.removeEventListener("pointerup", pointerEnd, true);
      window.removeEventListener("pointercancel", pointerEnd, true);
      window.removeEventListener("keydown", interrupt, true);
      window.removeEventListener("wheel", interrupt, true);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", interrupt);
    },
  };
}
