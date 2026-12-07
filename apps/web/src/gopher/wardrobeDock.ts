/** Build one real turntable offscreen and move its existing canvas into the lobby. */
import type { TurntableActions, TurntableView } from "./turntableScene";

type Actions = Omit<TurntableActions, "parked">;

interface Dock {
  canvas: HTMLCanvasElement;
  stage: TurntableView;
  attach(host: HTMLElement, index: number, actions: Actions): void;
  dispose(): void;
}

let prepared: Promise<Dock> | undefined;
let mounted = 0;

async function createDock(index: number): Promise<Dock> {
  const { mountTurntable } = await import("./turntableScene");
  const parking = document.createElement("div");
  parking.className = "wardrobe-view wardrobe-parking";
  parking.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.dataset.preloadedWardrobe = "";
  parking.append(canvas);
  document.body.append(parking);
  let consume: Actions | undefined;
  try {
    const stage = mountTurntable(canvas, index, {
      parked: true,
      canFocus: (index) => consume?.canFocus?.(index) ?? true,
      select: (next) => {
        consume?.select(next);
      },
      status: (next) => {
        consume?.status(next);
      },
      settled: (full) => {
        consume?.settled?.(full);
      },
      spinRandomly: () => {
        consume?.spinRandomly();
      },
    });
    return {
      canvas,
      stage,
      attach(host, next, actions) {
        consume = actions;
        // Keep the projected HTML claim layer beside its canvas when leaving parking.
        host.append(...parking.childNodes);
        parking.remove();
        stage.reveal(next);
      },
      dispose() {
        stage.dispose();
        canvas.remove();
        parking.remove();
      },
    };
  } catch (error) {
    parking.remove();
    throw error;
  }
}

export function warmWardrobe(index: number): void {
  if (prepared || mounted > 0) return;
  const request = createDock(index);
  prepared = request;
  void request.catch(() => {
    if (prepared === request) prepared = undefined;
  });
}

export async function takeWardrobe(index: number): Promise<Dock> {
  const request = prepared ?? createDock(index);
  prepared = undefined;
  mounted++;
  try {
    const dock = await request;
    return {
      ...dock,
      dispose() {
        mounted--;
        dock.dispose();
      },
    };
  } catch (error) {
    mounted--;
    throw error;
  }
}
