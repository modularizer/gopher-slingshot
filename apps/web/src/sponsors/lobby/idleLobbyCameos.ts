/** Lazy attach lobby cameos only after genuinely idle, visible wardrobe time. */
import type { Object3D } from "three";
import { loadExtraLobbyGag, nextExtraLobbyGag, type ExtraLobbyGag } from "./extraLobbyGags";
import type { GopherModel } from "../../gopher/gopherModel";
import { createLobbyCadence, lobbyGagSeconds, type LobbyGag } from "./lobbyCadence";
import { loadLobbyPitStop, loadLobbyStampede, type ApprovedLobbyGag } from "./lobbyGagModules";
import { allowOptionalGag } from "../gagBudget";
import { mountOptionalGag } from "../mountOptionalGag";

export interface LobbyCast {
  stage: Object3D;
  actors: readonly GopherModel[];
  silhouettes: readonly Object3D[];
  pitActor?: GopherModel | undefined;
  pilot?: GopherModel | undefined;
  viking?: GopherModel | undefined;
}
type LiveGag = LobbyGag | ApprovedLobbyGag;
interface LobbyAct {
  seconds: number;
  draw(seconds: number): void;
  dispose(): void;
}
function sameCast(previous: LobbyCast, next?: LobbyCast): boolean {
  return (
    previous.stage === next?.stage &&
    previous.actors.length === next.actors.length &&
    previous.actors.every((model, index) => model === next.actors[index]) &&
    previous.silhouettes.length === next.silhouettes.length &&
    previous.silhouettes.every((shape, index) => shape === next.silhouettes[index])
  );
}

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
        gag: LiveGag;
        cast?: LobbyCast;
        rival?: GopherModel;
        prop: LobbyAct;
      }
    | undefined;
  let anchor: GopherModel | undefined;
  let assets: Awaited<ReturnType<typeof loadProps>> | undefined;
  let stampModule: Awaited<ReturnType<typeof loadLobbyStampede>> | undefined;
  let previousWasStampede = false;
  let pitModule: Awaited<ReturnType<typeof loadLobbyPitStop>> | undefined;
  let previousWasPitStop = false;
  const extraSeen = new Set<ExtraLobbyGag>();
  const extraLoaded = new Map<ExtraLobbyGag, Awaited<ReturnType<typeof loadExtraLobbyGag>>>();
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
      allowOptionalGag(motion.matches) &&
      held.size === 0 &&
      visible() &&
      !document.querySelector("dialog[open]")
    );
  }

  function render(now: number, model: GopherModel): boolean {
    if (!active || active.model !== model) return false;
    const elapsed = (now - active.start) / 1000;
    if (elapsed < active.prop.seconds) {
      try {
        active.prop.draw(elapsed);
        return true;
      } catch {
        // Keep the normal turntable interactive if an optional gag fails.
      }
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

  function startStampede(now: number, star: GopherModel, cast: LobbyCast): boolean {
    if (previousWasStampede) return false;
    if (!stampModule) {
      pending = true;
      void loadLobbyStampede()
        .then((module) => {
          stampModule = module;
        })
        .catch(() => {
          previousWasStampede = true;
          cadence.quiet(performance.now());
        })
        .finally(() => {
          pending = false;
          if (ready()) wake();
        });
      return true;
    }
    try {
      const act = stampModule.lobbyStampAct(cast.stage, cast.actors, cast.silhouettes);
      active = {
        model: star,
        start: now,
        gag: "lobby-stampede",
        cast,
        prop: { ...act, seconds: stampModule.stampSeconds },
      };
      previousWasStampede = true;
      cadence.played();
      canvas.dataset.lobbyCameo = "lobby-stampede";
    } catch {
      previousWasStampede = true;
      cadence.quiet(now);
    }
    return true;
  }

  function startPitStop(now: number, star: GopherModel, cast: LobbyCast): boolean {
    if (!previousWasStampede || previousWasPitStop || !cast.pitActor) return false;
    if (!pitModule) {
      pending = true;
      void loadLobbyPitStop()
        .then((module) => {
          pitModule = module;
        })
        .catch(() => {
          previousWasPitStop = true;
          cadence.quiet(performance.now());
        })
        .finally(() => {
          pending = false;
          if (ready()) wake();
        });
      return true;
    }
    try {
      const act = pitModule.lobbyPitStopAct(cast.pitActor);
      active = {
        model: star,
        start: now,
        gag: "lobby-pit-stop",
        cast,
        prop: { ...act, seconds: pitModule.pitStopSeconds },
      };
      previousWasPitStop = true;
      cadence.played();
      canvas.dataset.lobbyCameo = "lobby-pit-stop";
    } catch {
      previousWasPitStop = true;
      cadence.quiet(now);
    }
    return true;
  }

  function startExtra(now: number, star: GopherModel, cast: LobbyCast): boolean {
    const id = nextExtraLobbyGag(cast, extraSeen);
    if (!id) return false;
    const prepared = extraLoaded.get(id);
    if (!prepared) {
      pending = true;
      void loadExtraLobbyGag(id)
        .then((mount) => {
          extraLoaded.set(id, mount);
        })
        .catch(() => {
          extraSeen.add(id);
          cadence.quiet(performance.now());
        })
        .finally(() => {
          pending = false;
          if (ready()) wake();
        });
      return true;
    }
    extraSeen.add(id);
    try {
      const prop = mountOptionalGag(
        () => prepared(cast, star),
        cast.stage,
        cast.stage.parent,
        ...cast.actors.map((actor) => actor.root),
      );
      if (prop) {
        active = { model: star, start: now, gag: id, cast, prop };
        cadence.played();
        canvas.dataset.lobbyCameo = id;
        return true;
      }
    } catch {
      // An optional prop can fail without interrupting the wardrobe.
      cadence.quiet(now);
    }
    return false;
  }

  function startApproved(now: number, model: GopherModel, cast?: LobbyCast): boolean {
    return cast
      ? startPitStop(now, model, cast) ||
          startStampede(now, model, cast) ||
          startExtra(now, model, cast)
      : false;
  }

  function schedule(
    now: number,
    model: GopherModel,
    rival: GopherModel | undefined,
    castFn?: () => LobbyCast | undefined,
  ): void {
    if (timer !== undefined || pending) return;
    const wait = cadence.wait(now);
    if (wait > 0) {
      timer = window.setTimeout(() => {
        timer = undefined;
        if (ready()) wake();
      }, wait);
      return;
    }
    if (startApproved(now, model, castFn?.())) return;
    startLegacy(now, model, rival);
  }

  function startLegacy(now: number, model: GopherModel, rival: GopherModel | undefined): void {
    if (!assets) {
      preload();
      return;
    }
    const gag = cadence.claim(now, rival !== undefined);
    if (!gag) return;
    previousWasStampede = false;
    previousWasPitStop = false;
    extraSeen.clear();
    const mount = assets.mountLobbyProp;
    const prop = mountOptionalGag(
      () => mount(model, gag, rival),
      model.root,
      model.root.parent?.parent?.parent,
    );
    if (!prop) return;
    active = {
      model,
      start: now,
      gag,
      ...(rival ? { rival } : {}),
      prop: { ...prop, seconds: lobbyGagSeconds[gag] },
    };
    canvas.dataset.lobbyCameo = gag;
  }

  function match(model: GopherModel, rival: GopherModel | undefined): void {
    if ((anchor && anchor !== model) || (active?.rival && active.rival !== rival)) interrupt();
    anchor = model;
  }

  function reconcileCast(castFn?: () => LobbyCast | undefined): void {
    if (active?.cast && !sameCast(active.cast, castFn?.())) interrupt();
  }

  return {
    frame(
      now: number,
      model: GopherModel | undefined,
      rival?: GopherModel,
      castFn?: () => LobbyCast | undefined,
    ): boolean {
      if (!model || !ready()) {
        const redraw = active !== undefined;
        if (anchor || active || timer !== undefined) interrupt();
        return redraw;
      }
      match(model, rival);
      reconcileCast(castFn);
      began = true;
      cadence.meet(now);
      if (render(now, model)) return true;
      schedule(now, model, rival, castFn);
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
